import '../../core/dates.dart';

enum TeacherAbsenceIssue { noTeacher, noStart, endBeforeStart, rangeTooLong, noPeriods, reasonTooLong }

/// Admin form "register a teacher absence" (`POST /teacher-absences`).
class TeacherAbsenceDraft {
  TeacherAbsenceDraft({this.teacherId, this.startsOn, this.endsOn, this.wholeDay = true, Set<int>? periods, this.reason = ''})
      : periods = periods ?? <int>{};

  static const maxDays = 120;
  static const maxPeriodNo = 14;

  String? teacherId;
  DateTime? startsOn;
  DateTime? endsOn;
  bool wholeDay;
  final Set<int> periods;
  String reason;

  /// End date used when none was picked: a single day.
  DateTime? get effectiveEnd => endsOn ?? startsOn;

  List<TeacherAbsenceIssue> validate() {
    final out = <TeacherAbsenceIssue>[];
    if (teacherId == null || teacherId!.isEmpty) out.add(TeacherAbsenceIssue.noTeacher);
    final s = startsOn == null ? null : dateOnly(startsOn!);
    final e = effectiveEnd == null ? null : dateOnly(effectiveEnd!);
    if (s == null) {
      out.add(TeacherAbsenceIssue.noStart);
    } else if (e!.isBefore(s)) {
      out.add(TeacherAbsenceIssue.endBeforeStart);
    } else if (e.difference(s).inDays + 1 > maxDays) {
      out.add(TeacherAbsenceIssue.rangeTooLong);
    }
    if (!wholeDay && periods.where((p) => p >= 1 && p <= maxPeriodNo).isEmpty) out.add(TeacherAbsenceIssue.noPeriods);
    if (reason.trim().length > 500) out.add(TeacherAbsenceIssue.reasonTooLong);
    return out;
  }

  Map<String, dynamic> toPayload() => {
        'teacher_user_id': teacherId,
        'starts_on': apiDate(startsOn!),
        'ends_on': apiDate(effectiveEnd!),
        'period_nos': wholeDay ? null : (periods.where((p) => p >= 1 && p <= maxPeriodNo).toList()..sort()),
        if (reason.trim().isNotEmpty) 'reason': reason.trim(),
        'auto_assign': true,
      };
}
