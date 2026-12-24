import 'dart:convert';

import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/models.dart';

final _e164 = RegExp(r'^\+[1-9]\d{6,14}$');
final _otp = RegExp(r'^\d{6}$');
final _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

/// Who the person says they are on the "who are you?" step. The wire value is [name].
enum SignupRole { parent, student, teacher, staff, principal }

/// Country code assumed for numbers typed without one (the platform starts in Syria).
const defaultCountryCode = '+963';

/// True for an E.164 number (`+` then 7–15 digits), as the server expects.
bool isE164(String phone) => _e164.hasMatch(phone);

/// Turns what people usually type into E.164: removes spaces, dashes, dots and brackets,
/// converts Arabic-Indic digits, `00…` → `+…`, and a local number (`0991234567` or `991234567`)
/// gets [countryCode]. Anything else is returned cleaned but unchanged (then [isE164] fails).
String normalizePhone(String input, {String countryCode = defaultCountryCode}) {
  var p = _westernDigits(input).replaceAll(RegExp(r'[\s\-().\u200e\u200f]'), '');
  if (p.isEmpty) return p;
  if (p.startsWith('+')) return p;
  if (p.startsWith('00')) return '+${p.substring(2)}';
  if (!RegExp(r'^\d+$').hasMatch(p)) return p;
  final cc = countryCode.replaceAll('+', '');
  if (p.startsWith(cc) && p.length > cc.length + 8) return '+$p'; // 963991234567
  if (p.startsWith('0')) p = p.substring(1);
  return '+$cc$p';
}

String _westernDigits(String s) {
  final b = StringBuffer();
  for (final r in s.runes) {
    if (r >= 0x0660 && r <= 0x0669) {
      b.writeCharCode(0x30 + r - 0x0660); // Arabic-Indic
    } else if (r >= 0x06F0 && r <= 0x06F9) {
      b.writeCharCode(0x30 + r - 0x06F0); // Eastern Arabic-Indic (Persian)
    } else {
      b.writeCharCode(r);
    }
  }
  return b.toString();
}

/// A 6-digit sign-up code (Arabic-Indic digits accepted).
bool isOtpCode(String code) => _otp.hasMatch(_westernDigits(code.trim()));

/// Same rule as the server (`isStrongPassword`): 8+ characters with a letter and a digit.
bool isStrongPassword(String pw) =>
    pw.length >= 8 && RegExp(r'[A-Za-z\u0600-\u06FF]').hasMatch(pw) && RegExp(r'\d').hasMatch(pw);

/// Kinds of proof document the server accepts (`PROOF_KINDS`).
const allProofKinds = ['id_card', 'certificate', 'license', 'appointment_letter', 'student_card', 'family_book', 'other'];

/// Documents we suggest for a role. [role] may be the sign-up role (`principal`, `teacher` …) or
/// the role the server answered with (`school_principal`, `professor` …). `other` is always
/// offered by the screen in addition.
List<String> suggestedProofKinds(String role) => switch (role) {
      'principal' || 'school_principal' || 'university_president' => const ['license', 'id_card'],
      'teacher' || 'professor' => const ['certificate', 'appointment_letter', 'id_card'],
      'student' => const ['student_card'],
      'parent' => const ['family_book', 'id_card'],
      'staff' => const ['appointment_letter', 'id_card'],
      _ => const ['id_card'],
    };

/// What `POST /auth/google` told us about a Google identity without an account
/// (`404 google_signup_required` → `details: {signup_token, email, full_name}`).
class GoogleSignup {
  const GoogleSignup({required this.signupToken, required this.email, required this.fullName});
  final String signupToken;
  final String email;
  final String fullName;

  /// Returns null when [e] is not a `google_signup_required` error with a token.
  static GoogleSignup? fromError(ApiError e) {
    if (e.code != 'google_signup_required') return null;
    final d = e.detailsMap;
    final token = str(d['signup_token']);
    if (token.isEmpty) return null;
    return GoogleSignup(signupToken: token, email: str(d['email']), fullName: str(d['full_name']));
  }
}

/// An institution from `GET /auth/institutions`.
class InstitutionOption {
  const InstitutionOption({required this.code, required this.name, required this.type, this.city = '', this.country = ''});
  factory InstitutionOption.fromJson(Map<String, dynamic> j) => InstitutionOption(
        code: str(j['code']),
        name: str(j['name']),
        type: str(j['type']),
        city: str(j['city']),
        country: str(j['country']),
      );
  final String code;
  final String name;
  final String type; // school | university
  final String city;
  final String country;
  bool get isUniversity => type == 'university';
}

