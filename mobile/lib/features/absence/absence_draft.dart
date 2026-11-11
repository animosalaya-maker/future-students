import '../../core/dates.dart';
import '../../core/files.dart';

/// Problems that block sending an absence request (checked before calling the API;
/// the server re-validates everything).
enum AbsenceIssue { noStudent, noDate, leadTime, emergencyNotToday, noReason, noPeriod, documentRequired, detailsTooLong }

/// The absence request being written. Serialisable so an unsent request survives
/// network failures, app restarts and sign-outs.
class AbsenceDraft {
  AbsenceDraft({
    this.kind = 'advance',
    this.scope = 'full_day',
    this.studentId,
    this.date,
    this.periodId,
    this.periodLabel,
    this.reason,
    this.details = '',
    List<LocalAttachment>? files,
  }) : files = files ?? [];

  String kind; // advance | emergency
  String scope; // full_day | lecture
  String? studentId;
  DateTime? date;
  String? periodId;
  String? periodLabel;
  String? reason;
  String details;
  List<LocalAttachment> files;

  bool get isEmergency => kind == 'emergency';
  bool get isEmpty => date == null && reason == null && details.trim().isEmpty && files.isEmpty;

  /// Validates the draft.
  ///
  /// * [today] — the current date (device clock; the server checks in the institution time zone)
  /// * [earliestOverride] — `details.earliest_date` from a previous `lead_time_not_met` answer
  /// * [forDraft] — saving as a server draft only needs the fields the API requires
  List<AbsenceIssue> validate({
    required DateTime today,
    required int leadDays,
    required List<String> documentRequiredReasons,
    bool forDraft = false,
    DateTime? earliestOverride,
  }) {
    final issues = <AbsenceIssue>[];
    if (studentId == null || studentId!.isEmpty) issues.add(AbsenceIssue.noStudent);
    if (date == null) {
      issues.add(AbsenceIssue.noDate);
    } else if (!forDraft) {
      if (isEmergency) {
        if (dateOnly(date!) != dateOnly(today)) issues.add(AbsenceIssue.emergencyNotToday);
      } else {
        var earliest = earliestAdvanceDate(today, leadDays);
        if (earliestOverride != null && earliestOverride.isAfter(earliest)) earliest = dateOnly(earliestOverride);
        if (dateOnly(date!).isBefore(earliest)) issues.add(AbsenceIssue.leadTime);
      }
    }
    if (reason == null) issues.add(AbsenceIssue.noReason);
    if (scope == 'lecture' && (periodId == null || periodId!.isEmpty)) issues.add(AbsenceIssue.noPeriod);
    if (!forDraft && reason != null && documentRequiredReasons.contains(reason) && files.isEmpty) {
      issues.add(AbsenceIssue.documentRequired);
    }
    if (details.length > 3000) issues.add(AbsenceIssue.detailsTooLong);
    return issues;
  }

  /// Body for `POST /api/absence-requests`.
  Map<String, dynamic> toPayload({required bool isParent, required List<String> fileIds, bool asDraft = false}) => {
        if (isParent) 'student_user_id': studentId,
        'kind': kind,
        'scope': scope,
        'absence_date': apiDate(date!),
        if (scope == 'lecture') 'timetable_period_id': periodId,
        'reason': reason,
        if (details.trim().isNotEmpty) 'details': details.trim(),
        if (fileIds.isNotEmpty) 'file_ids': fileIds,
        if (asDraft) 'save_as_draft': true,
      };

  Map<String, dynamic> toJson() => {
        'kind': kind,
        'scope': scope,
        'student_id': studentId,
        'date': date == null ? null : apiDate(date!),
        'period_id': periodId,
        'period_label': periodLabel,
        'reason': reason,
        'details': details,
        'files': files.map((f) => f.toJson()).toList(),
      };

  static AbsenceDraft fromJson(Map<String, dynamic> j) => AbsenceDraft(
        kind: (j['kind'] as String?) ?? 'advance',
        scope: (j['scope'] as String?) ?? 'full_day',
        studentId: j['student_id'] as String?,
        date: parseApiDate(j['date'] as String?),
        periodId: j['period_id'] as String?,
        periodLabel: j['period_label'] as String?,
        reason: j['reason'] as String?,
        details: (j['details'] as String?) ?? '',
        files: ((j['files'] as List?) ?? const []).whereType<Map>().map((m) => LocalAttachment.fromJson(Map<String, dynamic>.from(m))).toList(),
      );
}
