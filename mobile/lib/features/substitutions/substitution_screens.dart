import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import 'substitution_model.dart';
import 'teacher_absence_draft.dart';

// ------------------------------------------------------------------ display helpers

Color periodKindColor(PeriodKind k) => switch (k) {
      PeriodKind.substitute => Colors.indigo.shade600,
      PeriodKind.freePeriod => Colors.teal.shade700,
      PeriodKind.openCover => Colors.orange.shade800,
      PeriodKind.coveredByOther => Colors.grey.shade600,
      PeriodKind.coverDuty => Colors.deepPurple.shade600,
      PeriodKind.normal => Colors.blueGrey,
    };

/// Short badge text for a period, or null for a normal lesson.
String? periodInfoLabel(AppLocalizations l, PeriodInfo i) => switch (i.kind) {
      PeriodKind.normal => null,
      PeriodKind.substitute => i.substituteName == null ? l.substituteAssigned : l.substituteName(i.substituteName!),
      PeriodKind.freePeriod => l.freePeriod,
      PeriodKind.openCover => l.teacherAbsentNoCover,
      PeriodKind.coveredByOther => i.subStatus == 'free_period'
          ? '${l.coveredBySubstitute} — ${l.freePeriod}'
          : i.subStatus == 'assigned'
              ? (i.substituteName == null ? l.coveredBySubstitute : '${l.coveredBySubstitute}: ${i.substituteName}')
              : l.yourAbsenceNoCover,
      PeriodKind.coverDuty => i.originalTeacherName == null ? l.coverLesson : '${l.coverLesson} — ${l.coveringFor(i.originalTeacherName!)}',
    };

IconData periodKindIcon(PeriodKind k) => switch (k) {
      PeriodKind.substitute => Icons.swap_horiz,
      PeriodKind.freePeriod => Icons.free_breakfast_outlined,
      PeriodKind.openCover => Icons.person_off_outlined,
      PeriodKind.coveredByOther => Icons.event_busy_outlined,
      PeriodKind.coverDuty => Icons.assignment_ind_outlined,
      PeriodKind.normal => Icons.circle_outlined,
    };

Color substitutionStatusColor(String status) => switch (status) {
      'assigned' => Colors.green.shade700,
      'free_period' => Colors.teal.shade700,
      'open' => Colors.red.shade700,
      _ => Colors.grey.shade600,
    };

// ------------------------------------------------------------------ teacher: my cover lessons

/// A teacher's upcoming cover duties (`GET /substitutions/mine`).
class MyCoversScreen extends StatelessWidget {
  const MyCoversScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.myCovers)),
      body: RemoteView(
        cacheKey: 'substitutions.mine',
        load: () => context.services.api.get('/substitutions/mine'),
        emptyText: l.noCovers,
        emptyIcon: Icons.assignment_ind_outlined,
        builder: (context, data, reload) {
          final rows = asList(data);
          String? lastDate;
          return ListView(padding: const EdgeInsets.only(bottom: 32), children: [
            for (final s in rows) ...[
              if (str(s['date']) != lastDate) Builder(builder: (_) {
                lastDate = str(s['date']);
                return SectionTitle(displayApiDate(s['date'], l.localeName));
              }),
              Card(
                margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                child: ListTile(
                  leading: SizedBox(
                    width: 56,
                    child: FittedBox(fit: BoxFit.scaleDown, child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(formatTimeOfDay(s['starts_at']), style: const TextStyle(fontWeight: FontWeight.bold)),
                      Text(formatTimeOfDay(s['ends_at']), style: Theme.of(context).textTheme.bodySmall),
                    ])),
                  ),
                  title: Text('${str(s['subject_name'])} — ${str(s['section_name'])}'),
                  subtitle: Text([
                    if (s['period_no'] != null) l.periodNo(toInt(s['period_no'])!),
                    if (s['original_teacher_name'] != null) l.coveringFor(str(s['original_teacher_name'])),
                    str(s['note']),
                  ].where((e) => e.isNotEmpty).join(' • ')),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.push('/timetable?date=${str(s['date'])}'),
                ),
              ),
            ],
          ]);
        },
      ),
    );
  }
}

