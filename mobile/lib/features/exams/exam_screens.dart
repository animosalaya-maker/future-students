import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/files.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

class ExamsListScreen extends StatelessWidget {
  const ExamsListScreen({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final body = RemoteView(
      cacheKey: 'exams',
      load: () => context.services.api.get('/exams'),
      emptyText: l.noExams,
      emptyIcon: Icons.quiz_outlined,
      builder: (context, data, reload) {
        final now = DateTime.now();
        return ListView(padding: const EdgeInsets.only(top: 8, bottom: 32), children: [
          for (final e in asList(data))
            Builder(builder: (context) {
              final start = parseTimestamp(e['starts_at']);
              final end = parseTimestamp(e['ends_at']);
              final open = e['status'] == 'published' && start != null && end != null && now.isAfter(start) && now.isBefore(end);
              return Card(
                margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                child: ListTile(
                  leading: Icon(Icons.quiz, color: open ? Colors.green.shade700 : Colors.grey),
                  title: Text(str(e['title'])),
                  subtitle: Text([
                    str(e['subject_name']),
                    if (start != null && end != null) l.examWindow(formatDateTime(start, l.localeName), formatDateTime(end, l.localeName)),
                    l.durationMinutes(toInt(e['duration_minutes']) ?? 0),
                    if (me.isStudent) l.attemptsUsed(toInt(e['my_attempts']) ?? 0, toInt(e['max_attempts']) ?? 1),
                  ].join(' • ')),
                  onTap: me.isStudent
                      ? () async {
                          await context.push('/exams/${e['id']}?used=${toInt(e['my_attempts']) ?? 0}');
                          await reload();
                        }
                      : null,
                ),
              );
            }),
        ]);
      },
    );
    return embedded ? body : Scaffold(appBar: AppBar(title: Text(l.exams)), body: body);
  }
}

/// Student exam: info → start → answer with countdown and autosave → submit.
class ExamScreen extends StatefulWidget {
  const ExamScreen({super.key, required this.id, this.attemptsUsed = 0});
  final String id;
  final int attemptsUsed;
  @override
  State<ExamScreen> createState() => _ExamScreenState();
}

class _ExamScreenState extends State<ExamScreen> with WidgetsBindingObserver {
  Map<String, dynamic>? _exam;
  Map<String, dynamic>? _attempt;
  Map<String, dynamic>? _result;
  final Map<String, dynamic> _answers = {};
  final Map<String, String> _fileNames = {};
  Object? _error;
  bool _busy = false;
  bool _dirty = false;
  DateTime? _savedAt;
  bool _saveFailed = false;
  Timer? _tick;
  Timer? _debounce;
  Duration _left = Duration.zero;

