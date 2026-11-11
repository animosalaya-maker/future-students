import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/error_text.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import 'absence_draft.dart';

String absenceIssueText(AppLocalizations l, AbsenceIssue i, DateTime earliest) => switch (i) {
      AbsenceIssue.noStudent => l.selectChild,
      AbsenceIssue.noDate => l.chooseDate,
      AbsenceIssue.leadTime => l.errLeadTimeNotMet(formatDate(earliest, l.localeName)),
      AbsenceIssue.emergencyNotToday => l.errEmergencyTodayOnly,
      AbsenceIssue.noReason => '${l.reasonLabel}: ${l.fieldRequired}',
      AbsenceIssue.noPeriod => l.chooseLecture,
      AbsenceIssue.documentRequired => l.errDocumentRequired,
      AbsenceIssue.detailsTooLong => l.errValidation,
    };

/// New absence request (advance or emergency) for a parent's child or the student themself.
///
/// * the form is saved on the device after every change and restored on reopen,
/// * on a network failure the request stays on the device (nothing is lost),
/// * lead time, required documents and lecture choice are checked before sending.
class AbsenceFormScreen extends StatefulWidget {
  const AbsenceFormScreen({super.key, this.emergency = false});
  final bool emergency;
  @override
  State<AbsenceFormScreen> createState() => _AbsenceFormScreenState();
}

enum _Phase { editing, uploading, submitting }

class _AbsenceFormScreenState extends State<AbsenceFormScreen> {
  late AbsenceDraft _d;
  late final String _draftKey;
  bool _restored = false;
  bool _keptOffline = false;
  bool _showIssues = false;
  _Phase _phase = _Phase.editing;
  DateTime? _serverEarliest;
  final _details = TextEditingController();

  List<Map<String, dynamic>>? _periods;
  bool _periodsLoading = false;
  Object? _periodsError;

  Session get _session => context.read<Session>();
  Me get _me => _session.me!;
  Institution get _inst => _me.institution!;
  DateTime get _today => dateOnly(DateTime.now());
  DateTime get _earliest {
    final e = earliestAdvanceDate(_today, _inst.absenceLeadDays);
    return (_serverEarliest != null && _serverEarliest!.isAfter(e)) ? _serverEarliest! : e;
  }

  @override
  void initState() {
    super.initState();
    final kind = widget.emergency ? 'emergency' : 'advance';
    _draftKey = 'absence.$kind';
    final saved = context.services.store.readDraft(_draftKey);
    if (saved != null) {
      _d = AbsenceDraft.fromJson(saved);
      _restored = !_d.isEmpty;
    } else {
      _d = AbsenceDraft(kind: kind);
    }
    _d.kind = kind;
    if (widget.emergency) _d.date = _today;
    _d.studentId ??= _session.viewedStudentId;
    if (!_session.me!.isParent) _d.studentId = _session.me!.id;
    _details.text = _d.details;
    if (_d.scope == 'lecture' && _d.date != null) _loadPeriods();
  }

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  void _changed(VoidCallback fn) {
    setState(fn);
    context.services.store.writeDraft(_draftKey, _d.toJson());
  }

  Future<void> _discard() async {
    await context.services.store.deleteDraft(_draftKey);
    setState(() {
      _d = AbsenceDraft(kind: _d.kind, studentId: _d.studentId, date: widget.emergency ? _today : null);
      _details.clear();
      _restored = false;
      _keptOffline = false;
      _periods = null;
    });
  }

  Future<void> _pickDate() async {
    final first = _earliest;
    final initial = (_d.date != null && !_d.date!.isBefore(first)) ? _d.date! : first;
    final picked = await showDatePicker(
      context: context,
      firstDate: first,
      lastDate: _today.add(const Duration(days: 365)),
      initialDate: initial,
      helpText: context.l.absenceDate,
    );
    if (picked == null) return;
    _changed(() {
      _d.date = picked;
      _d.periodId = null;
      _d.periodLabel = null;
    });
    if (_d.scope == 'lecture') _loadPeriods();
  }