/// A child a parent names at sign-up: the school checks it before the child appears.
class ChildDraft {
  ChildDraft({this.studentNo = '', this.dateOfBirth, this.relation = 'guardian'});
  String studentNo;
  DateTime? dateOfBirth;
  String relation; // father | mother | guardian

  Map<String, dynamic> toPayload() => {
        'student_no': studentNo.trim(),
        'date_of_birth': apiDate(dateOfBirth!),
        'relation': relation,
      };
}

enum SignupIssueKind {
  noInstitution,
  nameInvalid,
  phoneInvalid,
  noChildren,
  tooManyChildren,
  childStudentNoMissing,
  childDobMissing,
  childDobInFuture,
  childDuplicate,
  newInstitutionNameInvalid,
  newInstitutionPhoneInvalid,
  // proof details (typed)
  proofTooLong,
  // phone + password sign-up
  phoneRequired,
  codeNotSent,
  codeInvalid,
  passwordWeak,
  passwordMismatch,
  emailInvalid,
}

class SignupIssue {
  const SignupIssue(this.kind, [this.child]);
  final SignupIssueKind kind;

  /// Index of the child the issue is about, if any.
  final int? child;

  @override
  bool operator ==(Object other) => other is SignupIssue && other.kind == kind && other.child == child;
  @override
  int get hashCode => Object.hash(kind, child);
  @override
  String toString() => 'SignupIssue($kind${child == null ? '' : ', $child'})';
}

/// The sign-up form's state, independent of widgets: validation and the request body for
/// `POST /auth/google/register` (with a Google [signupToken]) or `POST /auth/signup`
/// (phone + SMS code + password, when [signupToken] is null).
class SignupDraft {
  SignupDraft({this.signupToken, required this.role, this.fullName = '', this.locale});

  /// Google sign-up token; null for a sign-up with phone + password.
  final String? signupToken;
  final SignupRole role;
  String fullName;

  /// Optional contact number for Google; the account's (verified) number for a phone sign-up.
  String phone = '';
  String? locale;

  // phone + password sign-up only
  String email = '';
  String otpCode = '';
  String password = '';
  String passwordConfirm = '';

  /// The phone number a code was sent to (null until "send code" succeeded).
  String? codeSentTo;

  /// False while the server signs people up without an SMS code (`GET /auth/signup/options`).
  bool codeRequired = true;

  // "prove who you are" (typed details; documents are uploaded after the request)
  String nationalId = '';
  String employeeNo = '';
  String jobTitle = '';
  String proofNote = '';
  String licenseNo = ''; // principal: licence / permit number of the new institution

  // parent / student / teacher / staff
  InstitutionOption? institution;
  String studentNo = '';
  final List<ChildDraft> children = [];

  // principal: the new school / university
  String newName = '';
  String newType = 'school';
  String newCountry = '';
  String newCity = '';
  String newPhone = '';
  String newAddress = '';

  static const maxChildren = 10;

  bool get isPrincipal => role == SignupRole.principal;
  bool get isPhoneSignup => signupToken == null;

  /// Teachers and staff are asked for their employee number and job title.
  bool get asksEmployment => role == SignupRole.teacher || role == SignupRole.staff;

  /// The phone number as it will be sent (see [normalizePhone]).
  String get normalizedPhone => normalizePhone(phone);

  /// Checks only the phone number before asking for a code.
  SignupIssue? phoneIssue() {
    final p = phone.trim();
    if (p.isEmpty) return isPhoneSignup ? const SignupIssue(SignupIssueKind.phoneRequired) : null;
    return isE164(normalizedPhone) ? null : const SignupIssue(SignupIssueKind.phoneInvalid);
  }

  static const _limits = {'national_id': 50, 'employee_no': 50, 'job_title': 100, 'note': 1000, 'license_no': 100};

  /// A teacher who joins a university is a "doctor" (the server stores the `professor` role).
  bool get isDoctor => role == SignupRole.teacher && (institution?.isUniversity ?? false);

