import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/files.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

Color _submissionColor(String s) => switch (s) {
      'graded' => Colors.green.shade700,
      'submitted' => Colors.blue.shade700,
      'late' => Colors.orange.shade800,
      _ => Colors.grey.shade600,
    };

/// Homework list: the selected child / the student's homework, or the teacher's own.
class HomeworkListScreen extends StatelessWidget {
  const HomeworkListScreen({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final teacher = me.isTeacher && !me.isStudent && !me.isParent;
    final body = teacher
        ? _HomeworkList(query: const {'mine': 'true'}, cacheKey: 'homework.mine', teacher: true)
        : StudentScope(
            builder: (context, sid) => _HomeworkList(query: {if (me.isParent) 'student_id': sid}, cacheKey: 'homework.$sid', studentId: me.isParent ? sid : null),
          );
    final fab = teacher && me.can('assignments.create')
        ? FloatingActionButton.extended(onPressed: () => context.push('/homework/new'), icon: const Icon(Icons.add), label: Text(l.newHomework))
        : null;
    return Scaffold(appBar: embedded ? null : AppBar(title: Text(l.homework)), body: body, floatingActionButton: fab);
  }
}

class _HomeworkList extends StatelessWidget {
  const _HomeworkList({required this.query, required this.cacheKey, this.studentId, this.teacher = false});
  final Map<String, dynamic> query;
  final String cacheKey;
  final String? studentId;
  final bool teacher;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return RemoteView(
      cacheKey: cacheKey,
      load: () => context.services.api.get('/assignments', query: query),
      emptyText: l.noHomework,
      emptyIcon: Icons.menu_book_outlined,
      builder: (context, data, reload) {
        final now = DateTime.now();
        return ListView(padding: const EdgeInsets.only(top: 8, bottom: 96), children: [
          for (final a in asList(data))
            Builder(builder: (context) {
              final due = parseTimestamp(a['due_at']);
              final status = str(a['my_submission_status']).isEmpty ? 'none' : str(a['my_submission_status']);
              final overdue = due != null && due.isBefore(now) && status == 'none';
              return Card(
                margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                child: ListTile(
                  leading: CircleAvatar(child: Text(str(a['subject_name']).isEmpty ? '?' : str(a['subject_name']).characters.first)),
                  title: Text(str(a['title'])),
                  subtitle: Text([
                    str(a['subject_name']),
                    if (teacher) str(a['section_name']) else str(a['teacher_name']),
                    if (due != null) l.dueOn(formatDateTime(due, l.localeName)),
                  ].where((e) => e.isNotEmpty).join(' • ')),
                  trailing: teacher
                      ? Text(l.submittedCount(toInt(a['submissions_count']) ?? 0, toInt(a['students_count']) ?? 0), textAlign: TextAlign.end)
                      : Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                          StatusChip(label: overdue ? l.overdue : l.submissionStatus(status), color: overdue ? Colors.red.shade700 : _submissionColor(status)),
                          if (a['my_score'] != null) Text(l.outOf(fmtNum(a['my_score']), fmtNum(a['max_score']))),
                        ]),
                  onTap: () async {
                    await context.push(studentId != null ? '/homework/${a['id']}?student_id=$studentId' : '/homework/${a['id']}');
                    await reload();
                  },
                ),
              );
            }),
        ]);
      },
    );
  }
}

/// Homework detail. Students submit (text + photos + PDF); parents see the submission;
/// teachers see who submitted / who did not and grade.
class HomeworkDetailScreen extends StatefulWidget {
  const HomeworkDetailScreen({super.key, required this.id, this.studentId});
  final String id;
  final String? studentId;
  @override
  State<HomeworkDetailScreen> createState() => _HomeworkDetailScreenState();
}

