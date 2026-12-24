import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import 'owner_widgets.dart';
import 'platform_api.dart';

/// Every registered teacher / professor across all institutions (`GET /platform/teachers`),
/// with search, filters (institution type, status) and paging.
class PlatformTeachersView extends StatefulWidget {
  const PlatformTeachersView({super.key, this.institutionId});

  /// Restricts the list to one institution (opened from an institution).
  final String? institutionId;

  static const pageSize = 50;
  static const debounce = Duration(milliseconds: 400);

  @override
  State<PlatformTeachersView> createState() => _PlatformTeachersViewState();
}

class _PlatformTeachersViewState extends State<PlatformTeachersView> {
  final _search = TextEditingController();
  Timer? _debounce;
  String? _type;
  String? _status;
  final List<Map<String, dynamic>> _rows = [];
  Map<String, dynamic> _summary = const {};
  int _total = 0;
  bool _loading = false;
  Object? _error;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  TeacherQuery _query(int offset) => TeacherQuery(
    q: _search.text,
    institutionId: widget.institutionId,
    institutionType: _type,
    status: _status,
    offset: offset,
    limit: PlatformTeachersView.pageSize,
  );

  Future<void> _reload() => _fetch(reset: true);

  Future<void> _fetch({required bool reset}) async {
    final gen = ++_generation;
    final api = platformApi(context);
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final page = await api.teachers(_query(reset ? 0 : _rows.length));
      if (!mounted || gen != _generation) return;
      setState(() {
        if (reset) _rows.clear();
        _rows.addAll(page.rows);
        _total = page.total;
        _summary = page.summary;
        _loading = false;
      });
    } catch (e) {
      if (!mounted || gen != _generation) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  void _setType(String? type) {
    if (type == _type) return;
    setState(() => _type = type);
    _reload();
  }

  void _onSearch(String _) {
    _debounce?.cancel();
    _debounce = Timer(PlatformTeachersView.debounce, _reload);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final lang = l.localeName;
    Widget filterChip(String key, String label, bool selected, VoidCallback onTap) => Padding(
      padding: const EdgeInsetsDirectional.only(end: 6),
      child: ChoiceChip(key: Key(key), label: Text(label), selected: selected, onSelected: (_) => onTap()),
    );
    final header = <Widget>[
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
        child: TextField(
          key: const Key('teachers-search'),
          controller: _search,
          onChanged: _onSearch,
          textInputAction: TextInputAction.search,
          onSubmitted: (_) => _reload(),
          decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: l.ownSearchTeachers, border: const OutlineInputBorder(), isDense: true),
        ),
      ),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Row(
          children: [
            filterChip('type-all', l.ownAll, _type == null, () => _setType(null)),
            filterChip('type-school', l.ownSchoolsFilter, _type == 'school', () => _setType('school')),
            filterChip('type-university', l.ownUniversitiesFilter, _type == 'university', () => _setType('university')),
            const SizedBox(width: 12),
            PopupMenuButton<String>(
              key: const Key('status-filter'),
              initialValue: _status ?? '',
              onSelected: (v) {
                setState(() => _status = v.isEmpty ? null : v);
                _reload();
              },
              itemBuilder: (_) => [
                PopupMenuItem(value: '', child: Text(l.ownAll)),
                for (final s in const ['active', 'pending', 'suspended']) PopupMenuItem(value: s, child: Text(l.ownUserStatus(s))),
              ],
              child: Chip(avatar: const Icon(Icons.filter_list, size: 18), label: Text(_status == null ? l.status : l.ownUserStatus(_status!))),
            ),
          ],
        ),
      ),
      if (_summary.isNotEmpty)
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            children: [
              for (final k in const ['total', 'professors', 'active', 'pending', 'active_7d'])
                if (_summary[k] != null)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 6),
                    child: Chip(visualDensity: VisualDensity.compact, label: Text('${l.ownTeacherSummary(k)}: ${fmtCount(toInt(_summary[k]) ?? 0, lang)}')),
                  ),
            ],
          ),
        ),
    ];
    return Column(
      children: [
        ...header,
        if (_loading) const LinearProgressIndicator(minHeight: 2),
        Expanded(
          child: RefreshIndicator(onRefresh: _reload, child: _list(l)),
        ),
      ],
    );
  }

  Widget _list(AppLocalizations l) {
    if (_rows.isEmpty) {
      Widget child;
      if (_error != null) {
        child = ErrorView(error: _error!, onRetry: _reload);
      } else if (_loading) {
        child = const LoadingView();
      } else {
        child = MessageView(icon: Icons.person_search_outlined, text: l.ownNoTeachers);
      }
      return LayoutBuilder(
        builder: (c, box) => ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [SizedBox(height: box.maxHeight, child: child)],
        ),
      );
    }
    final more = _rows.length < _total;
    return ListView.builder(
      key: const Key('teachers-list'),
      physics: const AlwaysScrollableScrollPhysics(),
      itemCount: _rows.length + 1,
      itemBuilder: (c, i) {
        if (i == _rows.length) {
          return Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                Text(l.ownShowing(_rows.length, _total), style: Theme.of(context).textTheme.bodySmall),
                if (more) TextButton(key: const Key('teachers-more'), onPressed: _loading ? null : () => _fetch(reset: false), child: Text(l.loadMore)),
              ],
            ),
          );
        }
        final x = _rows[i];
        final status = str(x['status']);
        final subjects = strList(x['subjects']);
        return ListTile(
          key: Key('teacher-${x['id']}'),
          leading: CircleAvatar(child: Text(str(x['full_name']).isEmpty ? '?' : str(x['full_name']).characters.first)),
          title: Text(str(x['full_name'])),
          subtitle: Text(
            [
              [
                str(x['institution_name']),
                if (x['institution_type'] != null) l.institutionType(str(x['institution_type'])),
              ].where((s) => s.isNotEmpty).join(' • '),
              [if (str(x['specialization']).isNotEmpty) str(x['specialization']), if (subjects.isNotEmpty) subjects.take(3).join('، ')].join(' — '),
            ].where((s) => s.isNotEmpty).join('\n'),
          ),
          isThreeLine: subjects.isNotEmpty || str(x['specialization']).isNotEmpty,
          trailing: status == 'active' ? const Icon(Icons.chevron_right) : StatusChip(label: l.ownUserStatus(status), color: userStatusColor(status)),
          onTap: () => context.push('/platform/teachers/${x['id']}'),
        );
      },
    );
  }
}