  Future<void> _loadPeriods() async {
    if (_d.date == null) return;
    setState(() {
      _periodsLoading = true;
      _periodsError = null;
    });
    try {
      final r = asMap(await context.services.api.get('/timetables/my', query: {
        'date': apiDate(_d.date!),
        if (_me.isParent) 'student_id': _d.studentId,
      }));
      if (!mounted) return;
      setState(() => _periods = asList(r['periods'])..sort((a, b) => (toInt(a['period_no']) ?? 0).compareTo(toInt(b['period_no']) ?? 0)));
    } catch (e) {
      if (mounted) setState(() => _periodsError = e);
    } finally {
      if (mounted) setState(() => _periodsLoading = false);
    }
  }

  List<AbsenceIssue> _issues({bool forDraft = false}) => _d.validate(
        today: _today,
        leadDays: _inst.absenceLeadDays,
        documentRequiredReasons: _inst.documentRequiredReasons,
        forDraft: forDraft,
        earliestOverride: _serverEarliest,
      );

  Future<void> _send({required bool asDraft}) async {
    final issues = _issues(forDraft: asDraft);
    if (issues.isNotEmpty) {
      setState(() => _showIssues = true);
      showOk(context, absenceIssueText(context.l, issues.first, _earliest));
      return;
    }
    final l = context.l;
    final s = context.services;
    await s.store.writeDraft(_draftKey, _d.toJson());
    setState(() {
      _phase = _d.files.any((f) => f.uploadedId == null) ? _Phase.uploading : _Phase.submitting;
      _keptOffline = false;
    });
    try {
      // medical reports & photos are uploaded as sensitive files
      final ids = await s.files.uploadAll(_d.files, sensitive: true);
      await s.store.writeDraft(_draftKey, _d.toJson()); // remember uploaded ids for a retry
      if (mounted) setState(() => _phase = _Phase.submitting);
      final created = asMap(await s.api.post('/absence-requests', data: _d.toPayload(isParent: _me.isParent, fileIds: ids, asDraft: asDraft)));
      await s.store.deleteDraft(_draftKey);
      if (!mounted) return;
      showOk(context, asDraft ? l.draftSaved : l.requestSubmitted);
      context.pushReplacement('/absence/${created['id']}');
    } on ApiError catch (e) {
      if (!mounted) return;
      if (e.isNetwork || e.kind == ApiErrorKind.server) {
        setState(() => _keptOffline = true);
        return;
      }
      if (e.code == 'lead_time_not_met') {
        final d = parseApiDate(e.detailsMap['earliest_date']?.toString());
        if (d != null) {
          setState(() => _serverEarliest = d);
          if (_d.date != null && _d.date!.isBefore(d)) _changed(() => _d.date = null);
        }
      }
      if (e.code == 'document_required') setState(() => _showIssues = true);
      if (e.code == 'duplicate_request' && e.detailsMap['existing_id'] != null) {
        final open = await confirm(context, errorText(l, e), okLabel: l.details);
        if (open && mounted) context.push('/absence/${e.detailsMap['existing_id']}');
        return;
      }
      showError(context, e);
    } catch (e) {
      // e.g. a picked file was removed from the device; keep everything else
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _phase = _Phase.editing);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final session = context.watch<Session>();
    final me = session.me!;
    final inst = me.institution!;
    final t = Theme.of(context);
    final busy = _phase != _Phase.editing;

    if (!me.canRequestAbsence) {
      return Scaffold(appBar: AppBar(title: Text(l.newAbsenceRequest)), body: MessageView(icon: Icons.info_outline, text: l.studentsCannotSubmit));
    }
    if (widget.emergency && !inst.allowEmergencyAbsence) {
      return Scaffold(appBar: AppBar(title: Text(l.emergencyTitle)), body: MessageView(icon: Icons.info_outline, text: l.errEmergencyNotAllowed));
    }

    final issues = _showIssues ? _issues() : const <AbsenceIssue>[];
    final child = me.isParent ? session.children.where((c) => c.id == _d.studentId).firstOrNull : null;
    final sectionName = me.isParent ? child?.sectionName : me.studentSectionName;
    final docRequired = _d.reason != null && inst.documentRequiredReasons.contains(_d.reason);

    Widget card(List<Widget> children) => Card(
          margin: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
        );
    Widget label(String s) => Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(s, style: t.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.bold)));
    Widget issue(AbsenceIssue i) => issues.contains(i)
        ? Padding(padding: const EdgeInsets.only(top: 6), child: Text(absenceIssueText(l, i, _earliest), style: TextStyle(color: t.colorScheme.error)))
        : const SizedBox.shrink();

    return PopScope(
      canPop: !busy,
      child: Scaffold(
        appBar: AppBar(title: Text(widget.emergency ? l.emergencyTitle : l.newAbsenceRequest)),
        body: AbsorbPointer(
          absorbing: busy,
          child: ListView(padding: const EdgeInsets.only(top: 12, bottom: 120), children: [
            if (_restored)
              MaterialBanner(
                content: Text(l.restoredDraft),
                leading: const Icon(Icons.restore),
                actions: [TextButton(onPressed: _discard, child: Text(l.discardDraft)), TextButton(onPressed: () => setState(() => _restored = false), child: Text(l.ok))],
              ),
            if (_keptOffline)
              MaterialBanner(
                backgroundColor: t.colorScheme.tertiaryContainer,
                leading: const Icon(Icons.cloud_off),
                content: Text(l.keptOnDevice),
                actions: [TextButton(onPressed: () => _send(asDraft: false), child: Text(l.retry))],
              ),
            // ---------------------------------------------------- kind explanation
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: widget.emergency ? Colors.red.withValues(alpha: 0.08) : t.colorScheme.primaryContainer.withValues(alpha: 0.5),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: widget.emergency ? Colors.red.shade300 : t.colorScheme.primary.withValues(alpha: 0.3)),
                ),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(widget.emergency ? Icons.warning_amber_rounded : Icons.event_available, color: widget.emergency ? Colors.red.shade700 : t.colorScheme.primary),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(widget.emergency
                        ? l.emergencyExplanation
                        : l.advanceExplanation(inst.absenceLeadDays, formatDate(_earliest, l.localeName))),
                  ),
                ]),
              ),
            ),
            // ---------------------------------------------------- who
            card([
              label(l.studentLabel),
              if (me.isParent)
                DropdownButtonFormField<String>(
                  initialValue: session.children.any((c) => c.id == _d.studentId) ? _d.studentId : null,
                  decoration: InputDecoration(border: const OutlineInputBorder(), hintText: l.selectChild),
                  items: [for (final c in session.children) DropdownMenuItem(value: c.id, child: Text(c.fullName))],
                  onChanged: (v) {
                    _changed(() {
                      _d.studentId = v;
                      _d.periodId = null;
                      _d.periodLabel = null;
                      _periods = null;
                    });
                    if (_d.scope == 'lecture') _loadPeriods();
                  },
                )
              else
                Text(me.fullName, style: t.textTheme.bodyLarge),
              issue(AbsenceIssue.noStudent),
              const SizedBox(height: 12),
              _infoRow(Icons.apartment, l.institutionLabel, inst.name),
              _infoRow(Icons.groups_outlined, l.classLabel, sectionName ?? '–'),
            ]),
            // ---------------------------------------------------- when
            card([
              label(l.absenceDate),
              if (widget.emergency)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.today),
                  title: Text('${l.today} — ${formatDate(_today, l.localeName)}'),
                )
              else
                OutlinedButton.icon(
                  key: const Key('absence-date'),
                  onPressed: _pickDate,
                  icon: const Icon(Icons.calendar_month),
                  label: Text(_d.date == null ? l.chooseDate : formatDate(_d.date!, l.localeName)),
                ),
              issue(AbsenceIssue.noDate),
              issue(AbsenceIssue.leadTime),
              if (inst.isUniversity) ...[
                const SizedBox(height: 16),
                label(l.scopeLabel),
                SegmentedButton<String>(
                  segments: [
                    ButtonSegment(value: 'full_day', label: Text(l.fullDay), icon: const Icon(Icons.wb_sunny_outlined)),
                    ButtonSegment(value: 'lecture', label: Text(l.specificLecture), icon: const Icon(Icons.class_outlined)),
                  ],
                  selected: {_d.scope},
                  onSelectionChanged: (s) {
                    _changed(() => _d.scope = s.first);
                    if (_d.scope == 'lecture' && _periods == null) _loadPeriods();
                  },
                ),
                if (_d.scope == 'lecture') ...[const SizedBox(height: 12), _lecturePicker(l)],
                issue(AbsenceIssue.noPeriod),
              ],
            ]),
            // ---------------------------------------------------- why
            card([
              label(l.reasonLabel),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final r in absenceReasons)
                  ChoiceChip(
                    label: Text(l.reasonName(r)),
                    selected: _d.reason == r,
                    onSelected: (_) => _changed(() => _d.reason = r),
                  ),
              ]),
              issue(AbsenceIssue.noReason),
              const SizedBox(height: 16),
              TextField(
                controller: _details,
                maxLines: 4,
                maxLength: 3000,
                decoration: InputDecoration(labelText: l.explanationLabel, hintText: l.explanationHint, border: const OutlineInputBorder(), alignLabelWithHint: true),
                onChanged: (v) => _changed(() => _d.details = v),
              ),
            ]),
            // ---------------------------------------------------- documents
            card([
              label('${l.attachments}${docRequired ? ' *' : ' (${l.optional})'}'),
              Text(docRequired ? l.documentRequiredHint : l.documentOptionalHint,
                  style: TextStyle(color: docRequired ? t.colorScheme.error : t.colorScheme.onSurfaceVariant)),
              const SizedBox(height: 8),
              AttachmentPicker(items: _d.files, enabled: !busy, onChanged: (v) => _changed(() => _d.files = v)),
              issue(AbsenceIssue.documentRequired),
            ]),
          ]),
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: busy
                ? Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2)),
                    const SizedBox(width: 12),
                    Text(_phase == _Phase.uploading ? l.uploading : l.submitting, style: t.textTheme.titleMedium),
                  ])
                : Row(children: [
                    Expanded(child: OutlinedButton(onPressed: () => _send(asDraft: true), child: Text(l.saveDraft))),
                    const SizedBox(width: 12),
                    Expanded(
                      flex: 2,
                      child: FilledButton.icon(
                        key: const Key('absence-submit'),
                        style: widget.emergency ? FilledButton.styleFrom(backgroundColor: Colors.red.shade700) : null,
                        onPressed: () => _send(asDraft: false),
                        icon: const Icon(Icons.send),
                        label: Text(l.submitRequest),
                      ),
                    ),
                  ]),
          ),
        ),
      ),
    );
  }

  Widget _infoRow(IconData icon, String label, String value) => Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Row(children: [
          Icon(icon, size: 18, color: Theme.of(context).colorScheme.outline),
          const SizedBox(width: 8),
          Text('$label: ', style: const TextStyle(fontWeight: FontWeight.w600)),
          Expanded(child: Text(value)),
        ]),
      );

  Widget _lecturePicker(AppLocalizations l) {
    if (_d.date == null) return Text(l.chooseDate);
    if (_periodsLoading) return const LinearProgressIndicator();
    if (_periodsError != null) {
      return Row(children: [
        Expanded(child: Text(errorText(l, _periodsError!))),
        TextButton(onPressed: _loadPeriods, child: Text(l.retry)),
      ]);
    }
    final periods = _periods ?? const [];
    if (periods.isEmpty) return Text(l.noLecturesOnDate);
    return RadioGroup<String>(
      groupValue: _d.periodId,
      onChanged: (v) {
        final p = periods.firstWhere((x) => x['id'] == v);
        _changed(() {
          _d.periodId = v;
          _d.periodLabel = l.lectureLabel(str(p['subject_name']), formatTimeOfDay(p['starts_at']));
        });
      },
      child: Column(children: [
        for (final p in periods)
          RadioListTile<String>(
            contentPadding: EdgeInsets.zero,
            value: str(p['id']),
            title: Text(str(p['subject_name'])),
            subtitle: Text('${formatTimeOfDay(p['starts_at'])}–${formatTimeOfDay(p['ends_at'])} • ${str(p['teacher_name'])}'),
          ),
      ]),
    );
  }
}