class _HomeworkDetailScreenState extends State<HomeworkDetailScreen> {
  final _view = GlobalKey<RemoteViewState>();

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.homework)),
      body: RemoteView(
        key: _view,
        cacheKey: 'homework.detail.${widget.id}.${widget.studentId ?? ''}',
        load: () => context.services.api.get('/assignments/${widget.id}', query: {'student_id': widget.studentId}),
        isEmpty: (_) => false,
        builder: (context, data, reload) {
          final a = asMap(data);
          final t = Theme.of(context);
          final due = parseTimestamp(a['due_at']);
          return ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 48), children: [
            Text(str(a['title']), style: t.textTheme.headlineSmall),
            const SizedBox(height: 4),
            Text([str(a['subject_name']), str(a['teacher_name']), str(a['section_name'])].where((e) => e.isNotEmpty).join(' • ')),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              if (due != null) Chip(avatar: const Icon(Icons.schedule, size: 18), label: Text(l.dueOn(formatDateTime(due, l.localeName)))),
              Chip(label: Text('${l.maxScoreLabel}: ${fmtNum(a['max_score'])}')),
            ]),
            if (str(a['description']).isNotEmpty) ...[SectionTitle(l.description), Text(str(a['description']))],
            if (str(a['instructions']).isNotEmpty) ...[SectionTitle(l.instructions), Text(str(a['instructions']))],
            if (asList(a['attachments']).isNotEmpty) ...[SectionTitle(l.attachments), Card(child: AttachmentList(files: asList(a['attachments'])))],
            if (a['students'] is List)
              _TeacherSubmissions(assignment: a, onChanged: reload)
            else if (context.read<Session>().me!.isStudent)
              _StudentSubmission(assignment: a, onSubmitted: reload)
            else if (a['submission'] is Map)
              _SubmissionCard(sub: asMap(a['submission']), maxScore: a['max_score'])
            else ...[
              SectionTitle(l.mySubmission),
              Text(l.submissionStatus('none')),
            ],
          ]);
        },
      ),
    );
  }
}

class _SubmissionCard extends StatelessWidget {
  const _SubmissionCard({required this.sub, required this.maxScore});
  final Map<String, dynamic> sub;
  final Object? maxScore;
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final status = str(sub['status']);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(l.mySubmission, trailing: StatusChip(label: l.submissionStatus(status), color: _submissionColor(status))),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(displayTimestamp(sub['submitted_at'], l.localeName), style: Theme.of(context).textTheme.bodySmall),
            if (str(sub['answer_text']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(str(sub['answer_text']))),
            AttachmentList(files: asList(sub['files'])),
            if (sub['score'] != null) ...[
              const Divider(),
              Text('${l.score}: ${l.outOf(fmtNum(sub['score']), fmtNum(maxScore))}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            ],
            if (str(sub['feedback']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${l.feedback}: ${sub['feedback']}')),
          ]),
        ),
      ),
    ]);
  }
}

class _StudentSubmission extends StatefulWidget {
  const _StudentSubmission({required this.assignment, required this.onSubmitted});
  final Map<String, dynamic> assignment;
  final Future<void> Function() onSubmitted;
  @override
  State<_StudentSubmission> createState() => _StudentSubmissionState();
}

class _StudentSubmissionState extends State<_StudentSubmission> {
  final _text = TextEditingController();
  List<LocalAttachment> _files = [];
  String? _phase; // null | uploading | submitting
  bool _editing = false;
  late final String _draftKey = 'homework.${widget.assignment['id']}';

  @override
  void initState() {
    super.initState();
    final d = context.services.store.readDraft(_draftKey);
    if (d != null) {
      _text.text = str(d['text']);
      _files = ((d['files'] as List?) ?? const []).whereType<Map>().map((m) => LocalAttachment.fromJson(Map<String, dynamic>.from(m))).toList();
    }
  }

  void _save() => context.services.store.writeDraft(_draftKey, {'text': _text.text, 'files': _files.map((f) => f.toJson()).toList()});

  Future<void> _submit() async {
    final l = context.l;
    if (_text.text.trim().isEmpty && _files.isEmpty) {
      showOk(context, l.needAnswerOrFile);
      return;
    }
    final s = context.services;
    setState(() => _phase = 'uploading');
    try {
      final ids = await s.files.uploadAll(_files);
      _save();
      if (mounted) setState(() => _phase = 'submitting');
      await s.api.post('/assignments/${widget.assignment['id']}/submit', data: {
        if (_text.text.trim().isNotEmpty) 'answer_text': _text.text.trim(),
        if (ids.isNotEmpty) 'file_ids': ids,
      });
      await s.store.deleteDraft(_draftKey);
      if (!mounted) return;
      showOk(context, l.homeworkSubmitted);
      setState(() {
        _editing = false;
        _files = [];
        _text.clear();
      });
      await widget.onSubmitted();
    } on ApiError catch (e) {
      if (mounted) showError(context, e);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _phase = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final sub = widget.assignment['submission'] is Map ? asMap(widget.assignment['submission']) : null;
    final graded = sub?['status'] == 'graded';
    final showForm = sub == null || (_editing && !graded);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (sub != null) _SubmissionCard(sub: sub, maxScore: widget.assignment['max_score']),
      if (sub != null && !graded && !_editing)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: OutlinedButton.icon(onPressed: () => setState(() => _editing = true), icon: const Icon(Icons.edit), label: Text(l.resubmit)),
        ),
      if (showForm) ...[
        SectionTitle(l.yourAnswer),
        TextField(
          controller: _text,
          maxLines: 6,
          enabled: _phase == null,
          onChanged: (_) => _save(),
          decoration: InputDecoration(hintText: l.answerHint, border: const OutlineInputBorder()),
        ),
        const SizedBox(height: 12),
        AttachmentPicker(
          items: _files,
          max: 10,
          enabled: _phase == null,
          onChanged: (v) {
            setState(() => _files = v);
            _save();
          },
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _phase == null ? _submit : null,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          icon: _phase == null ? const Icon(Icons.upload) : const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)),
          label: Text(_phase == 'uploading' ? l.uploading : _phase == 'submitting' ? l.submitting : l.submitHomework),
        ),
      ],
    ]);
  }
}

