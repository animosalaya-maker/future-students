import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/models.dart';

final _e164 = RegExp(r'^\+[1-9]\d{6,14}$');

/// Who the person says they are on the "who are you?" step. The wire value is [name].
enum SignupRole { parent, student, teacher, staff, principal }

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
/// `POST /auth/google/register`.
class SignupDraft {
  SignupDraft({required this.signupToken, required this.role, this.fullName = '', this.locale});

  final String signupToken;
  final SignupRole role;
  String fullName;
  String phone = '';
  String? locale;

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

  /// A teacher who joins a university is a "doctor" (the server stores the `professor` role).
  bool get isDoctor => role == SignupRole.teacher && (institution?.isUniversity ?? false);

  List<SignupIssue> validate({DateTime? today}) {
    final out = <SignupIssue>[];
    final name = fullName.trim();
    if (name.length < 3 || name.length > 150) out.add(const SignupIssue(SignupIssueKind.nameInvalid));
    final p = phone.trim();
    if (p.isNotEmpty && !_e164.hasMatch(p)) out.add(const SignupIssue(SignupIssueKind.phoneInvalid));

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

  /// Body for `POST /auth/google/register`. Call after [validate] returned no issues.
  Map<String, dynamic> toPayload() {
    String? opt(String v) => v.trim().isEmpty ? null : v.trim();
    return {
      'signup_token': signupToken,
      'role': role.name,
      'full_name': fullName.trim(),
      'phone': ?opt(phone),
      'locale': ?locale,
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
        },
    };
  }
}

/// `201` answer of `POST /auth/google/register`; also kept locally so the waiting screen can
/// show details when a later Google sign-in answers `account_pending_approval`.
class PendingRegistration {
  PendingRegistration(this.raw);
  final Map<String, dynamic> raw;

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
