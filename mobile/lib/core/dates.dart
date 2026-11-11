import 'package:intl/intl.dart';

/// Date helpers. The API speaks `YYYY-MM-DD` for dates and ISO-8601 for timestamps.

DateTime dateOnly(DateTime d) => DateTime(d.year, d.month, d.day);

/// `2026-11-12` → local midnight of that day. Returns null when it cannot be parsed.
DateTime? parseApiDate(String? s) {
  if (s == null || s.length < 10) return null;
  final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(s);
  if (m == null) return null;
  return DateTime(int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!));
}

String apiDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime? parseTimestamp(Object? s) => s == null ? null : DateTime.tryParse(s.toString())?.toLocal();

/// First date an *advance* absence request may target: today + lead days.
/// (The server re-checks in the institution's time zone and answers `lead_time_not_met`
/// with `details.earliest_date` — the form then adopts the server's date.)
DateTime earliestAdvanceDate(DateTime today, int leadDays) => dateOnly(today).add(Duration(days: leadDays < 0 ? 0 : leadDays));

/// Whether [date] is allowed for an advance request.
bool meetsLeadTime(DateTime date, DateTime today, int leadDays) => !dateOnly(date).isBefore(earliestAdvanceDate(today, leadDays));

String formatDate(DateTime d, String locale) => DateFormat.yMMMEd(locale).format(d);
String formatShortDate(DateTime d, String locale) => DateFormat.MMMd(locale).format(d);
String formatDateTime(DateTime d, String locale) => DateFormat.yMMMd(locale).add_Hm().format(d);
String formatClock(DateTime d, String locale) => DateFormat.Hm(locale).format(d);

/// `08:00:00` → `08:00`.
String formatTimeOfDay(Object? s) {
  final t = s?.toString() ?? '';
  return t.length >= 5 ? t.substring(0, 5) : t;
}

/// Formats an API date string for display; falls back to the raw string.
String displayApiDate(Object? s, String locale) {
  final d = parseApiDate(s?.toString());
  return d == null ? (s?.toString() ?? '') : formatDate(d, locale);
}

String displayTimestamp(Object? s, String locale) {
  final d = parseTimestamp(s);
  return d == null ? '' : formatDateTime(d, locale);
}

/// `mm:ss` or `h:mm:ss` countdown.
String formatCountdown(Duration d) {
  if (d.isNegative) d = Duration.zero;
  final h = d.inHours;
  final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
  final s = d.inSeconds.remainder(60).toString().padLeft(2, '0');
  return h > 0 ? '$h:$m:$s' : '$m:$s';
}