class _TeacherSubmissions extends StatelessWidget {
  const _TeacherSubmissions({required this.assignment, required this.onChanged});
  final Map<String, dynamic> assignment;
  final Future<void> Function() onChanged;

  Future<void> _grade(BuildContext context, Map<String, dynamic> s) async {
    final l = context.l;
    final max = toDouble(assignment['max_score']) ?? 100;
    final score = TextEditingController(text: s['score'] == null ? '' : fmtNum(s['score']));
    final feedback = TextEditingController(text: str(s['feedback']));
    final form = GlobalKey<FormState>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('${l.gradeSubmission} — ${s['full_name']}'),
        content: Form(
          key: form,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextFormField(
              controller: score,
              autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(labelText: '${l.score} (0–${fmtNum(max)})', border: const OutlineInputBorder()),
              validator: (v) {
                final d = double.tryParse((v ?? '').replaceAll(',', '.'));
                return (d == null || d < 0 || d > max) ? l.scoreInvalid(fmtNum(max)) : null;
              },
            ),
            const SizedBox(height: 12),
            TextFormField(controller: feedback, maxLines: 3, decoration: InputDecoration(labelText: l.feedback, border: const OutlineInputBorder())),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => form.currentState!.validate() ? Navigator.pop(c, true) : null, child: Text(l.save)),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    try {
      await context.services.api.post('/assignments/${assignment['id']}/submissions/${s['submission_id']}/grade', data: {
        'score': double.parse(score.text.replaceAll(',', '.')),
        if (feedback.text.trim().isNotEmpty) 'feedback': feedback.text.trim(),
      });
      if (context.mounted) showOk(context, l.graded);
      await onChanged();
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final students = asList(assignment['students']);
    final done = students.where((s) => s['submission_id'] != null).toList();
    final missing = students.where((s) => s['submission_id'] == null).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle('${l.submissions} — ${l.submittedCount(done.length, students.length)}'),
      if (done.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text(l.submittedSection, style: Theme.of(context).textTheme.labelLarge)),
      for (final s in done)
        Card(
          child: ExpansionTile(
            leading: Icon(Icons.assignment_turned_in, color: _submissionColor(str(s['status']))),
            title: Text(str(s['full_name'])),
            subtitle: Text([
              l.submissionStatus(str(s['status'])),
              displayTimestamp(s['submitted_at'], l.localeName),
              if (s['score'] != null) l.outOf(fmtNum(s['score']), fmtNum(assignment['max_score'])),
            ].join(' • ')),
            childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AttachmentList(files: asList(s['files'])),
              if (str(s['feedback']).isNotEmpty) Text('${l.feedback}: ${s['feedback']}'),
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: FilledButton.tonalIcon(onPressed: () => _grade(context, s), icon: const Icon(Icons.grading), label: Text(l.gradeAction)),
              ),
            ],
          ),
        ),
      if (missing.isNotEmpty) ...[
        const SizedBox(height: 12),
        Text(l.notSubmittedSection, style: Theme.of(context).textTheme.labelLarge),
        for (final s in missing) ListTile(dense: true, leading: const Icon(Icons.hourglass_empty, color: Colors.grey), title: Text(str(s['full_name']))),
      ],
    ]);
  }
}

/// Teacher: create homework for an assigned class + subject, with attachments.
class HomeworkCreateScreen extends StatefulWidget {
  const HomeworkCreateScreen({super.key, this.sectionId});
  final String? sectionId;
  @override
  State<HomeworkCreateScreen> createState() => _HomeworkCreateScreenState();
}