// ------------------------------------------------------------------ admin: substitutions of a day

/// Read-only list of a day's substitutions (`GET /substitutions?date=`); open ones highlighted.
class SubstitutionsDayScreen extends StatefulWidget {
  const SubstitutionsDayScreen({super.key, this.initialDate});
  final DateTime? initialDate;
  @override
  State<SubstitutionsDayScreen> createState() => _SubstitutionsDayScreenState();
}

class _SubstitutionsDayScreenState extends State<SubstitutionsDayScreen> {
  late DateTime _date = dateOnly(widget.initialDate ?? DateTime.now());

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final today = dateOnly(DateTime.now());
    final title = _date == today ? l.substitutionsToday : '${l.substitutions} — ${formatShortDate(_date, l.localeName)}';
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: [
        IconButton(
          tooltip: l.pickDate,
          icon: const Icon(Icons.calendar_month),
          onPressed: () async {
            final p = await showDatePicker(context: context, firstDate: today.subtract(const Duration(days: 365)), lastDate: today.add(const Duration(days: 365)), initialDate: _date);
            if (p != null) setState(() => _date = p);
          },
        ),
      ]),
      body: RemoteView(
        key: ValueKey(_date),
        cacheKey: 'substitutions.${apiDate(_date)}',
        load: () => context.services.api.get('/substitutions', query: {'date': apiDate(_date)}),
        emptyText: l.noSubstitutions,
        emptyIcon: Icons.event_available,
        builder: (context, data, reload) {
          final rows = asList(data).where((s) => s['status'] != 'cancelled').toList();
          final open = rows.where((s) => s['status'] == 'open').length;
          return ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 32), children: [
            if (open > 0)
              Card(
                color: Colors.red.shade50,
                child: ListTile(leading: Icon(Icons.warning_amber_rounded, color: Colors.red.shade700), title: Text(l.openCoversCount(open))),
              ),
            for (final s in rows)
              Card(
                shape: s['status'] == 'open'
                    ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: Colors.red.shade400, width: 1.5))
                    : null,
                child: ListTile(
                  leading: SizedBox(
                    width: 48,
                    child: FittedBox(fit: BoxFit.scaleDown, child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(formatTimeOfDay(s['starts_at']), style: const TextStyle(fontWeight: FontWeight.bold)),
                      if (s['period_no'] != null) Text('${s['period_no']}', style: Theme.of(context).textTheme.bodySmall),
                    ])),
                  ),
                  title: Text('${str(s['section_name'])} — ${str(s['subject_name'])}'),
                  subtitle: Text([
                    '${l.absentTeacher}: ${str(s['original_teacher_name'])}',
                    if (s['substitute_name'] != null) l.substituteName(str(s['substitute_name'])),
                    str(s['note']),
                  ].where((e) => e.isNotEmpty).join('\n')),
                  trailing: StatusChip(label: l.substitutionStatus(str(s['status'])), color: substitutionStatusColor(str(s['status']))),
                ),
              ),
            const SizedBox(height: 8),
            Card(child: ListTile(leading: const Icon(Icons.desktop_windows_outlined), title: Text(l.webDashboardHint))),
          ]);
        },
      ),
    );
  }
}

// ------------------------------------------------------------------ admin: register a teacher absence

String teacherAbsenceIssueText(AppLocalizations l, TeacherAbsenceIssue i) => switch (i) {
      TeacherAbsenceIssue.noTeacher => l.errChooseTeacher,
      TeacherAbsenceIssue.noStart => l.fieldRequired,
      TeacherAbsenceIssue.endBeforeStart => l.errEndBeforeStart,
      TeacherAbsenceIssue.rangeTooLong => l.errRangeTooLong,
      TeacherAbsenceIssue.noPeriods => l.errChoosePeriods,
      TeacherAbsenceIssue.reasonTooLong => l.errTextTooLong,
    };

