import 'package:flutter/material.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import 'booking_model.dart';

const roomKinds = ['classroom', 'hall', 'lab', 'other'];

Color bookingStatusColor(String s) => switch (s) {
      'approved' => Colors.green.shade700,
      'rejected' => Colors.red.shade700,
      'cancelled' => Colors.grey.shade600,
      _ => Colors.orange.shade800, // pending
    };

String bookingIssueText(AppLocalizations l, BookingIssue i) => switch (i) {
      BookingIssue.noRoom || BookingIssue.noDate => l.fieldRequired,
      BookingIssue.inPast => l.errDateInPast,
      BookingIssue.badTime => l.fieldRequired,
      BookingIssue.endBeforeStart => l.errEndTimeBeforeStart,
      BookingIssue.conflict => l.errBookingConflict,
      BookingIssue.noPurpose => l.fieldRequired,
    };

String _busyText(AppLocalizations l, Map<String, dynamic> b) {
  final time = '${str(b['starts_at'])}–${str(b['ends_at'])}';
  if (b['source'] == 'timetable') return '$time • ${l.lessonLabel}: ${str(b['subject_name'])}';
  return '$time • ${str(b['booked_by_name'])}${b['status'] == 'pending' ? ' (${l.bookingStatus('pending')})' : ''}';
}

/// "حجز قاعة/مختبر": availability of rooms on a day + my bookings.
class BookingsScreen extends StatelessWidget {
  const BookingsScreen({super.key, this.initialTab = 0});
  final int initialTab;
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return DefaultTabController(
      length: 2,
      initialIndex: initialTab.clamp(0, 1),
      child: Scaffold(
        appBar: AppBar(title: Text(l.roomBooking), bottom: TabBar(tabs: [Tab(text: l.roomAvailability), Tab(text: l.myBookings)])),
        body: const TabBarView(children: [_Availability(), _MyBookings()]),
      ),
    );
  }
}

class _Availability extends StatefulWidget {
  const _Availability();
  @override
  State<_Availability> createState() => _AvailabilityState();
}

class _AvailabilityState extends State<_Availability> {
  DateTime _date = dateOnly(DateTime.now());
  String? _kind;
  final _view = GlobalKey<RemoteViewState>();

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final today = dateOnly(DateTime.now());
    return Column(children: [
      SizedBox(
        height: 56,
        child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8), children: [
          OutlinedButton.icon(
            icon: const Icon(Icons.calendar_today, size: 18),
            label: Text(_date == today ? l.today : formatShortDate(_date, l.localeName)),
            onPressed: () async {
              final p = await showDatePicker(context: context, firstDate: today, lastDate: today.add(const Duration(days: 180)), initialDate: _date);
              if (p != null) setState(() => _date = p);
            },
          ),
          const SizedBox(width: 8),
          ChoiceChip(label: Text(l.allRooms), selected: _kind == null, onSelected: (_) => setState(() => _kind = null)),
          for (final k in roomKinds)
            Padding(
              padding: const EdgeInsetsDirectional.only(start: 8),
              child: ChoiceChip(label: Text(l.roomKind(k)), selected: _kind == k, onSelected: (_) => setState(() => _kind = k)),
            ),
        ]),
      ),
      Expanded(
        child: RemoteView(
          key: _view,
          load: () => context.services.api.get('/bookings/availability', query: {'date': apiDate(_date), 'kind': _kind}),
          isEmpty: (d) => asList(asMap(d)['rooms']).isEmpty,
          emptyText: l.noRooms,
          emptyIcon: Icons.meeting_room_outlined,
          builder: (context, data, reload) => ListView(padding: const EdgeInsets.fromLTRB(12, 4, 12, 32), children: [
            for (final r in asList(asMap(data)['rooms']))
              Card(
                child: ExpansionTile(
                  leading: Icon(r['kind'] == 'lab' ? Icons.science_outlined : Icons.meeting_room_outlined),
                  title: Text(str(r['name'])),
                  subtitle: Text([
                    l.roomKind(str(r['kind'])),
                    if (r['capacity'] != null) l.capacityValue(toInt(r['capacity']) ?? 0),
                    asList(r['busy']).isEmpty ? l.freeAllDay : l.busySlots(asList(r['busy']).length),
                  ].join(' • ')),
                  children: [
                    for (final b in asList(r['busy']))
                      ListTile(dense: true, leading: Icon(Icons.block, size: 18, color: b['source'] == 'timetable' ? Colors.blueGrey : Colors.orange.shade800), title: Text(_busyText(l, b))),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                      child: Align(
                        alignment: AlignmentDirectional.centerEnd,
                        child: FilledButton.icon(
                          icon: const Icon(Icons.add),
                          label: Text(l.bookThisRoom),
                          onPressed: () async {
                            final ok = await showModalBottomSheet<bool>(
                              context: context,
                              isScrollControlled: true,
                              builder: (_) => BookingSheet(room: r, date: _date),
                            );
                            if (ok == true) await reload();
                          },
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ]),
        ),
      ),
    ]);
  }
}

/// Book a slot of one room; checked locally against its busy list, then by the server.
class BookingSheet extends StatefulWidget {
  const BookingSheet({super.key, required this.room, required this.date});
  final Map<String, dynamic> room;
  final DateTime date;
  @override
  State<BookingSheet> createState() => _BookingSheetState();
}

class _BookingSheetState extends State<BookingSheet> {
  late final BookingDraft _d = BookingDraft(roomId: str(widget.room['id']), date: widget.date);
  final _purpose = TextEditingController();
  bool _tried = false;
  bool _sending = false;

  @override
  void dispose() {
    _purpose.dispose();
    super.dispose();
  }

  Future<void> _time(bool start) async {
    final cur = parseHhmm(start ? _d.startsAt : _d.endsAt) ?? (start ? 8 * 60 : 9 * 60);
    final p = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: cur ~/ 60, minute: cur % 60),
      builder: (c, child) => MediaQuery(data: MediaQuery.of(c).copyWith(alwaysUse24HourFormat: true), child: child!),
    );
    if (p == null) return;
    setState(() {
      final v = hhmm(p.hour * 60 + p.minute);
      if (start) {
        _d.startsAt = v;
        final s = parseHhmm(v)!;
        if (parseHhmm(_d.endsAt) == null || parseHhmm(_d.endsAt)! <= s) _d.endsAt = hhmm((s + 45).clamp(0, 23 * 60 + 59));
      } else {
        _d.endsAt = v;
      }
    });
  }

