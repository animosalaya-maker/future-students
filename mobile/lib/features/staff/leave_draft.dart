import '../../core/dates.dart';

const leaveKinds = ['annual', 'sick', 'emergency', 'unpaid'];

enum LeaveIssue { noKind, noStart, endBeforeStart, inPast, spansYears, insufficientBalance, reasonTooLong }

/// A leave request (`POST /staff/leaves`).
class LeaveDraft {
  LeaveDraft({this.kind = 'annual', this.startsOn, this.endsOn, this.reason = ''});
  String? kind;
  DateTime? startsOn;
  DateTime? endsOn;
  String reason;

  DateTime? get effectiveEnd => endsOn ?? startsOn;

  /// Calendar days, both ends included (as the server counts).
  int get days {
    if (startsOn == null || effectiveEnd == null) return 0;
    final d = dateOnly(effectiveEnd!).difference(dateOnly(startsOn!)).inDays + 1;
    return d < 0 ? 0 : d;
  }

  /// [available]: remaining annual days (null when unknown: the server checks).
  List<LeaveIssue> validate({required DateTime today, int? available}) {
    final out = <LeaveIssue>[];
    if (kind == null || !leaveKinds.contains(kind)) out.add(LeaveIssue.noKind);
    if (startsOn == null) {
      out.add(LeaveIssue.noStart);
    } else {
      final s = dateOnly(startsOn!);
      final e = dateOnly(effectiveEnd!);
      if (e.isBefore(s)) {
        out.add(LeaveIssue.endBeforeStart);
      } else {
        if ((kind == 'annual' || kind == 'unpaid') && s.isBefore(dateOnly(today))) out.add(LeaveIssue.inPast);
        if (s.year != e.year) out.add(LeaveIssue.spansYears);
        if (kind == 'annual' && available != null && days > available) out.add(LeaveIssue.insufficientBalance);
      }
    }
    if (reason.trim().length > 2000) out.add(LeaveIssue.reasonTooLong);
    return out;
  }

  Map<String, dynamic> toPayload({List<String> fileIds = const []}) => {
        'kind': kind,
        'starts_on': apiDate(startsOn!),
        'ends_on': apiDate(effectiveEnd!),
        if (reason.trim().isNotEmpty) 'reason': reason.trim(),
        if (fileIds.isNotEmpty) 'file_ids': fileIds,
      };
}

