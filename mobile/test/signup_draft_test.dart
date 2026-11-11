import 'package:edu_mobile/core/api_error.dart';
import 'package:edu_mobile/features/onboarding/signup_draft.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final today = DateTime(2026, 11, 11, 9);
  const school = InstitutionOption(code: 'demo-school', name: 'مدرسة النور', type: 'school', city: 'دمشق');
  const uni = InstitutionOption(code: 'demo-university', name: 'جامعة', type: 'university');

  SignupDraft draft(SignupRole role) => SignupDraft(signupToken: 'tok-123', role: role, fullName: '  Rami Haddad ', locale: 'ar');

  group('GoogleSignup', () {
    test('reads signup details from google_signup_required', () {
      final e = ApiError(code: 'google_signup_required', status: 404, details: {'signup_token': 'abc', 'email': 'r@x.com', 'full_name': 'Rami'});
      final s = GoogleSignup.fromError(e)!;
      expect((s.signupToken, s.email, s.fullName), ('abc', 'r@x.com', 'Rami'));
    });

    test('ignores other errors and missing tokens', () {
      expect(GoogleSignup.fromError(ApiError(code: 'account_pending_approval', status: 403)), isNull);
      expect(GoogleSignup.fromError(ApiError(code: 'google_signup_required', details: {'email': 'x'})), isNull);
    });
  });

  group('parent children validation', () {
    test('a parent needs an institution and at least one child', () {
      final d = draft(SignupRole.parent);
      expect(d.validate(today: today), containsAll(const [SignupIssue(SignupIssueKind.noInstitution), SignupIssue(SignupIssueKind.noChildren)]));
    });

    test('each child needs a student number and a past date of birth', () {
      final d = draft(SignupRole.parent)
        ..institution = school
        ..children.addAll([
          ChildDraft(),
          ChildDraft(studentNo: 'S-1', dateOfBirth: DateTime(2026, 11, 11)),
          ChildDraft(studentNo: 's-1', dateOfBirth: DateTime(2015, 3, 2)),
        ]);
      expect(d.validate(today: today), const [
        SignupIssue(SignupIssueKind.childStudentNoMissing, 0),
        SignupIssue(SignupIssueKind.childDobMissing, 0),
        SignupIssue(SignupIssueKind.childDobInFuture, 1),
        SignupIssue(SignupIssueKind.childDuplicate, 2),
      ]);
    });

    test('a complete parent form is valid; more than 10 children is not', () {
      final d = draft(SignupRole.parent)
        ..institution = school
        ..children.add(ChildDraft(studentNo: 'S-1', dateOfBirth: DateTime(2015, 3, 2)));
      expect(d.validate(today: today), isEmpty);
      for (var i = 0; i < 10; i++) {
        d.children.add(ChildDraft(studentNo: 'N$i', dateOfBirth: DateTime(2014)));
      }
      expect(d.validate(today: today), contains(const SignupIssue(SignupIssueKind.tooManyChildren)));
    });
  });

  test('name and phone are checked for every role', () {
    final d = draft(SignupRole.staff)
      ..institution = school
      ..fullName = 'ab'
      ..phone = '0991234567';
    expect(d.validate(today: today), const [SignupIssue(SignupIssueKind.nameInvalid), SignupIssue(SignupIssueKind.phoneInvalid)]);
    d
      ..fullName = 'Abdo'
      ..phone = '+963991234567';
    expect(d.validate(today: today), isEmpty);
  });

  group('register payload', () {
    test('parent: institution, trimmed name and children with ISO dates', () {
      final d = draft(SignupRole.parent)
        ..institution = school
        ..phone = ' +963991234567 '
        ..studentNo = 'ignored for parents'
        ..children.add(ChildDraft(studentNo: ' S-1 ', dateOfBirth: DateTime(2015, 3, 2), relation: 'mother'));
      expect(d.toPayload(), {
        'signup_token': 'tok-123',
        'role': 'parent',
        'full_name': 'Rami Haddad',
        'phone': '+963991234567',
        'locale': 'ar',
        'institution_code': 'demo-school',
        'children': [
          {'student_no': 'S-1', 'date_of_birth': '2015-03-02', 'relation': 'mother'},
        ],
      });
    });

    test('student: optional student number; empty phone is left out', () {
      final d = draft(SignupRole.student)..institution = school;
      expect(d.toPayload(), {'signup_token': 'tok-123', 'role': 'student', 'full_name': 'Rami Haddad', 'locale': 'ar', 'institution_code': 'demo-school'});
      d.studentNo = ' 2024-17 ';
      expect(d.toPayload()['student_no'], '2024-17');
    });

    test('teacher at a university is a doctor but is sent as teacher', () {
      final d = draft(SignupRole.teacher)..institution = uni;
      expect(d.isDoctor, isTrue);
      expect(d.toPayload(), {'signup_token': 'tok-123', 'role': 'teacher', 'full_name': 'Rami Haddad', 'locale': 'ar', 'institution_code': 'demo-university'});
      expect((draft(SignupRole.teacher)..institution = school).isDoctor, isFalse);
    });

    test('staff: only the common fields', () {
      final d = draft(SignupRole.staff)..institution = school;
      expect(d.toPayload().keys, unorderedEquals(['signup_token', 'role', 'full_name', 'locale', 'institution_code']));
    });

    test('principal: a new institution and no institution code', () {
      final d = draft(SignupRole.principal)
        ..newName = ' مدرسة الأمل '
        ..newType = 'university'
        ..newCity = 'حلب'
        ..newCountry = ''
        ..newAddress = 'شارع 1';
      expect(d.validate(today: today), isEmpty, reason: 'no institution search for principals');
      expect(d.toPayload(), {
        'signup_token': 'tok-123',
        'role': 'principal',
        'full_name': 'Rami Haddad',
        'locale': 'ar',
        'new_institution': {'name': 'مدرسة الأمل', 'type': 'university', 'city': 'حلب', 'address': 'شارع 1'},
      });
      expect((draft(SignupRole.principal)..newName = 'ab').validate(today: today), [const SignupIssue(SignupIssueKind.newInstitutionNameInvalid)]);
    });
  });

  test('pending registration answer', () {
    final r = PendingRegistration({
      'status': 'pending',
      'waiting_for': 'institution',
      'role': 'parent',
      'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
      'child_links': [
        {'student_no': 'S-1', 'found': true},
        {'student_no': 'S-9', 'found': false},
      ],
    });
    expect(r.waitsForPlatform, isFalse);
    expect(r.institutionName, 'مدرسة النور');
    expect(r.childLinks.map((c) => (c.studentNo, c.found)), [('S-1', true), ('S-9', false)]);
  });
}
