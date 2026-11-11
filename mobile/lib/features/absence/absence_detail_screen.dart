import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

/// Absence request detail: status, decision note, attachments, full history,
/// and the actions this user may take (cancel / send draft / approve / reject).
class AbsenceDetailScreen extends StatefulWidget {
  const AbsenceDetailScreen({super.key, required this.id});
  final String id;
  @override
  State<AbsenceDetailScreen> createState() => _AbsenceDetailScreenState();
}

class _AbsenceDetailScreenState extends State<AbsenceDetailScreen> {
  final _view = GlobalKey<RemoteViewState>();
  bool _busy = false;

  Future<void> _act(Future<void> Function() action, String okMessage) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) showOk(context, okMessage);
    } on ApiError catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
      await _view.currentState?.reload();
    }
  }

  Future<void> _approve(Map<String, dynamic> r) async {
    final l = context.l;
    final note = await askText(context, title: l.approveConfirm, label: l.noteOptional);
    if (note == null) return;
    await _act(() => context.services.api.post('/absence-requests/${widget.id}/approve', data: {
          if (note.isNotEmpty) 'note': note,
          if (r['version'] != null) 'version': toInt(r['version']),
        }), l.decisionSaved);
  }

  Future<void> _reject(Map<String, dynamic> r) async {
    final l = context.l;
    final note = await askText(context, title: l.reject, label: l.rejectReason, required: true);
    if (note == null || note.isEmpty) return;
    await _act(() => context.services.api.post('/absence-requests/${widget.id}/reject', data: {
          'note': note,
          if (r['version'] != null) 'version': toInt(r['version']),
        }), l.decisionSaved);
  }

  Future<void> _cancel() async {
    final l = context.l;
    if (!await confirm(context, l.cancelRequestConfirm, okLabel: l.cancelRequest, destructive: true)) return;
    if (!mounted) return;
    await _act(() => context.services.api.post('/absence-requests/${widget.id}/cancel'), l.requestCancelled);
  }

  Future<void> _submitDraft() async {
    final l = context.l;
    await _act(() => context.services.api.post('/absence-requests/${widget.id}/submit'), l.requestSubmitted);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    return Scaffold(
      appBar: AppBar(title: Text(l.absenceRequests)),
      body: RemoteView(
        key: _view,
        cacheKey: 'absence.${widget.id}',
        load: () => context.services.api.get('/absence-requests/${widget.id}'),
        isEmpty: (_) => false,
        builder: (context, data, reload) {
          final r = asMap(data);
          final status = str(r['status']);
          final today = dateOnly(DateTime.now());
          final date = parseApiDate(str(r['absence_date']));
          // the server lets the submitter or a verified parent of the student cancel
          final mine = r['submitted_by'] == me.id ||
              (me.isParent && context.read<Session>().children.any((c) => c.id == r['student_user_id']));
          final canCancel = mine &&
              (['draft', 'pending', 'needs_admin_review'].contains(status) || (status == 'approved' && date != null && date.isAfter(today)));
          final canReview = r['can_review'] == true;
          final t = Theme.of(context);
          final events = asList(r['events']);
          return ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 120), children: [
            Row(children: [
              StatusChip(label: l.absStatus(status), color: absenceStatusColor(status), icon: absenceStatusIcon(status)),
              const SizedBox(width: 8),
              if (r['kind'] == 'emergency') StatusChip(label: l.emergencyBadge, color: Colors.red.shade700, icon: Icons.warning_amber_rounded),
            ]),
            const SizedBox(height: 12),
            Text(str(r['student_name']), style: t.textTheme.headlineSmall),
            Text([str(r['section_name']), str(r['institution_name'])].where((e) => e.isNotEmpty).join(' • ')),
            const Divider(height: 28),
            _row(Icons.event, l.absenceDate, displayApiDate(r['absence_date'], l.localeName)),
            if (r['scope'] == 'lecture')
              _row(Icons.class_outlined, l.specificLecture,
                  '${str(r['subject_name'])} • ${formatTimeOfDay(r['period_starts_at'])}${r['professor_name'] != null ? ' • ${r['professor_name']}' : ''}')
            else
              _row(Icons.wb_sunny_outlined, l.scopeLabel, l.fullDay),
            _row(Icons.help_outline, l.reasonLabel, l.reasonName(str(r['reason']))),
            if (str(r['details']).isNotEmpty) _row(Icons.notes, l.explanationLabel, str(r['details'])),
            _row(Icons.person_outline, l.submittedBy(str(r['submitted_by_name'])), displayTimestamp(r['submitted_at'] ?? r['created_at'], l.localeName)),
            if (r['decision_note'] != null || r['decided_by_name'] != null)
              Card(
                color: absenceStatusColor(status).withValues(alpha: 0.08),
                margin: const EdgeInsets.symmetric(vertical: 12),
                child: ListTile(
                  leading: Icon(absenceStatusIcon(status), color: absenceStatusColor(status)),
                  title: Text(l.decisionNote),
                  subtitle: Text([
                    if (r['decision_note'] != null) str(r['decision_note']),
                    if (r['decided_by_name'] != null) '${l.decidedBy(str(r['decided_by_name']))} • ${displayTimestamp(r['decided_at'], l.localeName)}',
                  ].join('\n')),
                ),
              ),
            if (asList(r['attachments']).isNotEmpty) ...[
              SectionTitle(l.attachments),
              Card(child: AttachmentList(files: asList(r['attachments']))),
            ],
            if (events.isNotEmpty) ...[
              SectionTitle(l.history),
              for (final (i, e) in events.indexed)
                IntrinsicHeight(
                  child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    SizedBox(
                      width: 28,
                      child: Column(children: [
                        Icon(Icons.circle, size: 12, color: absenceStatusColor(str(e['to_status']))),
                        if (i < events.length - 1) Expanded(child: VerticalDivider(width: 2, thickness: 2, color: t.dividerColor)),
                      ]),
                    ),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(l.eventAction(str(e['action'])), style: const TextStyle(fontWeight: FontWeight.w600)),
                          Text('${str(e['actor_name'])} • ${displayTimestamp(e['created_at'], l.localeName)}', style: t.textTheme.bodySmall),
                          if (e['note'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(str(e['note']))),
                        ]),
                      ),
                    ),
                  ]),
                ),
            ],
            const SizedBox(height: 16),
            if (_busy) const Center(child: CircularProgressIndicator()),
            if (!_busy && canReview)
              Row(children: [
                Expanded(
                  child: FilledButton.icon(
                    key: const Key('approve'),
                    style: FilledButton.styleFrom(backgroundColor: Colors.green.shade700, minimumSize: const Size.fromHeight(48)),
                    onPressed: () => _approve(r),
                    icon: const Icon(Icons.check),
                    label: Text(l.approve),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FilledButton.icon(
                    key: const Key('reject'),
                    style: FilledButton.styleFrom(backgroundColor: Colors.red.shade700, minimumSize: const Size.fromHeight(48)),
                    onPressed: () => _reject(r),
                    icon: const Icon(Icons.close),
                    label: Text(l.reject),
                  ),
                ),
              ]),
            if (!_busy && status == 'draft' && r['submitted_by'] == me.id) ...[
              const SizedBox(height: 12),
              FilledButton.icon(onPressed: _submitDraft, icon: const Icon(Icons.send), label: Text(l.sendDraft)),
            ],
            if (!_busy && canCancel) ...[
              const SizedBox(height: 12),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(foregroundColor: t.colorScheme.error),
                onPressed: _cancel,
                icon: const Icon(Icons.block),
                label: Text(l.cancelRequest),
              ),
            ],
          ]);
        },
      ),
    );
  }

  Widget _row(IconData icon, String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 20, color: Theme.of(context).colorScheme.primary),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: Theme.of(context).textTheme.labelMedium),
              Text(value, style: Theme.of(context).textTheme.bodyLarge),
            ]),
          ),
        ]),
      );
}