/// Standalone teachers list (e.g. the teachers of one institution).
class PlatformTeachersScreen extends StatelessWidget {
  const PlatformTeachersScreen({super.key, this.institutionId, this.title});
  final String? institutionId;
  final String? title;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title ?? context.l.ownNavTeachers)),
    body: PlatformTeachersView(institutionId: institutionId),
  );
}

/// Everything about one teacher (`GET /platform/teachers/:id`): profile, workload, teaching,
/// weekly timetable, absences, covers, leaves and recent activity.
class PlatformTeacherDetailScreen extends StatelessWidget {
  const PlatformTeacherDetailScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.ownNavTeachers)),
      body: RemoteView(load: () => platformApi(context).teacher(id), isEmpty: (_) => false, builder: (context, data, reload) => _TeacherDetail(asMap(data))),
    );
  }
}

class _TeacherDetail extends StatelessWidget {
  const _TeacherDetail(this.d);
  final Map<String, dynamic> d;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final lang = l.localeName;
    final work = asMap(d['work']);
    final status = str(d['status']);
    final roles = strList(d['roles']);
    final workDays = d['work_days'] is List ? (d['work_days'] as List).map((x) => toInt(x)).whereType<int>().toList() : null;
    num n(Object? v) => toDouble(v) ?? 0;
    Widget empty() => Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Text(l.ownNothing, style: TextStyle(color: t.colorScheme.outline)),
    );

    final timetable = asList(d['timetable']);
    final unavailable = asList(d['unavailable']);
    final days = <int>{for (final p in timetable) toInt(p['day_of_week']) ?? 0, for (final u in unavailable) toInt(u['day_of_week']) ?? 0}.toList()..sort();

    return ListView(
      padding: const EdgeInsets.only(bottom: 24),
      children: [
        ListTile(
          contentPadding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          leading: CircleAvatar(
            radius: 26,
            child: Text(str(d['full_name']).isEmpty ? '?' : str(d['full_name']).characters.first, style: const TextStyle(fontSize: 22)),
          ),
          title: Text(str(d['full_name']), style: t.textTheme.titleLarge),
          subtitle: Text(
            [
              [
                str(d['institution_name']),
                if (d['institution_type'] != null) l.institutionType(str(d['institution_type'])),
              ].where((s) => s.isNotEmpty).join(' • '),
              if (str(d['specialization']).isNotEmpty) str(d['specialization']),
            ].join('\n'),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final r in roles) StatusChip(label: l.roleName(r), color: t.colorScheme.primary),
              if (status.isNotEmpty) StatusChip(label: l.ownUserStatus(status), color: userStatusColor(status)),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: StatGrid(
            children: [
              for (final (k, v, icon) in [
                ('weekly_periods', d['weekly_periods'], Icons.calendar_view_week),
                ('sections_count', d['sections_count'], Icons.groups_outlined),
                ('homework_total', work['homework_total'], Icons.menu_book_outlined),
                ('exams_total', work['exams_total'], Icons.quiz_outlined),
                ('grades_entered', work['grades_entered'], Icons.grade_outlined),
                ('attendance_records', work['attendance_records'], Icons.fact_check_outlined),
                ('ungraded_submissions', work['ungraded_submissions'], Icons.pending_actions),
                ('covers_90d', d['covers_90d'], Icons.swap_horiz),
                ('absences_90d', d['absences_90d'], Icons.event_busy_outlined),
              ])
                StatTile(
                  label: l.ownWork(k),
                  value: fmtCount(n(v), lang),
                  icon: icon,
                  color: k == 'ungraded_submissions' && n(v) > 0 ? Colors.orange.shade800 : null,
                ),
            ],
          ),
        ),
        SectionTitle(l.ownProfile),
        FactList([
          (l.ownEmail, str(d['email']).isEmpty ? null : LtrText(str(d['email']))),
          (l.ownPhone, str(d['phone']).isEmpty ? null : LtrText(str(d['phone']))),
          (l.employeeNo, str(d['employee_no'])),
          (l.ownSpecialization, str(d['specialization'])),
          (l.ownRegistered, dayText(l, d['created_at'])),
          (l.ownLastLogin, whenText(l, d['last_login_at'])),
          (l.ownLastActive, whenText(l, d['last_active_at'])),
          (l.ownMaxWeek, d['max_periods_per_week'] == null ? null : str(d['max_periods_per_week'])),
          (l.ownWorkDays, workDays == null ? l.ownAllDays : workDays.map((x) => weekdayName(x, lang)).join('، ')),
        ]),
        SectionTitle(l.ownTeaching),
        if (asList(d['teaching']).isEmpty) empty(),
        for (final x in asList(d['teaching']))
          ListTile(
            dense: true,
            leading: const Icon(Icons.class_outlined),
            title: Text('${str(x['subject_name'])} — ${str(x['section_name'])}'),
            subtitle: Text(
              l.ownTeachingLine(
                x['periods_per_week'] == null ? '—' : str(x['periods_per_week']),
                '${toInt(x['homework_given']) ?? 0}/${x['planned_assignments'] ?? '—'}',
                '${toInt(x['exams_given']) ?? 0}/${x['planned_exams'] ?? '—'}',
              ),
            ),
          ),
        SectionTitle(l.ownTimetable),
        if (days.isEmpty) empty(),
        for (final day in days) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 2),
            child: Text(weekdayName(day, lang), style: t.textTheme.titleSmall?.copyWith(color: t.colorScheme.primary)),
          ),
          for (final p in timetable.where((p) => toInt(p['day_of_week']) == day))
            ListTile(
              dense: true,
              leading: CircleAvatar(radius: 14, child: Text(str(p['period_no']), style: const TextStyle(fontSize: 12))),
              title: Text('${str(p['subject_name'])} — ${str(p['section_name'])}'),
              subtitle: Text(
                ['${formatTimeOfDay(p['starts_at'])}–${formatTimeOfDay(p['ends_at'])}', if (str(p['room_name']).isNotEmpty) str(p['room_name'])].join(' • '),
              ),
            ),
          for (final u in unavailable.where((u) => toInt(u['day_of_week']) == day))
            ListTile(
              dense: true,
              leading: Icon(Icons.block, color: t.colorScheme.outline),
              title: Text(u['period_no'] == null ? l.ownBlocked : '${l.ownPeriodN(str(u['period_no']))} — ${l.ownBlocked}'),
              subtitle: str(u['note']).isEmpty ? null : Text(str(u['note'])),
            ),
        ],
        SectionTitle(l.ownAbsences),
        if (asList(d['absences']).isEmpty) empty(),
        for (final a in asList(d['absences']))
          ListTile(
            dense: true,
            leading: const Icon(Icons.event_busy_outlined),
            title: Text('${dayText(l, a['starts_on'])} → ${dayText(l, a['ends_on'])}'),
            subtitle: Text([if (str(a['reason']).isNotEmpty) str(a['reason']), l.ownCovered(toInt(a['covered']) ?? 0, toInt(a['lessons']) ?? 0)].join(' • ')),
            trailing: Text(str(a['status'])),
          ),
        SectionTitle(l.ownCovers),
        if (asList(d['covers']).isEmpty) empty(),
        for (final c in asList(d['covers']))
          ListTile(
            dense: true,
            leading: const Icon(Icons.swap_horiz),
            title: Text('${dayText(l, c['date'])} • ${l.ownPeriodN(str(c['period_no']))}'),
            subtitle: Text('${str(c['subject_name'])} — ${str(c['section_name'])}\n${l.ownInsteadOf(str(c['original_teacher_name']))}'),
            isThreeLine: true,
          ),
        SectionTitle(l.ownLeaves),
        if (asList(d['leaves']).isEmpty) empty(),
        for (final x in asList(d['leaves']))
          ListTile(
            dense: true,
            leading: const Icon(Icons.beach_access_outlined),
            title: Text('${dayText(l, x['starts_on'])} → ${dayText(l, x['ends_on'])}'),
            subtitle: Text(l.leaveKind(str(x['kind']))),
            trailing: Text(l.leaveStatus(str(x['status']))),
          ),
        SectionTitle(l.ownActivity),
        if (asList(d['activity']).isEmpty) empty(),
        for (final a in asList(d['activity']))
          ListTile(
            dense: true,
            title: Text(
              str(a['action']),
              textDirection: TextDirection.ltr,
              style: const TextStyle(fontFamily: 'monospace'),
            ),
            subtitle: Text(whenText(l, a['created_at'])),
          ),
      ],
    );
  }
}
