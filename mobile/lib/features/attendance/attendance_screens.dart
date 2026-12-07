import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import '../substitutions/substitution_model.dart';

const _summaryOrder = ['present', 'late', 'absent', 'unexcused', 'excused', 'excused_approved'];

/// A student's attendance history with totals (`GET /attendance/student/:id`).
class AttendanceHistoryScreen extends StatelessWidget {
  const AttendanceHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.attendance)),
      body: StudentScope(
        builder: (context, sid) => RemoteView(
          cacheKey: 'attendance.$sid',
          load: () => context.services.api.get('/attendance/student/$sid'),
          isEmpty: (_) => false,
          builder: (context, data, reload) {
            final d = asMap(data);
            final summary = asMap(d['summary']);
            final records = asList(d['records']);
            return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final k in _summaryOrder)
                  Container(
                    width: 104,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: attendanceColor(k).withValues(alpha: 0.1), borderRadius: BorderRadius.circular(12)),
                    child: Column(children: [
                      Text('${toInt(summary[k]) ?? 0}', style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: attendanceColor(k))),
                      Text(l.attStatus(k), textAlign: TextAlign.center, style: const TextStyle(fontSize: 12)),
                    ]),
                  ),
              ]),
              const SizedBox(height: 12),
              if (records.isEmpty) MessageView(icon: Icons.fact_check_outlined, text: l.noAttendance),
              for (final r in records)
                Card(
                  margin: const EdgeInsets.symmetric(vertical: 3),
                  child: ListTile(
                    leading: Icon(Icons.circle, size: 14, color: attendanceColor(str(r['status']))),
                    title: Text(displayApiDate(r['date'], l.localeName)),
                    subtitle: Text([
                      if (r['subject_name'] != null) '${r['subject_name']}${r['period_no'] != null ? ' (${l.periodNo(toInt(r['period_no'])!)})' : ''}',
                      str(r['note']),
                    ].where((e) => e.isNotEmpty).join(' • ')),
                    trailing: StatusChip(label: l.attStatus(str(r['status'])), color: attendanceColor(str(r['status']))),
                  ),
                ),
            ]);
          },
        ),
      ),
    );
  }
}

/// Teacher: take attendance for a class on a date (optionally one period).
/// Everyone starts as present; tap to mark exceptions. Approved absences are locked.
class TakeAttendanceScreen extends StatefulWidget {
  const TakeAttendanceScreen({super.key, this.sectionId, this.periodId, this.date});
  final String? sectionId;
  final String? periodId;

  /// Day to record (defaults to today; future dates are not allowed).
  final DateTime? date;
  @override
  State<TakeAttendanceScreen> createState() => _TakeAttendanceScreenState();
}

class _TakeAttendanceScreenState extends State<TakeAttendanceScreen> {
  List<Map<String, dynamic>>? _sections;
  String? _sectionId;
  late DateTime _date = _initialDate();
  List<Map<String, dynamic>> _dayPeriods = [];
  List<Map<String, dynamic>> _periods = [];
  String? _periodId;
  List<Map<String, dynamic>>? _sheet;
  final Map<String, String> _status = {};
  Object? _error;
  bool _loading = false;
  bool _saving = false;

  DateTime _initialDate() {
    final today = dateOnly(DateTime.now());
    final d = widget.date == null ? today : dateOnly(widget.date!);
    return d.isAfter(today) ? today : d;
  }

  /// Own sections plus classes covered as a substitute on the chosen date.
  List<Map<String, dynamic>> get _allSections =>
      [...?_sections, ...coverSections(_dayPeriods, (_sections ?? const []).map((s) => str(s['id'])))];

  @override
  void initState() {
    super.initState();
    _sectionId = widget.sectionId;
    _periodId = widget.periodId;
    _loadSections();
  }

