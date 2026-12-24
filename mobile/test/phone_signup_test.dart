import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/api_error.dart';
import 'package:edu_mobile/core/local_store.dart';
import 'package:edu_mobile/core/push_service.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:edu_mobile/features/onboarding/signup_draft.dart';
import 'package:edu_mobile/state/session.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_adapter.dart';

/// A JWT-shaped token whose payload carries [exp] (the app only reads it, never verifies).
String fakeJwt(DateTime exp) {
  String b64(Object o) => base64Url.encode(utf8.encode(jsonEncode(o))).replaceAll('=', '');
  return '${b64({'alg': 'HS256'})}.${b64({'purpose': 'signup_proof', 'exp': exp.millisecondsSinceEpoch ~/ 1000})}.sig';
}

void main() {
  final today = DateTime(2026, 11, 11, 9);
  const school = InstitutionOption(code: 'demo-school', name: 'مدرسة النور', type: 'school');

  SignupDraft phoneDraft(SignupRole role) => SignupDraft(role: role, fullName: ' Rami Haddad ', locale: 'ar')
    ..phone = '0991 234 567'
    ..codeSentTo = '+963991234567'
    ..otpCode = '123456'
    ..password = 'Secret123'
    ..passwordConfirm = 'Secret123';

  group('sign-up without an SMS code (server option)', () {
    test('no code is needed or sent when the server turned the code step off', () {
      final d = SignupDraft(role: SignupRole.teacher, fullName: 'Rami Haddad', locale: 'ar')
        ..institution = school
        ..phone = '0991 234 567'
        ..password = 'Secret123'
        ..passwordConfirm = 'Secret123'
        ..codeRequired = false;
      expect(d.validate(today: today), isEmpty);
      expect(d.toPayload().containsKey('otp_code'), isFalse);
      d.codeRequired = true;
      expect(d.validate(today: today).map((i) => i.kind), contains(SignupIssueKind.codeNotSent));
    });
  });

  group('phone numbers', () {
    test('local Syrian numbers get +963; 00 becomes +; separators are removed', () {
      expect(normalizePhone('0991234567'), '+963991234567');
      expect(normalizePhone('991234567'), '+963991234567');
      expect(normalizePhone('0991 234-567'), '+963991234567');
      expect(normalizePhone('00905321234567'), '+905321234567');
      expect(normalizePhone('+90 532 123 45 67'), '+905321234567');
      expect(normalizePhone('963991234567'), '+963991234567');
      expect(normalizePhone('٠٩٩١٢٣٤٥٦٧'), '+963991234567', reason: 'Arabic-Indic digits');
      expect(normalizePhone('0532 123 45 67', countryCode: '+90'), '+905321234567');
      expect(normalizePhone(''), '');
    });

    test('E.164 check matches the server rule', () {
      expect(isE164('+963991234567'), isTrue);
      expect(isE164('0991234567'), isFalse);
      expect(isE164('+0991234567'), isFalse);
      expect(isE164('+12345'), isFalse);
      expect(isE164(normalizePhone('abc123')), isFalse);
    });
  });

  test('6-digit codes', () {
    expect(isOtpCode('123456'), isTrue);
    expect(isOtpCode(' ١٢٣٤٥٦ '), isTrue);
    expect(isOtpCode('12345'), isFalse);
    expect(isOtpCode('12345a'), isFalse);
  });

  test('passwords: 8+ characters with letters and digits (Arabic letters count)', () {
    expect(isStrongPassword('Secret123'), isTrue);
    expect(isStrongPassword('كلمةسر123'), isTrue);
    expect(isStrongPassword('Short1'), isFalse);
    expect(isStrongPassword('onlyletters'), isFalse);
    expect(isStrongPassword('12345678'), isFalse);
  });

  group('phone sign-up validation', () {
    test('a complete phone sign-up is valid', () {
      expect((phoneDraft(SignupRole.student)..institution = school).validate(today: today), isEmpty);
    });

    test('the phone number is required and must be valid', () {
      final d = phoneDraft(SignupRole.student)
        ..institution = school
        ..phone = '';
      expect(d.validate(today: today), contains(const SignupIssue(SignupIssueKind.phoneRequired)));
      d.phone = 'abc';
      expect(d.validate(today: today), contains(const SignupIssue(SignupIssueKind.phoneInvalid)));
      expect(d.phoneIssue(), const SignupIssue(SignupIssueKind.phoneInvalid));
    });

    test('the code must have been sent to this very number, then typed', () {
      final d = phoneDraft(SignupRole.student)
        ..institution = school
        ..codeSentTo = null;
      expect(d.validate(today: today), [const SignupIssue(SignupIssueKind.codeNotSent)]);
      d
        ..codeSentTo = '+963991234567'
        ..phone = '0997777777'; // changed after the code was sent
      expect(d.validate(today: today), [const SignupIssue(SignupIssueKind.codeNotSent)]);
      d
        ..phone = '+963991234567'
        ..otpCode = '12 34';
      expect(d.validate(today: today), [const SignupIssue(SignupIssueKind.codeInvalid)]);
    });

    test('weak or unconfirmed passwords and a bad email are reported', () {
      final d = phoneDraft(SignupRole.parent)
        ..institution = school
        ..children.add(ChildDraft(studentNo: 'S-1', dateOfBirth: DateTime(2015)))
        ..password = 'password'
        ..passwordConfirm = 'passw0rd'
        ..email = 'not-an-email';
      expect(d.validate(today: today), const [
        SignupIssue(SignupIssueKind.emailInvalid),
        SignupIssue(SignupIssueKind.passwordWeak),
        SignupIssue(SignupIssueKind.passwordMismatch),
      ]);
    });

    test('Google sign-ups ask for none of the account fields', () {
      final d = SignupDraft(signupToken: 'tok', role: SignupRole.student, fullName: 'Rami')..institution = school;
      expect(d.isPhoneSignup, isFalse);
      expect(d.validate(today: today), isEmpty);
    });

    test('typed proof details have the server length limits', () {
      final d = phoneDraft(SignupRole.teacher)
        ..institution = school
        ..employeeNo = 'x' * 51;
      expect(d.validate(today: today), [const SignupIssue(SignupIssueKind.proofTooLong)]);
      d
        ..employeeNo = ''
        ..proofNote = 'x' * 1000;
      expect(d.validate(today: today), isEmpty);
      final p = phoneDraft(SignupRole.principal)
        ..newName = 'مدرسة الأمل'
        ..licenseNo = 'L' * 101;
      expect(p.validate(today: today), [const SignupIssue(SignupIssueKind.proofTooLong)]);
    });
  });

  group('sign-up payload per role, with proof', () {
    test('phone: parent with national id and note', () {
      final d = phoneDraft(SignupRole.parent)
        ..institution = school
        ..email = ' Rami@Example.com '
        ..nationalId = ' 0101 '
        ..proofNote = ' أب لطالبين '
        ..employeeNo = 'ignored for parents'
        ..children.add(ChildDraft(studentNo: 'S-1', dateOfBirth: DateTime(2015, 3, 2), relation: 'father'));
      expect(d.toPayload(), {
        'phone': '+963991234567',
        'otp_code': '123456',
        'password': 'Secret123',
        'email': 'rami@example.com',
        'role': 'parent',
        'full_name': 'Rami Haddad',
        'locale': 'ar',
        'proof': {'national_id': '0101', 'note': 'أب لطالبين'},
        'institution_code': 'demo-school',
        'children': [
          {'student_no': 'S-1', 'date_of_birth': '2015-03-02', 'relation': 'father'},
        ],
      });
    });

    test('phone: student without proof and without email', () {
      final d = phoneDraft(SignupRole.student)
        ..institution = school
        ..studentNo = ' 2024-17 ';
      expect(d.toPayload(), {
        'phone': '+963991234567',
        'otp_code': '123456',
        'password': 'Secret123',
        'role': 'student',
        'full_name': 'Rami Haddad',
        'locale': 'ar',
        'institution_code': 'demo-school',
        'student_no': '2024-17',
      });
    });

    test('phone: teacher and staff send employee number and job title', () {
      for (final role in [SignupRole.teacher, SignupRole.staff]) {
        final d = phoneDraft(role)
          ..institution = school
          ..employeeNo = ' E-77 '
          ..jobTitle = ' مدرس رياضيات '
          ..nationalId = '';
        expect(d.toPayload()['proof'], {'employee_no': 'E-77', 'job_title': 'مدرس رياضيات'}, reason: role.name);
        expect(d.toPayload()['role'], role.name);
      }
    });

    test('phone: principal sends the licence number with the new institution', () {
      final d = phoneDraft(SignupRole.principal)
        ..newName = 'مدرسة الأمل'
        ..newCity = 'دمشق'
        ..licenseNo = ' LIC-2026-9 '
        ..nationalId = '0202'
        ..employeeNo = 'ignored for principals';
      final p = d.toPayload();
      expect(p.containsKey('institution_code'), isFalse);
      expect(p['new_institution'], {'name': 'مدرسة الأمل', 'type': 'school', 'city': 'دمشق', 'license_no': 'LIC-2026-9'});
      expect(p['proof'], {'national_id': '0202'});
    });

    test('Google: proof is sent with the signup token (and a local phone is normalized)', () {
      final d = SignupDraft(signupToken: 'tok-1', role: SignupRole.teacher, fullName: 'Rami', locale: 'en')
        ..institution = school
        ..phone = '0991234567'
        ..employeeNo = 'E-1';
      expect(d.toPayload(), {
        'signup_token': 'tok-1',
        'phone': '+963991234567',
        'role': 'teacher',
        'full_name': 'Rami',
        'locale': 'en',
        'proof': {'employee_no': 'E-1'},
        'institution_code': 'demo-school',
      });
    });
  });

  test('suggested proof kinds by role (sign-up role or server role)', () {
    expect(suggestedProofKinds('principal'), ['license', 'id_card']);
    expect(suggestedProofKinds('school_principal'), ['license', 'id_card']);
    expect(suggestedProofKinds('university_president'), ['license', 'id_card']);
    expect(suggestedProofKinds('teacher'), ['certificate', 'appointment_letter', 'id_card']);
    expect(suggestedProofKinds('professor'), ['certificate', 'appointment_letter', 'id_card']);
    expect(suggestedProofKinds('student'), ['student_card']);
    expect(suggestedProofKinds('parent'), ['family_book', 'id_card']);
    expect(suggestedProofKinds('staff'), ['appointment_letter', 'id_card']);
    for (final k in ['principal', 'teacher', 'student', 'parent', 'staff']) {
      expect(allProofKinds, containsAll(suggestedProofKinds(k)));
    }
  });

  group('pending registration and proof upload window', () {
    final now = DateTime(2026, 12, 23, 10);
    Map<String, dynamic> answer(String token, {List<String>? kinds}) => {
          'status': 'pending',
          'waiting_for': 'institution',
          'role': 'professor',
          'institution': {'name': 'جامعة', 'code': 'demo-university', 'type': 'university'},
          'child_links': [],
          'proof_upload_token': token,
          'proof_kinds': kinds ?? allProofKinds,
        };

    test('the deadline comes from the token; kinds follow the role and the server list', () {
      final exp = now.add(const Duration(hours: 2));
      final r = PendingRegistration.fromSignup(answer(fakeJwt(exp)), method: 'phone', phone: '+963991234567', now: now);
      expect(r.isPhoneSignup, isTrue);
      expect(r.loginPhone, '+963991234567');
      expect(r.proofDeadline, DateTime.fromMillisecondsSinceEpoch(exp.millisecondsSinceEpoch ~/ 1000 * 1000));
      expect(r.proofKinds, ['certificate', 'appointment_letter', 'id_card', 'other']);
      expect(r.canUploadProof(now), isTrue);
      expect(r.canUploadProof(now.add(const Duration(hours: 3))), isFalse);
      final limited = PendingRegistration.fromSignup(answer(fakeJwt(exp), kinds: ['id_card']), method: 'google', now: now);
      expect(limited.proofKinds, ['id_card']);
    });

    test('a token that is not a JWT falls back to 2 hours after saving', () {
      final r = PendingRegistration.fromSignup(answer('opaque-token'), method: 'google', now: now);
      expect(r.proofDeadline, now.add(const Duration(hours: 2)));
    });

    test('no token, a closed request or 10 documents stop the upload', () {
      expect(PendingRegistration({'role': 'student'}).canUploadProof(now), isFalse);
      final r = PendingRegistration.fromSignup(answer(fakeJwt(now.add(const Duration(hours: 1)))), method: 'phone', now: now);
      expect(r.closeProofUpload().canUploadProof(now), isFalse);
      final full = r.withDocuments([for (var i = 0; i < 10; i++) ProofDocument(id: 'f$i', name: 'p$i.jpg', kind: 'id_card')]);
      expect(full.documents, hasLength(10));
      expect(full.canUploadProof(now), isFalse);
    });
  });

  group('Session.uploadSignupProof', () {
    late FakeAdapter adapter;
    late Session session;
    late LocalStore store;
    late Handler handler;

    setUp(() async {
      SharedPreferences.setMockInitialValues({});
      store = await LocalStore.open();
      adapter = FakeAdapter((o) => handler(o));
      final api = ApiClient(tokens: MemoryTokenStore(), baseUrl: 'http://test', adapter: adapter);
      session = Session(Services(api: api, store: store, push: PushService()));
    });

    PendingRegistration reg() => PendingRegistration.fromSignup({
          'status': 'pending',
          'role': 'parent',
          'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
          'proof_upload_token': fakeJwt(DateTime.now().add(const Duration(hours: 2))),
          'proof_kinds': allProofKinds,
        }, method: 'phone', phone: '+963991234567');

    final file = UploadFile(name: 'book.pdf', bytes: utf8.encode('%PDF-1.4'), mimeType: 'application/pdf');

    test('sends multipart files + kind with the X-Signup-Token header and keeps the documents', () async {
      handler = (o) async => (201, [
            {'id': 'f1', 'original_name': 'book.pdf', 'mime_type': 'application/pdf', 'size_bytes': 8, 'kind': 'family_book'},
          ]);
      final r = reg();
      final updated = await session.uploadSignupProof(r, [file], 'family_book');
      final req = adapter.requests.single;
      expect(req.path, '/auth/signup/proof');
      expect(req.method, 'POST');
      expect(req.headers['X-Signup-Token'], r.proofUploadToken);
      expect(req.headers.containsKey('Authorization'), isFalse, reason: 'anonymous endpoint');
      final form = req.data as FormData;
      expect(form.fields.map((f) => (f.key, f.value)), [('kind', 'family_book')]);
      expect(form.files.map((f) => (f.key, f.value.filename)), [('files', 'book.pdf')]);
      expect(updated.documents.single.name, 'book.pdf');
      expect(updated.documents.single.isPdf, isTrue);
      expect(session.pendingRegistration!.documents.single.id, 'f1', reason: 'kept on the device');
    });

    test('file type and count errors are rethrown and keep the upload open', () async {
      for (final code in ['file_type_not_allowed', 'too_many_files']) {
        handler = (o) async => (400, {'error': {'code': code}});
        await expectLater(session.uploadSignupProof(reg(), [file], 'id_card'), throwsA(isA<ApiError>().having((e) => e.code, 'code', code)));
      }
      expect(session.pendingRegistration, isNull, reason: 'nothing to keep');
    });

    test('an expired token or a decided request closes the upload locally', () async {
      for (final (status, code) in [(401, 'signup_expired'), (403, 'request_not_pending')]) {
        handler = (o) async => (status, {'error': {'code': code}});
        await expectLater(session.uploadSignupProof(reg(), [file], 'id_card'), throwsA(isA<ApiError>().having((e) => e.code, 'code', code)));
        expect(session.pendingRegistration!.canUploadProof(), isFalse, reason: code);
      }
      expect(session.status, isNot(AuthStatus.loggedIn), reason: 'a 401 here never touches the session');
    });

    test('phone sign-up: code request and registration', () async {
      handler = (o) async {
        if (o.path == '/auth/signup/otp') return (200, {'sent': true, 'expires_in_seconds': 600, 'dev_code': '424242'});
        return (201, {
          'status': 'pending',
          'waiting_for': 'institution',
          'role': 'student',
          'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
          'proof_upload_token': 'opaque',
          'proof_kinds': allProofKinds,
        });
      };
      expect(await session.requestSignupOtp(' +963991234567 '), '424242');
      expect((adapter.requests.last.data as Map)['phone'], '+963991234567');
      final r = await session.registerWithPhone({'phone': '+963991234567', 'otp_code': '424242'});
      expect(adapter.requests.last.path, '/auth/signup');
      expect(r.isPhoneSignup, isTrue);
      expect(store.pendingSignup?['login_phone'], '+963991234567');
      expect(store.pendingSignup?['method'], 'phone');
    });
  });
}