class _HomeworkCreateScreenState extends State<HomeworkCreateScreen> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _desc = TextEditingController();
  final _instr = TextEditingController();
  final _max = TextEditingController(text: '100');
  Map<String, dynamic>? _pair; // teacher assignment {section_id, subject_id, ...}
  DateTime _due = DateTime.now().add(const Duration(days: 2)).copyWith(hour: 23, minute: 0, second: 0, millisecond: 0, microsecond: 0);
  List<LocalAttachment> _files = [];
  bool _busy = false;

  Future<void> _pickDue() async {
    final d = await showDatePicker(context: context, firstDate: DateTime.now(), lastDate: DateTime.now().add(const Duration(days: 365)), initialDate: _due);
    if (d == null || !mounted) return;
    final t = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_due));
    setState(() => _due = DateTime(d.year, d.month, d.day, t?.hour ?? 23, t?.minute ?? 0));
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate() || _pair == null) return;
    final s = context.services;
    final l = context.l;
    setState(() => _busy = true);
    try {
      final ids = await s.files.uploadAll(_files);
      await s.api.post('/assignments', data: {
        'section_id': _pair!['section_id'],
        'subject_id': _pair!['subject_id'],
        'title': _title.text.trim(),
        if (_desc.text.trim().isNotEmpty) 'description': _desc.text.trim(),
        if (_instr.text.trim().isNotEmpty) 'instructions': _instr.text.trim(),
        'due_at': _due.toUtc().toIso8601String(),
        'max_score': double.tryParse(_max.text) ?? 100,
        if (ids.isNotEmpty) 'file_ids': ids,
      });
      if (!mounted) return;
      showOk(context, l.homeworkCreated);
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.read<Session>().me!;
    const gap = SizedBox(height: 12);
    return Scaffold(
      appBar: AppBar(title: Text(l.newHomework)),
      body: RemoteView(
        cacheKey: 'teacher-assignments',
        load: () async => asList(await context.services.api.get('/teacher-assignments', query: {'teacher_id': me.id}))
            .where((a) => a['teacher_user_id'] == me.id)
            .toList(),
        emptyText: l.noAssignedClasses,
        builder: (context, data, reload) {
          final pairs = asList(data);
          _pair ??= pairs.firstWhere((p) => p['section_id'] == widget.sectionId, orElse: () => pairs.first);
          return Form(
            key: _form,
            child: ListView(padding: const EdgeInsets.all(16), children: [
              DropdownButtonFormField<String>(
                initialValue: _pair!['id'] as String?,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.classAndSubject, border: const OutlineInputBorder()),
                items: [for (final p in pairs) DropdownMenuItem(value: str(p['id']), child: Text('${p['section_name']} — ${p['subject_name']}'))],
                onChanged: (v) => setState(() => _pair = pairs.firstWhere((p) => p['id'] == v)),
              ),
              gap,
              TextFormField(
                controller: _title,
                decoration: InputDecoration(labelText: l.title, border: const OutlineInputBorder()),
                validator: (v) => (v ?? '').trim().length < 2 ? l.fieldRequired : null,
              ),
              gap,
              TextFormField(controller: _desc, maxLines: 4, decoration: InputDecoration(labelText: l.description, border: const OutlineInputBorder())),
              gap,
              TextFormField(controller: _instr, maxLines: 3, decoration: InputDecoration(labelText: '${l.instructions} (${l.optional})', border: const OutlineInputBorder())),
              gap,
              ListTile(
                shape: RoundedRectangleBorder(side: BorderSide(color: Theme.of(context).dividerColor), borderRadius: BorderRadius.circular(4)),
                leading: const Icon(Icons.schedule),
                title: Text(l.dueDateTime),
                subtitle: Text(formatDateTime(_due, l.localeName)),
                onTap: _pickDue,
              ),
              gap,
              TextFormField(
                controller: _max,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(labelText: l.maxScoreLabel, border: const OutlineInputBorder()),
                validator: (v) => ((double.tryParse(v ?? '') ?? 0) <= 0) ? l.fieldRequired : null,
              ),
              SectionTitle(l.attachments),
              AttachmentPicker(items: _files, max: 10, enabled: !_busy, onChanged: (v) => setState(() => _files = v)),
              const SizedBox(height: 24),
              FilledButton.icon(
                onPressed: _busy ? null : _submit,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                icon: _busy ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send),
                label: Text(_busy ? l.submitting : l.publish),
              ),
            ]),
          );
        },
      ),
    );
  }
}
