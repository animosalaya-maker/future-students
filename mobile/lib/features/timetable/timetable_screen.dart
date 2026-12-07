import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import '../substitutions/substitution_model.dart';
import '../substitutions/substitution_screens.dart';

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
    final version = context.select<Session, int>((s) => s.timetableVersion);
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
            final info = describePeriod(p);
            final badge = periodInfoLabel(l, info);
            final color = periodKindColor(info.kind);
            final teacherView = studentId == null && (context.read<Session>().me?.isTeacher ?? false);
            final muted = info.muted;
            final highlighted = info.kind != PeriodKind.normal && !muted;
            return Card(
              margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              color: muted
                  ? t.colorScheme.surfaceContainerHighest.withValues(alpha: 0.5)
                  : current
                      ? t.colorScheme.primaryContainer
                      : highlighted
                          ? color.withValues(alpha: 0.08)
                          : null,
              shape: highlighted ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: color.withValues(alpha: 0.6))) : null,
              child: Opacity(
                opacity: muted ? 0.6 : 1,
                child: ListTile(
                  onTap: onTapPeriod == null || muted ? null : () => onTapPeriod!(p),
                  leading: SizedBox(
                    width: 56,
                    child: FittedBox(fit: BoxFit.scaleDown, child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(formatTimeOfDay(p['starts_at']), style: const TextStyle(fontWeight: FontWeight.bold)),
                      Text(formatTimeOfDay(p['ends_at']), style: t.textTheme.bodySmall),
                    ])),
                  ),
                  title: Text(str(p['subject_name']), style: muted ? const TextStyle(decoration: TextDecoration.lineThrough) : null),
                  subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text([
                      if (p['period_no'] != null) l.periodNo(toInt(p['period_no'])!),
                      if (!teacherView) str(p['teacher_name']) else str(p['section_name']),
                      if (p['room_name'] != null) '${l.roomLabel}: ${p['room_name']}',
                    ].where((e) => e.isNotEmpty).join(' • ')),
                    if (badge != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Row(children: [
                          Icon(periodKindIcon(info.kind), size: 16, color: color),
                          const SizedBox(width: 4),
                          Flexible(
                            child: Text(badge, key: ValueKey('period-badge-${info.kind.name}'), style: TextStyle(color: color, fontWeight: FontWeight.w600)),
                          ),
                        ]),
                      ),
                    if (info.note != null) Text(info.note!, style: t.textTheme.bodySmall),
                  ]),
                  trailing: p['specific_date'] != null ? const Icon(Icons.edit_calendar, color: Colors.orange) : null,
                ),
              ),
            );
          }),
      ]);
    }

    if (shrinkWrap) {
      // embedded on a home screen: no own scroll / refresh
      return _InlineLoader(key: ValueKey('$key#$version'), cacheKey: key, load: load, builder: (d) => d.isEmpty ? Padding(padding: const EdgeInsets.all(16), child: Text(l.noPeriods)) : list(d));
    }
    return RemoteView(
      key: ValueKey('$key#$version'),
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

/// First day of the week that contains [d] (`firstDayIndex`: 0 = Sunday, as in MaterialLocalizations).
DateTime weekStartOf(DateTime d, int firstDayIndex) {
  final day = dateOnly(d);
  final dow = day.weekday % 7; // Sunday = 0
  return day.subtract(Duration(days: (dow - firstDayIndex + 7) % 7));
}

/// Timetable with a week strip (previous / next week), a date picker and an optional start date.
/// The API resolves week-specific changes and substitutions per date.
class TimetableScreen extends StatefulWidget {
  const TimetableScreen({super.key, this.embedded = false, this.initialDate});
  final bool embedded;
  final DateTime? initialDate;
  @override
  State<TimetableScreen> createState() => _TimetableScreenState();
}

class _TimetableScreenState extends State<TimetableScreen> {
  late DateTime _date = dateOnly(widget.initialDate ?? DateTime.now());

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final today = dateOnly(DateTime.now());
    final start = weekStartOf(_date, MaterialLocalizations.of(context).firstDayOfWeekIndex);
    final days = [for (var i = 0; i < 7; i++) start.add(Duration(days: i))];
    final thisWeek = start == weekStartOf(today, MaterialLocalizations.of(context).firstDayOfWeekIndex);
    void go(DateTime d) => setState(() => _date = dateOnly(d));
    Widget strip() => Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Row(children: [
              IconButton(tooltip: l.previousWeek, icon: const Icon(Icons.chevron_left), onPressed: () => go(_date.subtract(const Duration(days: 7)))),
              Expanded(
                child: Text(
                  thisWeek ? l.thisWeek : '${formatShortDate(days.first, l.localeName)} – ${formatShortDate(days.last, l.localeName)}',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleSmall,
                ),
              ),
              if (!thisWeek || _date != today) TextButton(onPressed: () => go(today), child: Text(l.today)),
              IconButton(
                tooltip: l.pickDate,
                icon: const Icon(Icons.calendar_month),
                onPressed: () async {
                  final p = await showDatePicker(context: context, firstDate: today.subtract(const Duration(days: 365)), lastDate: today.add(const Duration(days: 365)), initialDate: _date);
                  if (p != null) go(p);
                },
              ),
              IconButton(tooltip: l.nextWeek, icon: const Icon(Icons.chevron_right), onPressed: () => go(_date.add(const Duration(days: 7)))),
            ]),
          ),
          SizedBox(
            height: 52,
            child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), children: [
              for (final d in days)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: ChoiceChip(
                    label: Text(d == today ? l.today : '${DateFormat.E(l.localeName).format(d)} ${d.day}'),
                    selected: d == _date,
                    onSelected: (_) => go(d),
                  ),
                ),
            ]),
          ),
        ]);
    final body = me.isParent
        ? StudentScope(builder: (c, sid) => Column(children: [strip(), Expanded(child: DayPeriods(date: _date, studentId: sid))]))
        : Column(children: [
            strip(),
            Expanded(
              child: DayPeriods(
                date: _date,
                onTapPeriod: me.isTeacher && me.can('attendance.record') && !_date.isAfter(today)
                    ? (p) => context.push('/attendance/take?section_id=${p['section_id']}&period_id=${p['id']}&date=${apiDate(_date)}')
                    : null,
              ),
            ),
          ]);
    return Scaffold(
      appBar: widget.embedded ? null : AppBar(title: Text('${l.timetable} — ${formatDate(_date, l.localeName)}')),
      body: body,
    );
  }
}