  List<SignupIssue> validate({DateTime? today}) {
    final out = <SignupIssue>[];
    final name = fullName.trim();
    if (name.length < 3 || name.length > 150) out.add(const SignupIssue(SignupIssueKind.nameInvalid));
    final pi = phoneIssue();
    if (pi != null) out.add(pi);
    if (isPhoneSignup) {
      final e = email.trim();
      if (e.isNotEmpty && (!_email.hasMatch(e) || e.length > 200)) out.add(const SignupIssue(SignupIssueKind.emailInvalid));
      if (!codeRequired) {
        // no SMS code step (the phone stays unverified until SMS is connected)
      } else if (pi == null && codeSentTo != normalizedPhone) {
        out.add(const SignupIssue(SignupIssueKind.codeNotSent));
      } else if (pi == null && !isOtpCode(otpCode)) {
        out.add(const SignupIssue(SignupIssueKind.codeInvalid));
      }
      if (!isStrongPassword(password)) out.add(const SignupIssue(SignupIssueKind.passwordWeak));
      if (password != passwordConfirm) out.add(const SignupIssue(SignupIssueKind.passwordMismatch));
    }
    final typed = {..._proofMap(), if (isPrincipal) 'license_no': licenseNo.trim()};
    if (typed.entries.any((e) => e.value.length > _limits[e.key]!)) out.add(const SignupIssue(SignupIssueKind.proofTooLong));

    if (isPrincipal) {
      final n = newName.trim();
      if (n.length < 3 || n.length > 200) out.add(const SignupIssue(SignupIssueKind.newInstitutionNameInvalid));
      if (newPhone.trim().length > 30) out.add(const SignupIssue(SignupIssueKind.newInstitutionPhoneInvalid));
      return out;
    }

    if (institution == null) out.add(const SignupIssue(SignupIssueKind.noInstitution));
    if (role == SignupRole.parent) {
      if (children.isEmpty) out.add(const SignupIssue(SignupIssueKind.noChildren));
      if (children.length > maxChildren) out.add(const SignupIssue(SignupIssueKind.tooManyChildren));
      final now = today ?? DateTime.now();
      final todayDate = DateTime(now.year, now.month, now.day);
      final seen = <String>{};
      for (var i = 0; i < children.length; i++) {
        final c = children[i];
        final no = c.studentNo.trim();
        if (no.isEmpty) {
          out.add(SignupIssue(SignupIssueKind.childStudentNoMissing, i));
        } else if (!seen.add(no.toLowerCase())) {
          out.add(SignupIssue(SignupIssueKind.childDuplicate, i));
        }
        if (c.dateOfBirth == null) {
          out.add(SignupIssue(SignupIssueKind.childDobMissing, i));
        } else if (!c.dateOfBirth!.isBefore(todayDate)) {
          out.add(SignupIssue(SignupIssueKind.childDobInFuture, i));
        }
      }
    }
    return out;
  }

  /// The typed proof fields that apply to this role (trimmed, empty ones left out).
  Map<String, String> _proofMap() {
    final m = {
      'national_id': nationalId.trim(),
      if (asksEmployment) 'employee_no': employeeNo.trim(),
      if (asksEmployment) 'job_title': jobTitle.trim(),
      'note': proofNote.trim(),
    };
    m.removeWhere((_, v) => v.isEmpty);
    return m;
  }

  /// `proof` object of the request, or null when nothing was typed.
  Map<String, String>? get proofPayload {
    final m = _proofMap();
    return m.isEmpty ? null : m;
  }

  /// Body for `POST /auth/google/register` or `POST /auth/signup` (see [isPhoneSignup]).
  /// Call after [validate] returned no issues.
  Map<String, dynamic> toPayload() {
    String? opt(String v) => v.trim().isEmpty ? null : v.trim();
    return {
      if (!isPhoneSignup) 'signup_token': signupToken,
      if (isPhoneSignup) ...{
        'phone': normalizedPhone,
        if (codeRequired) 'otp_code': _westernDigits(otpCode.trim()),
        'password': password,
        'email': ?opt(email)?.toLowerCase(),
      } else
        'phone': ?(opt(phone) == null ? null : normalizedPhone),
      'role': role.name,
      'full_name': fullName.trim(),
      'locale': ?locale,
      'proof': ?proofPayload,
      if (!isPrincipal) 'institution_code': institution!.code,
      if (role == SignupRole.student) 'student_no': ?opt(studentNo),
      if (role == SignupRole.parent) 'children': [for (final c in children) c.toPayload()],
      if (isPrincipal)
        'new_institution': {
          'name': newName.trim(),
          'type': newType,
          'country': ?opt(newCountry),
          'city': ?opt(newCity),
          'phone': ?opt(newPhone),
          'address': ?opt(newAddress),
          'license_no': ?opt(licenseNo),
        },
    };
  }
}

/// Reads the `exp` claim of a JWT without verifying it (only to show the user a deadline).
DateTime? jwtExpiry(String token) {
  final parts = token.split('.');
  if (parts.length != 3) return null;
  try {
    final payload = jsonDecode(utf8.decode(base64Url.decode(base64Url.normalize(parts[1]))));
    final exp = payload is Map ? payload['exp'] : null;
    return exp is num ? DateTime.fromMillisecondsSinceEpoch(exp.toInt() * 1000) : null;
  } catch (_) {
    return null;
  }
}