/// Principal / vice: "this teacher won't come" with automatic substitutes.
class TeacherAbsenceFormScreen extends StatefulWidget {
  const TeacherAbsenceFormScreen({super.key});
  @override
  State<TeacherAbsenceFormScreen> createState() => _TeacherAbsenceFormScreenState();
}

class _TeacherAbsenceFormScreenState extends State<TeacherAbsenceFormScreen> {
  final _draft = TeacherAbsenceDraft(startsOn: dateOnly(DateTime.now()));
  final _reason = TextEditingController();
  List<Map<String, dynamic>>? _teachers;
  Object? _error;
  bool _sending = false;
  bool _tried = false;
  Map<String, dynamic>? _result;

  @override
  void initState() {
    super.initState();
    _loadTeachers();
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _loadTeachers() async {
    setState(() => _error = null);
    try {
      final api = context.services.api;
      final lists = await Future.wait([api.get('/users', query: {'role': 'teacher'}), api.get('/users', query: {'role': 'professor'})]);
      final byId = <String, Map<String, dynamic>>{};
      for (final u in [...asList(lists[0]), ...asList(lists[1])]) {
        if (u['status'] != null && u['status'] != 'active') continue;
        byId[str(u['id'])] = u;
      }
      final all = byId.values.toList()..sort((a, b) => str(a['full_name']).compareTo(str(b['full_name'])));
      if (mounted) setState(() => _teachers = all);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _pick(bool start) async {
    final today = dateOnly(DateTime.now());
    final init = (start ? _draft.startsOn : _draft.effectiveEnd) ?? today;
    final p = await showDatePicker(context: context, firstDate: today.subtract(const Duration(days: 30)), lastDate: today.add(const Duration(days: 365)), initialDate: init);
    if (p == null) return;
    setState(() {
      if (start) {
        _draft.startsOn = p;
      } else {
        _draft.endsOn = p;
      }
    });
  }

  Future<void> _submit() async {
    _draft.reason = _reason.text;
    setState(() => _tried = true);
    if (_draft.validate().isNotEmpty) return;
    setState(() => _sending = true);
    try {
      final r = asMap(await context.services.api.post('/teacher-absences', data: _draft.toPayload()));
      if (mounted) setState(() => _result = r);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final issues = _tried ? _draft.validate() : const <TeacherAbsenceIssue>[];
    String? err(TeacherAbsenceIssue i) => issues.contains(i) ? teacherAbsenceIssueText(l, i) : null;
    final t = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.teacherAbsenceNew)),
      body: _teachers == null
          ? (_error != null ? ErrorView(error: _error!, onRetry: _loadTeachers) : const LoadingView())
          : _result != null
              ? _ResultView(result: _result!, date: _draft.startsOn!, onAnother: () => setState(() {
                    _result = null;
                    _tried = false;
                  }))
              : ListView(padding: const EdgeInsets.all(16), children: [
                  DropdownButtonFormField<String>(
                    key: const Key('absence-teacher'),
                    initialValue: _draft.teacherId,
                    isExpanded: true,
                    decoration: InputDecoration(labelText: l.selectTeacher, border: const OutlineInputBorder(), errorText: err(TeacherAbsenceIssue.noTeacher)),
                    items: [for (final u in _teachers!) DropdownMenuItem(value: str(u['id']), child: Text(str(u['full_name']), overflow: TextOverflow.ellipsis))],
                    onChanged: (v) => setState(() => _draft.teacherId = v),
                  ),
                  const SizedBox(height: 16),
                  Row(children: [
                    Expanded(
                      child: _DateField(
                        key: const Key('absence-from'),
                        label: l.fromDate,
                        value: _draft.startsOn,
                        error: err(TeacherAbsenceIssue.noStart),
                        onTap: () => _pick(true),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _DateField(
                        key: const Key('absence-to'),
                        label: l.toDate,
                        value: _draft.effectiveEnd,
                        error: err(TeacherAbsenceIssue.endBeforeStart) ?? err(TeacherAbsenceIssue.rangeTooLong),
                        onTap: () => _pick(false),
                      ),
                    ),
                  ]),
                  const SizedBox(height: 16),
                  SegmentedButton<bool>(
                    segments: [
                      ButtonSegment(value: true, label: Text(l.wholeDay)),
                      ButtonSegment(value: false, label: Text(l.chosenPeriods)),
                    ],
                    selected: {_draft.wholeDay},
                    onSelectionChanged: (s) => setState(() => _draft.wholeDay = s.first),
                  ),
                  if (!_draft.wholeDay) ...[
                    const SizedBox(height: 12),
                    Wrap(spacing: 8, runSpacing: 8, children: [
                      for (var n = 1; n <= 10; n++)
                        FilterChip(
                          label: Text('$n'),
                          selected: _draft.periods.contains(n),
                          onSelected: (v) => setState(() => v ? _draft.periods.add(n) : _draft.periods.remove(n)),
                        ),
                    ]),
                    if (err(TeacherAbsenceIssue.noPeriods) != null)
                      Padding(padding: const EdgeInsets.only(top: 6), child: Text(err(TeacherAbsenceIssue.noPeriods)!, style: TextStyle(color: t.colorScheme.error))),
                  ],
                  const SizedBox(height: 16),
                  TextField(
                    controller: _reason,
                    maxLines: 3,
                    maxLength: 500,
                    decoration: InputDecoration(labelText: '${l.reasonLabel} (${l.optional})', border: const OutlineInputBorder()),
                  ),
                  const SizedBox(height: 4),
                  Text(l.autoAssignHint, style: t.textTheme.bodySmall),
                  const SizedBox(height: 16),
                  FilledButton.icon(
                    key: const Key('absence-submit'),
                    onPressed: _sending ? null : _submit,
                    icon: _sending ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.how_to_reg),
                    label: Text(l.registerAbsence),
                  ),
                ]),
    );
  }
}

class _DateField extends StatelessWidget {
  const _DateField({super.key, required this.label, required this.value, required this.onTap, this.error});
  final String label;
  final DateTime? value;
  final VoidCallback onTap;
  final String? error;
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: InputDecorator(
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder(), errorText: error, errorMaxLines: 3, suffixIcon: const Icon(Icons.calendar_today, size: 18)),
          child: Text(value == null ? '' : formatShortDate(value!, context.l.localeName)),
        ),
      );
}