  String get _draftKey => 'exam.${_attempt?['id']}';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _tick?.cancel();
    _debounce?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused && _dirty) _autosave();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final e = asMap(await context.services.api.get('/exams/${widget.id}'));
      setState(() => _exam = e);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _start() async {
    final l = context.l;
    if (!await confirm(context, l.startExamConfirm, okLabel: l.startExam)) return;
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      final api = context.services.api;
      final a = asMap(await api.post('/exams/${widget.id}/start'));
      final e = asMap(await api.get('/exams/${widget.id}')); // questions are visible during an open attempt
      _answers
        ..clear()
        ..addAll(asMap(a['answers']));
      setState(() {
        _attempt = a;
        _exam = e;
      });
      if (!mounted) return;
      final local = context.services.store.readDraft(_draftKey);
      if (local != null) _answers.addAll(asMap(local['answers']));
      _startTimer();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _startTimer() {
    final deadline = parseTimestamp(_attempt!['deadline_at']);
    _tick?.cancel();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (deadline == null || !mounted) return;
      final left = deadline.difference(DateTime.now());
      setState(() => _left = left);
      if (left.inSeconds % 20 == 0 && _dirty) _autosave();
      if (left <= Duration.zero) {
        _tick?.cancel();
        _submit(auto: true);
      }
    });
  }

  void _answer(String qid, dynamic value) {
    setState(() {
      _answers[qid] = value;
      _dirty = true;
    });
    context.services.store.writeDraft(_draftKey, {'answers': _answers});
    _debounce?.cancel();
    _debounce = Timer(const Duration(seconds: 2), _autosave);
  }

  Future<void> _autosave() async {
    if (_attempt == null || _result != null) return;
    try {
      await context.services.api.put('/exams/attempts/${_attempt!['id']}/answers', data: {'answers': _answers});
      if (mounted) {
        setState(() {
          _dirty = false;
          _saveFailed = false;
          _savedAt = DateTime.now();
        });
      }
    } catch (_) {
      if (mounted) setState(() => _saveFailed = true);
    }
  }

  Future<void> _submit({bool auto = false}) async {
    final l = context.l;
    if (!auto && !await confirm(context, l.submitExamConfirm, okLabel: l.submitExam)) return;
    if (!mounted) return;
    setState(() => _busy = true);
    final s = context.services;
    try {
      final r = asMap(await s.api.post('/exams/attempts/${_attempt!['id']}/submit', data: {'answers': _answers}));
      await s.store.deleteDraft(_draftKey);
      _tick?.cancel();
      _debounce?.cancel();
      if (!mounted) return;
      setState(() => _result = r);
      showOk(context, auto ? l.examTimeUp : l.examSubmitted);
    } on ApiError catch (e) {
      if (e.code == 'already_submitted') {
        _tick?.cancel();
        if (mounted) setState(() => _result = {'status': 'submitted'});
      } else if (mounted) {
        showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _uploadFor(String qid) async {
    final files = context.services.files;
    final choice = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_camera), title: Text(context.l.takePhoto), onTap: () => Navigator.pop(c, 'camera')),
          ListTile(leading: const Icon(Icons.photo_library), title: Text(context.l.fromGallery), onTap: () => Navigator.pop(c, 'gallery')),
          ListTile(leading: const Icon(Icons.picture_as_pdf), title: Text(context.l.pdfFile), onTap: () => Navigator.pop(c, 'pdf')),
        ]),
      ),
    );
    if (choice == null) return;
    try {
      LocalAttachment? a;
      if (choice == 'camera') a = await files.takePhoto();
      if (choice == 'gallery') a = (await files.pickPhotos()).firstOrNull;
      if (choice == 'pdf') a = await files.pickPdf();
      if (a == null) return;
      setState(() => _busy = true);
      final ids = await files.uploadAll([a]);
      _fileNames[qid] = a.name;
      _answer(qid, {'file_id': ids.first});
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    if (_exam == null) {
      return Scaffold(appBar: AppBar(title: Text(l.exams)), body: _error != null ? ErrorView(error: _error!, onRetry: _load) : const LoadingView());
    }
    final e = _exam!;
    if (_result != null) return _resultView(e);
    if (_attempt == null) return _infoView(e);
    return _takeView(e);
  }

  Widget _infoView(Map<String, dynamic> e) {
    final l = context.l;
    final now = DateTime.now();
    final start = parseTimestamp(e['starts_at']);
    final end = parseTimestamp(e['ends_at']);
    final open = e['status'] == 'published' && start != null && end != null && now.isAfter(start) && now.isBefore(end);
    return Scaffold(
      appBar: AppBar(title: Text(str(e['title']))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Text(str(e['title']), style: Theme.of(context).textTheme.headlineSmall),
        Text(str(e['subject_name'])),
        const SizedBox(height: 12),
        if (start != null && end != null) ListTile(leading: const Icon(Icons.event), title: Text(l.examWindow(formatDateTime(start, l.localeName), formatDateTime(end, l.localeName)))),
        ListTile(leading: const Icon(Icons.timer_outlined), title: Text(l.durationMinutes(toInt(e['duration_minutes']) ?? 0))),
        ListTile(leading: const Icon(Icons.repeat), title: Text(l.attemptsUsed(widget.attemptsUsed, toInt(e['max_attempts']) ?? 1))),
        if (str(e['instructions']).isNotEmpty) ...[SectionTitle(l.instructions), Text(str(e['instructions']))],
        const SizedBox(height: 24),
        if (!open) MessageView(icon: Icons.lock_clock, text: l.examNotOpen),
        if (open)
          FilledButton.icon(
            onPressed: _busy ? null : _start,
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            icon: const Icon(Icons.play_arrow),
            label: Text(l.startExam),
          ),
      ]),
    );
  }

  Widget _takeView(Map<String, dynamic> e) {
    final l = context.l;
    final t = Theme.of(context);
    final qs = asList(e['questions']);
    final low = _left.inSeconds < 60;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (_dirty) await _autosave();
        if (mounted) Navigator.of(context).pop();
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(str(e['title'])),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(36),
            child: Container(
              height: 36,
              color: low ? t.colorScheme.errorContainer : t.colorScheme.secondaryContainer,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(children: [
                Icon(Icons.timer, size: 18, color: low ? t.colorScheme.error : null),
                const SizedBox(width: 6),
                Text(l.timeLeft(formatCountdown(_left)), style: const TextStyle(fontWeight: FontWeight.bold, fontFeatures: [FontFeature.tabularFigures()])),
                const Spacer(),
                Text(
                  _saveFailed ? l.autosaveFailed : (_savedAt != null ? l.autosaved(formatClock(_savedAt!, l.localeName)) : ''),
                  style: TextStyle(fontSize: 12, color: _saveFailed ? t.colorScheme.error : null),
                ),
              ]),
            ),
          ),
        ),
        body: AbsorbPointer(
          absorbing: _busy,
          child: ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 100), children: [
            for (final (i, q) in qs.indexed)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Row(children: [
                      Text(l.questionN(i + 1, qs.length), style: t.textTheme.labelLarge),
                      const Spacer(),
                      Text(l.pointsN(fmtNum(q['points'])), style: t.textTheme.labelMedium),
                    ]),
                    const SizedBox(height: 6),
                    Text(str(q['prompt']), style: t.textTheme.titleMedium),
                    if (q['image_file_id'] != null) AttachmentList(files: [{'id': q['image_file_id'], 'name': '🖼', 'mime_type': 'image/*'}]),
                    const SizedBox(height: 8),
                    _questionInput(q),
                  ]),
                ),
              ),
          ]),
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: FilledButton.icon(
              onPressed: _busy ? null : () => _submit(),
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
              icon: _busy ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send),
              label: Text(l.submitExam),
            ),
          ),
        ),
      ),
    );
  }

  Widget _questionInput(Map<String, dynamic> q) {
    final l = context.l;
    final id = str(q['id']);
    final value = _answers[id];
    switch (q['type']) {
      case 'mcq':
        final options = strList(q['options']);
        return RadioGroup<int>(
          groupValue: toInt(value),
          onChanged: (v) => _answer(id, v),
          child: Column(children: [for (final (i, o) in options.indexed) RadioListTile<int>(value: i, title: Text(o), contentPadding: EdgeInsets.zero)]),
        );
      case 'true_false':
        return SegmentedButton<bool>(
          emptySelectionAllowed: true,
          segments: [ButtonSegment(value: true, label: Text(l.trueLabel)), ButtonSegment(value: false, label: Text(l.falseLabel))],
          selected: value is bool ? {value} : <bool>{},
          onSelectionChanged: (s) {
            if (s.isNotEmpty) _answer(id, s.first);
          },
        );
      case 'file':
        final has = value is Map && value['file_id'] != null;
        return Row(children: [
          OutlinedButton.icon(onPressed: () => _uploadFor(id), icon: const Icon(Icons.upload_file), label: Text(l.uploadAnswerFile)),
          const SizedBox(width: 8),
          if (has) Expanded(child: Text('✓ ${_fileNames[id] ?? ''}', overflow: TextOverflow.ellipsis, style: TextStyle(color: Colors.green.shade700))),
        ]);
      default: // text
        return TextFormField(
          initialValue: value is String ? value : '',
          maxLines: 5,
          minLines: 2,
          decoration: InputDecoration(hintText: l.answerHint, border: const OutlineInputBorder()),
          onChanged: (v) => _answer(id, v),
        );
    }
  }

  Widget _resultView(Map<String, dynamic> e) {
    final l = context.l;
    final r = _result!;
    final hasScore = r['total_score'] != null;
    return Scaffold(
      appBar: AppBar(title: Text(str(e['title']))),
      body: MessageView(
        icon: hasScore ? Icons.emoji_events_outlined : Icons.task_alt,
        text: hasScore ? l.yourScore(fmtNum(r['total_score']), fmtNum(e['total_points'])) : (r['status'] == 'graded' ? l.examSubmitted : l.awaitingResults),
        action: FilledButton(onPressed: () => context.pop(), child: Text(l.close)),
      ),
    );
  }
}