/// A proof document uploaded with `POST /auth/signup/proof`.
class ProofDocument {
  const ProofDocument({required this.id, required this.name, required this.kind, this.mimeType = ''});
  factory ProofDocument.fromJson(Map<String, dynamic> j) =>
      ProofDocument(id: str(j['id']), name: str(j['original_name']), kind: str(j['kind']), mimeType: str(j['mime_type']));
  final String id;
  final String name;
  final String kind;
  final String mimeType;
  bool get isPdf => mimeType == 'application/pdf' || name.toLowerCase().endsWith('.pdf');
  Map<String, dynamic> toJson() => {'id': id, 'original_name': name, 'kind': kind, 'mime_type': mimeType};
}

/// `201` answer of `POST /auth/google/register` or `POST /auth/signup`; also kept locally so the
/// waiting screen can show details (and proof can still be uploaded) after the app restarts or a
/// later sign-in answers `account_pending_approval`.
///
/// Local additions to the server answer: `method` (`google` / `phone`), `login_phone`,
/// `saved_at`, `documents` (uploaded proof) and `proof_closed` (upload no longer possible).
class PendingRegistration {
  PendingRegistration(this.raw);
  final Map<String, dynamic> raw;

  /// Wraps a fresh sign-up answer with the local fields.
  factory PendingRegistration.fromSignup(Map<String, dynamic> answer, {required String method, String? phone, DateTime? now}) =>
      PendingRegistration({
        ...answer,
        'method': method,
        'login_phone': ?phone,
        'saved_at': (now ?? DateTime.now()).toIso8601String(),
        'documents': const <Map<String, dynamic>>[],
      });

  bool get isPhoneSignup => raw['method'] == 'phone';
  String get loginPhone => str(raw['login_phone']);

  /// Token for `POST /auth/signup/proof` (header `X-Signup-Token`), valid 2 hours.
  String get proofUploadToken => str(raw['proof_upload_token']);

  /// When the upload token stops working: its `exp`, else 2 h after the sign-up was saved.
  DateTime? get proofDeadline {
    final t = proofUploadToken;
    if (t.isEmpty) return null;
    final exp = jwtExpiry(t);
    if (exp != null) return exp;
    final saved = DateTime.tryParse(str(raw['saved_at']));
    return saved?.add(const Duration(hours: 2));
  }

  /// Kinds the server accepts (falls back to the known list).
  List<String> get serverProofKinds {
    final k = strList(raw['proof_kinds']);
    return k.isEmpty ? allProofKinds : k;
  }

  /// Suggested kinds for this role, then `other`, limited to what the server accepts.
  List<String> get proofKinds {
    final ok = serverProofKinds;
    return [...suggestedProofKinds(role), 'other'].where(ok.contains).toList();
  }

  List<ProofDocument> get documents => [for (final d in asList(raw['documents'])) ProofDocument.fromJson(asMap(d))];

  /// The server keeps at most 10 documents per request.
  static const maxDocuments = 10;

  /// Upload is still possible: a token, not expired, not closed by the server, under the limit.
  bool canUploadProof([DateTime? now]) {
    final deadline = proofDeadline;
    if (deadline == null || raw['proof_closed'] == true) return false;
    if (documents.length >= maxDocuments) return false;
    return (now ?? DateTime.now()).isBefore(deadline);
  }

  PendingRegistration withDocuments(List<ProofDocument> added) =>
      PendingRegistration({...raw, 'documents': [...documents, ...added].map((d) => d.toJson()).toList()});

  PendingRegistration closeProofUpload() => PendingRegistration({...raw, 'proof_closed': true});

  /// `institution` (the school's administration approves) or `platform` (a new institution).
  String get waitingFor => str(raw['waiting_for']);
  bool get waitsForPlatform => waitingFor == 'platform';
  String get role => str(raw['role']);

  /// The student number typed at sign-up belongs to someone else; the school assigns one.
  bool get studentNoTaken => raw['student_no_taken'] == true;
  Map<String, dynamic> get _inst => asMap(raw['institution']);
  String get institutionName => str(_inst['name']);
  String get institutionCode => str(_inst['code']);
  bool get isUniversity => _inst['type'] == 'university';
  List<({String studentNo, bool found})> get childLinks =>
      [for (final c in asList(raw['child_links'])) (studentNo: str(c['student_no']), found: c['found'] == true)];
}
