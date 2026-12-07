import '../../core/models.dart';

/// The latest thing a parent should know about today's bus trips of one child.
class TripSummary {
  const TripSummary({this.direction, this.tripStatus, this.myStatus, this.delayMinutes, this.lastMessage});
  final String? direction; // to_school | from_school
  final String? tripStatus; // in_progress | completed
  final String? myStatus; // boarded | absent | dropped_off
  final int? delayMinutes;
  final String? lastMessage;

  bool get isEmpty => direction == null;
}

/// Picks the most recent trip of the day and its latest delay / message.
TripSummary summarizeTrips(List<Map<String, dynamic>> trips) {
  if (trips.isEmpty) return const TripSummary();
  final t = trips.last;
  int? delay;
  String? message;
  for (final e in asList(t['events'])) {
    if (e['kind'] == 'delay') delay = toInt(e['delay_minutes']);
    final m = str(e['message']).trim();
    if (m.isNotEmpty) message = m;
  }
  return TripSummary(
    direction: str(t['direction']),
    tripStatus: str(t['status']),
    myStatus: t['my_status'] == null ? null : str(t['my_status']),
    delayMinutes: delay,
    lastMessage: message,
  );
}
