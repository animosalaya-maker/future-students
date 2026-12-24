/// Typed views over the most used API payloads. Everything else is read from JSON maps
/// with the small helpers at the bottom of this file.
library;

const adminRoles = {'school_principal', 'university_president', 'vice_principal', 'super_admin'};
const teacherRoles = {'teacher', 'professor'};

/// Absence reasons, in the order they are offered in the form.
const absenceReasons = ['illness', 'doctor_visit', 'family', 'travel', 'official_appointment', 'personal', 'other'];

class Institution {
  Institution(this.raw);
  final Map<String, dynamic> raw;

  String get id => str(raw['id']);
  String get name => str(raw['name']);
  String get code => str(raw['code']);
  bool get isUniversity => raw['type'] == 'university';
  String get timezone => str(raw['timezone']);
  int get absenceLeadDays => toInt(raw['absence_lead_days']) ?? 0;
  bool get allowEmergencyAbsence => raw['allow_emergency_absence'] == true;
  bool get allowStudentAbsenceRequests => raw['allow_student_absence_requests'] == true;
  List<String> get documentRequiredReasons => strList(raw['document_required_reasons']);
  List<String> get mandatoryNotificationTypes => strList(raw['mandatory_notification_types']);
}

class Me {
  Me(this.raw);
  final Map<String, dynamic> raw;

  String get id => str(raw['id']);
  String get fullName => str(raw['full_name']);
  String? get email => raw['email'] as String?;
  String? get phone => raw['phone'] as String?;
  String? get locale => raw['locale'] as String?;
  bool get mustChangePassword => raw['must_change_password'] == true;
  List<String> get roles => strList(raw['roles']);
  Set<String> get permissions => strList(raw['permissions']).toSet();
  Map<String, bool> get notificationPrefs {
    final p = raw['notification_prefs'];
    if (p is! Map) return {};
    return p.map((k, v) => MapEntry(k.toString(), v == true));
  }

  Institution? get institution => raw['institution'] is Map ? Institution(Map<String, dynamic>.from(raw['institution'] as Map)) : null;
  String? get studentSectionId => (raw['student'] is Map) ? (raw['student'] as Map)['section_id'] as String? : null;
  String? get studentSectionName => (raw['student'] is Map) ? (raw['student'] as Map)['section_name'] as String? : null;

  bool has(String role) => roles.contains(role);

  /// The platform owner. Only this role ever sees the owner section (home, routes, notifications).
  bool get isSuperAdmin => has('super_admin');
  bool get isAdmin => roles.any(adminRoles.contains);
  bool get isTeacher => roles.any(teacherRoles.contains);
  bool get isParent => has('parent');
  bool get isStudent => has('student');
  bool get isStaffOnly => !isAdmin && !isTeacher && !isParent && !isStudent;
  bool can(String perm) => permissions.contains(perm);

  /// Whether this user may file absence requests from the app.
  bool get canRequestAbsence =>
      isParent || (isStudent && (institution?.allowStudentAbsenceRequests ?? false) && can('absence.submit'));

  /// Whether this user reviews absence requests (teachers for their classes, admins for all).
  bool get reviewsAbsences => can('absence.review') && (isTeacher || isAdmin);

  /// Students are not allowed to use direct messages (child protection rule on the server).
  bool get canMessage => can('messages.send') && !(roles.length == 1 && isStudent);

  Me copyWith(Map<String, dynamic> changes) => Me({...raw, ...changes});
}

class Child {
  Child(this.raw);
  final Map<String, dynamic> raw;
  String get id => str(raw['id']);
  String get fullName => str(raw['full_name']);
  String? get sectionId => raw['section_id'] as String?;
  String get sectionName => str(raw['section_name']);
  String get studentNo => str(raw['student_no']);
}

// ------------------------------------------------------------------ JSON helpers
String str(Object? v) => v?.toString() ?? '';
int? toInt(Object? v) => v is int ? v : (v is num ? v.toInt() : int.tryParse(v?.toString() ?? ''));
double? toDouble(Object? v) => v is num ? v.toDouble() : double.tryParse(v?.toString() ?? '');
List<String> strList(Object? v) => v is List ? v.map((e) => e.toString()).toList() : const [];
Map<String, dynamic> asMap(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> asList(Object? v) =>
    v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];

/// `12.50` → `12.5`, `10.0` → `10`.
String fmtNum(Object? v) {
  final d = toDouble(v);
  if (d == null) return '–';
  return d == d.roundToDouble() ? d.toInt().toString() : d.toStringAsFixed(1);
}