class _ResultView extends StatelessWidget {
  const _ResultView({required this.result, required this.date, required this.onAnother});
  final Map<String, dynamic> result;
  final DateTime date;
  final VoidCallback onAnother;
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final lessons = toInt(result['lessons']) ?? 0;
    final assigned = toInt(result['assigned']) ?? 0;
    final open = toInt(result['open']) ?? 0;
    return ListView(padding: const EdgeInsets.all(16), children: [
      Icon(open == 0 ? Icons.check_circle : Icons.warning_amber_rounded, size: 64, color: open == 0 ? Colors.green.shade700 : Colors.orange.shade800),
      const SizedBox(height: 12),
      Text(
        lessons == 0 ? l.absenceNoLessons : l.absenceResult(lessons, assigned, open),
        key: const Key('absence-result'),
        textAlign: TextAlign.center,
        style: Theme.of(context).textTheme.titleMedium,
      ),
      if (open > 0) ...[const SizedBox(height: 8), Text(l.openCoversHint, textAlign: TextAlign.center)],
      const SizedBox(height: 24),
      FilledButton.icon(onPressed: () => context.push('/admin/substitutions?date=${apiDate(date)}'), icon: const Icon(Icons.list_alt), label: Text(l.substitutions)),
      const SizedBox(height: 8),
      OutlinedButton(onPressed: onAnother, child: Text(l.registerAnother)),
    ]);
  }
}