  Future<void> _submit() async {
    _d.purpose = _purpose.text;
    setState(() => _tried = true);
    if (_d.validate(today: DateTime.now(), busy: asList(widget.room['busy'])).isNotEmpty) return;
    setState(() => _sending = true);
    final l = context.l;
    try {
      final r = asMap(await context.services.api.post('/bookings', data: _d.toPayload()));
      if (!mounted) return;
      showOk(context, r['status'] == 'pending' ? l.bookingPending : l.bookingConfirmed);
      Navigator.pop(context, true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final busy = asList(widget.room['busy']);
    final issues = _tried ? _d.validate(today: DateTime.now(), busy: busy) : const <BookingIssue>[];
    final timeIssue = issues.where((i) => i == BookingIssue.badTime || i == BookingIssue.endBeforeStart || i == BookingIssue.conflict || i == BookingIssue.inPast).firstOrNull;
    final s = parseHhmm(_d.startsAt), e = parseHhmm(_d.endsAt);
    final clashes = s != null && e != null && e > s ? overlapping(busy, s, e) : const <Map<String, dynamic>>[];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(16), children: [
          Text('${str(widget.room['name'])} — ${formatDate(widget.date, l.localeName)}', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: OutlinedButton.icon(key: const Key('booking-start'), onPressed: () => _time(true), icon: const Icon(Icons.schedule), label: Text(_d.startsAt ?? l.startTime))),
            const SizedBox(width: 8),
            Expanded(child: OutlinedButton.icon(key: const Key('booking-end'), onPressed: () => _time(false), icon: const Icon(Icons.schedule), label: Text(_d.endsAt ?? l.endTime))),
          ]),
          if (timeIssue != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(bookingIssueText(l, timeIssue), style: TextStyle(color: Theme.of(context).colorScheme.error))),
          for (final c in clashes) Text(_busyText(l, c), style: TextStyle(color: Colors.orange.shade800, fontSize: 12)),
          const SizedBox(height: 12),
          TextField(
            controller: _purpose,
            maxLength: 500,
            decoration: InputDecoration(
              labelText: l.bookingPurpose,
              border: const OutlineInputBorder(),
              errorText: issues.contains(BookingIssue.noPurpose) ? l.fieldRequired : null,
            ),
          ),
          FilledButton.icon(
            key: const Key('booking-submit'),
            onPressed: _sending ? null : _submit,
            icon: _sending ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.check),
            label: Text(l.bookRoom),
          ),
        ]),
      ),
    );
  }
}

class _MyBookings extends StatelessWidget {
  const _MyBookings();
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return RemoteView(
      cacheKey: 'bookings.mine',
      load: () => context.services.api.get('/bookings', query: {'mine': 'true', 'from': apiDate(DateTime.now())}),
      emptyText: l.noBookings,
      emptyIcon: Icons.event_seat_outlined,
      builder: (context, data, reload) => ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
        for (final b in asList(data))
          Card(
            child: ListTile(
              leading: const Icon(Icons.meeting_room_outlined),
              title: Text(str(b['room_name'])),
              subtitle: Text([
                '${displayApiDate(b['booking_date'], l.localeName)} ${formatTimeOfDay(b['starts_at'])}–${formatTimeOfDay(b['ends_at'])}',
                str(b['purpose']),
                if (b['decision_note'] != null) '${l.note}: ${b['decision_note']}',
              ].where((e) => e.isNotEmpty).join('\n')),
              isThreeLine: true,
              trailing: StatusChip(label: l.bookingStatus(str(b['status'])), color: bookingStatusColor(str(b['status']))),
              onLongPress: b['status'] == 'pending' || b['status'] == 'approved'
                  ? () async {
                      if (!await confirm(context, l.cancelBookingQ, destructive: true)) return;
                      if (!context.mounted) return;
                      try {
                        await context.services.api.post('/bookings/${b['id']}/cancel', data: {});
                        await reload();
                      } catch (e) {
                        if (context.mounted) showError(context, e);
                      }
                    }
                  : null,
            ),
          ),
        if (asList(data).any((b) => b['status'] == 'pending' || b['status'] == 'approved'))
          Padding(padding: const EdgeInsets.all(8), child: Text(l.longPressToCancel, style: Theme.of(context).textTheme.bodySmall, textAlign: TextAlign.center)),
      ]),
    );
  }
}
