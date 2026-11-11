import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

/// Periods of one day (`GET /timetables/my?date=&student_id=`), used on home screens too.
class DayPeriods extends StatelessWidget {
  const DayPeriods({super.key, required this.date, this.studentId, this.shrinkWrap = false, this.onTapPeriod});
  final DateTime date;
  final String? studentId;
  final bool shrinkWrap;
  final void Function(Map<String, dynamic> period)? onTapPeriod;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final key = 'timetable.${studentId ?? 'me'}.${apiDate(date)}';
    Future<dynamic> load() async {
      final r = asMap(await context.services.api.get('/timetables/my', query: {'date': apiDate(date), 'student_id': studentId}));
      return asList(r['periods']);
    }

    Widget list(List<Map<String, dynamic>> periods) {
      final sorted = [...periods]..sort((a, b) => str(a['starts_at']).compareTo(str(b['starts_at'])));
      final now = DateTime.now();
      final isToday = dateOnly(now) == dateOnly(date);
      final hhmm = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
      return Column(children: [
        for (final p in sorted)
          Builder(builder: (context) {
            final current = isToday && formatTimeOfDay(p['starts_at']).compareTo(hhmm) <= 0 && formatTimeOfDay(p['ends_at']).compareTo(hhmm) > 0;
            final t = Theme.of(context);
            return Card(
              margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              color: current ? t.colorScheme.primaryContainer : null,
              child: ListTile(
                onTap: onTapPeriod == null ? null : () => onTapPeriod!(p),
                leading: SizedBox(
                  width: 56,
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(formatTimeOfDay(p['starts_at']), style: const TextStyle(fontWeight: FontWeight.bold)),
                    Text(formatTimeOfDay(p['ends_at']), style: t.textTheme.bodySmall),
                  ]),
                ),
                title: Text(str(p['subject_name'])),
                subtitle: Text([
                  if (p['period_no'] != null) l.periodNo(toInt(p['period_no'])!),
                  if (studentId != null || !(context.read<Session>().me?.isTeacher ?? false)) str(p['teacher_name']) else str(p['section_name']),
                  if (p['room_name'] != null) '${l.roomLabel}: ${p['room_name']}',
                ].where((e) => e.isNotEmpty).join(' • ')),
                trailing: p['specific_date'] != null ? const Icon(Icons.edit_calendar, color: Colors.orange) : null,
              ),
            );
          }),
      ]);
    }

    if (shrinkWrap) {
      // embedded on a home screen: no own scroll / refresh
      return _InlineLoader(key: ValueKey(key), cacheKey: key, load: load, builder: (d) => d.isEmpty ? Padding(padding: const EdgeInsets.all(16), child: Text(l.noPeriods)) : list(d));
    }
    return RemoteView(
      key: ValueKey(key),
      cacheKey: key,
      load: load,
      emptyText: l.noPeriods,
      emptyIcon: Icons.event_available,
      builder: (context, data, reload) => ListView(padding: const EdgeInsets.only(top: 8, bottom: 32), children: [list(asList(data))]),
    );
  }
}

/// Small loader without scrolling, for dashboard sections.
class _InlineLoader extends StatefulWidget {
  const _InlineLoader({super.key, required this.cacheKey, required this.load, required this.builder});
  final String cacheKey;
  final Future<dynamic> Function() load;
  final Widget Function(List<Map<String, dynamic>> data) builder;
  @override
  State<_InlineLoader> createState() => _InlineLoaderState();
}

class _InlineLoaderState extends State<_InlineLoader> {
  List<Map<String, dynamic>>? _data;
  Object? _error;

  @override
  void initState() {
    super.initState();
    final c = context.services.store.readCache(widget.cacheKey);
    if (c != null) _data = asList(c.data);
    _load();
  }

  Future<void> _load() async {
    final store = context.services.store;
    try {
      final d = await widget.load();
      await store.writeCache(widget.cacheKey, d);
      if (mounted) setState(() => _data = asList(d));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_data != null) return widget.builder(_data!);
    if (_error != null) {
      return ErrorView(
          error: _error!,
          onRetry: () => setState(() {
                _error = null;
                _load();
              }));
    }
    return const LoadingView();
  }
}

/// Timetable with a day strip (this week) and a date picker.
class TimetableScreen extends StatefulWidget {
  const TimetableScreen({super.key, this.embedded = false});
  final bool embedded;
  @override
  State<TimetableScreen> createState() => _TimetableScreenState();
}

class _TimetableScreenState extends State<TimetableScreen> {
  DateTime _date = dateOnly(DateTime.now());

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final today = dateOnly(DateTime.now());
    final days = [for (var i = -1; i < 6; i++) today.add(Duration(days: i))];
    Widget strip() => SizedBox(
          height: 64,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8), children: [
            for (final d in days)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: ChoiceChip(label: Text(d == today ? l.today : formatShortDate(d, l.localeName)), selected: d == _date, onSelected: (_) => setState(() => _date = d)),
              ),
            IconButton(
              icon: const Icon(Icons.calendar_month),
              onPressed: () async {
                final p = await showDatePicker(context: context, firstDate: today.subtract(const Duration(days: 365)), lastDate: today.add(const Duration(days: 365)), initialDate: _date);
                if (p != null) setState(() => _date = p);
              },
            ),
          ]),
        );
    final body = me.isParent
        ? StudentScope(builder: (c, sid) => Column(children: [strip(), Expanded(child: DayPeriods(date: _date, studentId: sid))]))
        : Column(children: [strip(), Expanded(child: DayPeriods(date: _date))]);
    return Scaffold(
      appBar: widget.embedded ? null : AppBar(title: Text('${l.timetable} — ${formatDate(_date, l.localeName)}')),
      body: body,
    );
  }
}