  Future<void> _loadSections() async {
    try {
      final list = asList(await context.services.api.get('/structure/sections'));
      await _loadPeriods();
      if (!mounted) return;
      setState(() {
        _sections = list;
        _ensureSection();
      });
      await _loadSheet();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _loadPeriods() async {
    try {
      final r = asMap(await context.services.api.get('/timetables/my', query: {'date': apiDate(_date)}));
      if (!mounted) return;
      setState(() {
        // the teacher's own covered lessons are taught by someone else that day
        _dayPeriods = asList(r['periods']).where((p) => p['teacher_absent'] != true).toList();
        if (_sections != null) _ensureSection();
        _periods = _dayPeriods.where((p) => p['section_id'] == _sectionId).toList();
        if (_periodId != null && !_periods.any((p) => p['id'] == _periodId)) _periodId = null;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _dayPeriods = [];
          _periods = [];
        });
      }
    }
  }

  /// Keeps the chosen class valid (a covered class disappears on another date).
  void _ensureSection() {
    final all = _allSections;
    if (_sectionId == null || !all.any((s) => str(s['id']) == _sectionId)) {
      _sectionId = all.isNotEmpty ? str(all.first['id']) : null;
      _periodId = null;
      _sheet = null;
    }
  }

  Future<void> _loadSheet() async {
    if (_sectionId == null) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = asList(await context.services.api.get('/attendance/section/$_sectionId', query: {'date': apiDate(_date), 'timetable_period_id': _periodId}));
      if (!mounted) return;
      setState(() {
        _sheet = rows;
        _status
          ..clear()
          ..addAll({for (final r in rows) str(r['student_user_id']): r['status'] == null ? 'present' : str(r['status'])});
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _locked(Map<String, dynamic> r) => r['status'] == 'excused_approved' || r['absence_request_status'] == 'approved';

  Future<void> _save() async {
    final l = context.l;
    final records = [
      for (final r in _sheet!)
        if (!_locked(r)) {'student_user_id': r['student_user_id'], 'status': _status[str(r['student_user_id'])] ?? 'present'},
    ];
    if (records.isEmpty) return;
    setState(() => _saving = true);
    try {
      await context.services.api.post('/attendance', data: {
        'section_id': _sectionId,
        'date': apiDate(_date),
        if (_periodId != null) 'timetable_period_id': _periodId,
        'records': records,
      });
      if (mounted) showOk(context, l.attendanceSaved);
      await _loadSheet();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _pickStatus(Map<String, dynamic> r) async {
    final l = context.l;
    final id = str(r['student_user_id']);
    final v = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(title: Text(str(r['full_name']), style: const TextStyle(fontWeight: FontWeight.bold))),
          for (final s in ['present', 'absent', 'late', 'excused', 'unexcused'])
            ListTile(
              leading: Icon(Icons.circle, color: attendanceColor(s)),
              title: Text(l.attStatus(s)),
              trailing: _status[id] == s ? const Icon(Icons.check) : null,
              onTap: () => Navigator.pop(c, s),
            ),
        ]),
      ),
    );
    if (v != null) setState(() => _status[id] = v);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    context.watch<Session>();
    final today = dateOnly(DateTime.now());
    return Scaffold(
      appBar: AppBar(title: Text(l.takeAttendance)),
      body: _sections == null
          ? (_error != null ? ErrorView(error: _error!, onRetry: _loadSections) : const LoadingView())
          : _allSections.isEmpty
              ? MessageView(icon: Icons.class_outlined, text: l.noAssignedClasses)
              : Column(children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
                    child: Row(children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          key: ValueKey('section-${apiDate(_date)}-${_allSections.length}'),
                          initialValue: _sectionId,
                          isExpanded: true,
                          decoration: InputDecoration(labelText: l.selectClass, border: const OutlineInputBorder(), isDense: true),
                          items: [
                            for (final s in _allSections)
                              DropdownMenuItem(
                                value: str(s['id']),
                                child: Text(s['is_cover'] == true ? '${str(s['display_name'])} (${l.coverLesson})' : str(s['display_name']), overflow: TextOverflow.ellipsis),
                              ),
                          ],
                          onChanged: (v) async {
                            setState(() {
                              _sectionId = v;
                              _periodId = null;
                            });
                            await _loadPeriods();
                            await _loadSheet();
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        icon: const Icon(Icons.calendar_today, size: 18),
                        label: Text(_date == today ? l.today : formatShortDate(_date, l.localeName)),
                        onPressed: () async {
                          final p = await showDatePicker(context: context, firstDate: today.subtract(const Duration(days: 60)), lastDate: today, initialDate: _date);
                          if (p == null) return;
                          setState(() => _date = p);
                          await _loadPeriods();
                          await _loadSheet();
                        },
                      ),
                    ]),
                  ),
                  if (_periods.isNotEmpty)
                    SizedBox(
                      height: 52,
                      child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), children: [
                        Padding(
                          padding: const EdgeInsetsDirectional.only(end: 8),
                          child: ChoiceChip(label: Text(l.wholeDay), selected: _periodId == null, onSelected: (_) {
                            setState(() => _periodId = null);
                            _loadSheet();
                          }),
                        ),
                        for (final p in _periods)
                          Padding(
                            padding: const EdgeInsetsDirectional.only(end: 8),
                            child: ChoiceChip(
                              avatar: p['is_substitution'] == true ? const Icon(Icons.assignment_ind_outlined, size: 18) : null,
                              label: Text('${formatTimeOfDay(p['starts_at'])} ${str(p['subject_name'])}'),
                              selected: _periodId == p['id'],
                              onSelected: (_) {
                                setState(() => _periodId = str(p['id']));
                                _loadSheet();
                              },
                            ),
                          ),
                      ]),
                    ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                    child: Row(children: [
                      Expanded(child: Text(l.attendanceHint, style: Theme.of(context).textTheme.bodySmall)),
                      TextButton.icon(
                        onPressed: _sheet == null
                            ? null
                            : () => setState(() {
                                  for (final r in _sheet!) {
                                    if (!_locked(r)) _status[str(r['student_user_id'])] = 'present';
                                  }
                                }),
                        icon: const Icon(Icons.done_all),
                        label: Text(l.allPresent),
                      ),
                    ]),
                  ),
                  if (_loading) const LinearProgressIndicator(minHeight: 2),
                  Expanded(
                    child: _error != null && _sheet == null
                        ? ErrorView(error: _error!, onRetry: _loadSheet)
                        : _sheet == null
                            ? const LoadingView()
                            : RefreshIndicator(
                                onRefresh: _loadSheet,
                                child: ListView(padding: const EdgeInsets.only(bottom: 96), children: [
                                  for (final r in _sheet!)
                                    Builder(builder: (context) {
                                      final locked = _locked(r);
                                      final st = locked ? 'excused_approved' : (_status[str(r['student_user_id'])] ?? 'present');
                                      return ListTile(
                                        leading: CircleAvatar(
                                          backgroundColor: attendanceColor(st).withValues(alpha: 0.15),
                                          child: Icon(locked ? Icons.lock : Icons.person, color: attendanceColor(st)),
                                        ),
                                        title: Text(str(r['full_name'])),
                                        subtitle: locked
                                            ? Text(l.lockedApproved)
                                            : (r['absence_request_status'] == 'pending' || r['absence_request_status'] == 'needs_admin_review')
                                                ? Text('${l.pendingRequestBadge} • ${l.reasonName(str(r['absence_reason']))}', style: const TextStyle(color: Colors.orange))
                                                : null,
                                        trailing: StatusChip(label: l.attStatus(st), color: attendanceColor(st)),
                                        onTap: locked ? null : () => _pickStatus(r),
                                      );
                                    }),
                                ]),
                              ),
                  ),
                ]),
      floatingActionButton: _sheet == null || _sheet!.isEmpty
          ? null
          : FloatingActionButton.extended(
              onPressed: _saving ? null : _save,
              icon: _saving ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.save),
              label: Text(l.saveAttendance),
            ),
    );
  }
}
