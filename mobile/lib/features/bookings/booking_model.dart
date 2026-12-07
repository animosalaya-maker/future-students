import '../../core/dates.dart';
import '../../core/models.dart';

/// `08:30` → minutes since midnight; null when invalid.
int? parseHhmm(String? s) {
  if (s == null) return null;
  final m = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(s.trim());
  if (m == null) return null;
  final h = int.parse(m[1]!), min = int.parse(m[2]!);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

String hhmm(int minutes) => '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';

enum BookingIssue { noRoom, noDate, inPast, badTime, endBeforeStart, conflict, noPurpose }

class BookingDraft {
  BookingDraft({this.roomId, this.date, this.startsAt, this.endsAt, this.purpose = ''});
  String? roomId;
  DateTime? date;
  String? startsAt;
  String? endsAt;
  String purpose;

  /// [busy]: the room's `busy[]` from `GET /bookings/availability` (bookings + lessons).
  List<BookingIssue> validate({required DateTime today, List<Map<String, dynamic>> busy = const []}) {
    final out = <BookingIssue>[];
    if (roomId == null || roomId!.isEmpty) out.add(BookingIssue.noRoom);
    if (date == null) {
      out.add(BookingIssue.noDate);
    } else if (dateOnly(date!).isBefore(dateOnly(today))) {
      out.add(BookingIssue.inPast);
    }
    final s = parseHhmm(startsAt), e = parseHhmm(endsAt);
    if (s == null || e == null) {
      out.add(BookingIssue.badTime);
    } else if (e <= s) {
      out.add(BookingIssue.endBeforeStart);
    } else if (overlapping(busy, s, e).isNotEmpty) {
      out.add(BookingIssue.conflict);
    }
    if (purpose.trim().length < 2) out.add(BookingIssue.noPurpose);
    return out;
  }

  Map<String, dynamic> toPayload() => {
        'room_id': roomId,
        'date': apiDate(date!),
        'starts_at': hhmm(parseHhmm(startsAt)!),
        'ends_at': hhmm(parseHhmm(endsAt)!),
        'purpose': purpose.trim(),
      };
}

/// Busy entries that overlap [start, end) (minutes). Rejected / cancelled bookings never block.
List<Map<String, dynamic>> overlapping(List<Map<String, dynamic>> busy, int start, int end) => busy.where((b) {
      if (b['status'] != null && !(b['status'] == 'approved' || b['status'] == 'pending')) return false;
      final s = parseHhmm(str(b['starts_at'])), e = parseHhmm(str(b['ends_at']));
      return s != null && e != null && s < end && e > start;
    }).toList();
