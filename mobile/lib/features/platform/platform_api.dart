/// Platform owner (role `super_admin`) data: `/api/platform/...`.
/// Typed views over the JSON the server sends, and the calls the owner screens make.
library;

import '../../core/api_client.dart';
import '../../core/models.dart';

/// Institution codes accepted by the server (`approve {code}`).
final institutionCodeRe = RegExp(r'^[a-z0-9-]{2,40}$');

/// One figure on the owner overview.
class OwnerStat {
  const OwnerStat(this.key, this.value);
  final String key;
  final num value;
}

/// Order in which the overview totals are shown. Unknown keys sent by the server are appended.
const ownerStatOrder = [
  'pending_applications',
  'schools',
  'universities',
  'teachers',
  'students',
  'parents',
  'active_today',
  'active_7d',
  'pending_users',
  'suspended_institutions',
  'revenue_this_month',
  'revenue_total',
  'active_subscriptions',
  'subscriptions_ending_30d',
  'open_errors',
];

/// `GET /platform/overview` → `{totals, months[], institutions[], pending_applications[], recent_activity[]}`.
class PlatformOverview {
  PlatformOverview(this.raw);
  final Map<String, dynamic> raw;

  Map<String, dynamic> get totals => asMap(raw['totals']);
  num total(String key) => toDouble(totals[key]) ?? 0;
  int get pendingCount => toInt(totals['pending_applications']) ?? pendingApplications.length;

  /// Numeric totals in display order (known keys first, then anything new the server adds).
  List<OwnerStat> get stats {
    final t = totals;
    final out = <OwnerStat>[];
    for (final k in ownerStatOrder) {
      final v = t[k];
      if (v is num || (v != null && num.tryParse(v.toString()) != null)) out.add(OwnerStat(k, toDouble(v)!));
    }
    for (final e in t.entries) {
      if (ownerStatOrder.contains(e.key)) continue;
      final v = toDouble(e.value);
      if (v != null) out.add(OwnerStat(e.key, v));
    }
    return out;
  }

  List<Map<String, dynamic>> get months => asList(raw['months']);
  List<Map<String, dynamic>> get institutions => asList(raw['institutions']);
  List<Map<String, dynamic>> get pendingApplications => asList(raw['pending_applications']);
  List<Map<String, dynamic>> get recentActivity => asList(raw['recent_activity']);
}

/// A row of `GET /platform/institutions` (an institution, or an application while `approval_status = pending`).
class PlatformInstitution {
  PlatformInstitution(this.raw);
  final Map<String, dynamic> raw;

  String get id => str(raw['id']);
  String get name => str(raw['name']);
  String get code => str(raw['code']);
  String get type => str(raw['type']);
  bool get isUniversity => type == 'university';
  String? get city => _opt(raw['city']);
  String? get country => _opt(raw['country']);
  String? get address => _opt(raw['address']);
  String? get phone => _opt(raw['phone']);
  String? get email => _opt(raw['email']);
  String? get principalName => _opt(raw['principal_name']) ?? _opt(raw['applicant']);
  String get approvalStatus => str(raw['approval_status']).isEmpty ? 'approved' : str(raw['approval_status']);
  bool get isPending => approvalStatus == 'pending';
  bool get isActive => raw['is_active'] == true;
  String? get subscriptionStatus => _opt(raw['subscription_status']);
  String? get approvalNote => _opt(raw['approval_note']);
  Object? get createdAt => raw['created_at'];
  Object? get approvedAt => raw['approved_at'];
  String get place => [city, country].whereType<String>().join('، ');

  /// pending / rejected / active / suspended.
  String get displayStatus => switch (approvalStatus) {
    'pending' => 'pending',
    'rejected' => 'rejected',
    _ => isActive ? 'active' : 'suspended',
  };
}

/// `GET /platform/institutions/:id/signup-documents` → `{applicant, documents[]}`.
class SignupDocuments {
  SignupDocuments(this.raw);
  final Map<String, dynamic> raw;

  Map<String, dynamic>? get applicant => raw['applicant'] is Map ? asMap(raw['applicant']) : null;
  Map<String, dynamic> get note => asMap(applicant?['signup_note']);
  Map<String, dynamic> get proof => asMap(note['proof']);
  String? get method => _opt(note['method']);
  String? get licenseNo => _opt(note['license_no']);
  bool get phoneVerified => applicant?['phone_verified_at'] != null;
  List<SignupDocument> get documents => asList(raw['documents']).map(SignupDocument.new).toList();

  /// Typed proof the applicant entered, as (key, value) pairs; empty values are skipped.
  /// Keys: national_id, employee_no, job_title, license_no, note.
  List<(String, String)> get typedProof => [
    for (final k in const ['national_id', 'employee_no', 'job_title'])
      if (_opt(proof[k]) != null) (k, _opt(proof[k])!),
    if (licenseNo != null) ('license_no', licenseNo!),
    if (_opt(proof['note']) != null) ('note', _opt(proof['note'])!),
  ];
}

class SignupDocument {
  SignupDocument(this.raw);
  final Map<String, dynamic> raw;
  String get id => str(raw['id']);
  String get kind => str(raw['kind']);
  String get fileId => str(raw['file_id']);
  String get name => str(raw['original_name']);
  String get mimeType => str(raw['mime_type']);
  int get size => toInt(raw['size_bytes']) ?? 0;
  bool get isImage => mimeType.startsWith('image/');

  /// Ready signed link (valid 5 minutes).
  String? get link => _opt(raw['link']);
}

/// Filters of `GET /platform/teachers`.
class TeacherQuery {
  const TeacherQuery({this.q = '', this.institutionId, this.institutionType, this.status, this.sort = 'name', this.offset = 0, this.limit = 50});
  final String q;
  final String? institutionId;
  final String? institutionType;
  final String? status;
  final String sort;
  final int offset;
  final int limit;

  Map<String, dynamic> toQuery() => {
    'q': q.trim(),
    'institution_id': institutionId,
    'institution_type': institutionType,
    'status': status,
    'sort': sort,
    'offset': offset,
    'limit': limit,
  };

  TeacherQuery page(int offset) =>
      TeacherQuery(q: q, institutionId: institutionId, institutionType: institutionType, status: status, sort: sort, offset: offset, limit: limit);
}

/// `GET /platform/teachers` → `{total, rows[], summary}`.
class TeachersPage {
  TeachersPage(this.raw);
  final Map<String, dynamic> raw;
  int get total => toInt(raw['total']) ?? 0;
  List<Map<String, dynamic>> get rows => asList(raw['rows']);
  Map<String, dynamic> get summary => asMap(raw['summary']);
}

/// The calls the owner screens make. Every one of them is refused by the server (403) for
/// anybody who is not a platform admin.
class PlatformApi {
  PlatformApi(this.api);
  final ApiClient api;

  Future<PlatformOverview> overview() async => PlatformOverview(asMap(await api.get('/platform/overview')));

  Future<List<PlatformInstitution>> institutions({String? approvalStatus, String? q}) async =>
      asList(await api.get('/platform/institutions', query: {'approval_status': approvalStatus, 'q': q})).map(PlatformInstitution.new).toList();

  Future<List<PlatformInstitution>> applications() => institutions(approvalStatus: 'pending');

  /// There is no `GET /platform/institutions/:id`: the row is taken from the list.
  Future<PlatformInstitution?> institution(String id) async {
    for (final i in await institutions()) {
      if (i.id == id) return i;
    }
    return null;
  }

  Future<SignupDocuments> signupDocuments(String institutionId) async =>
      SignupDocuments(asMap(await api.get('/platform/institutions/$institutionId/signup-documents')));

  /// Approves an application. [code] is sent only when it differs from the current one.
  Future<PlatformInstitution> approve(PlatformInstitution inst, {String? code, String? note}) async {
    final c = code?.trim();
    final n = note?.trim();
    final r = await api.post(
      '/platform/institutions/${inst.id}/approve',
      data: {if (c != null && c.isNotEmpty && c != inst.code) 'code': c, if (n != null && n.isNotEmpty) 'note': n},
    );
    return PlatformInstitution(asMap(r));
  }

  /// Rejects an application; the server requires a note of 3+ characters.
  Future<void> reject(String institutionId, String note) async {
    await api.post('/platform/institutions/$institutionId/reject', data: {'note': note.trim()});
  }

  Future<TeachersPage> teachers(TeacherQuery q) async => TeachersPage(asMap(await api.get('/platform/teachers', query: q.toQuery())));

  Future<Map<String, dynamic>> teacher(String id) async => asMap(await api.get('/platform/teachers/$id'));
}

String? _opt(Object? v) {
  final s = v?.toString().trim();
  return s == null || s.isEmpty ? null : s;
}
