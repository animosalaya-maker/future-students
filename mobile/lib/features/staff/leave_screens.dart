import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/dates.dart';
import '../../core/files.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import 'leave_draft.dart';

Color leaveStatusColor(String s) => switch (s) {
      'approved' => Colors.green.shade700,
      'rejected' => Colors.red.shade700,
      'cancelled' => Colors.grey.shade600,
      _ => Colors.orange.shade800, // pending
    };

String leaveIssueText(AppLocalizations l, LeaveIssue i) => switch (i) {
      LeaveIssue.noKind => l.fieldRequired,
      LeaveIssue.noStart => l.fieldRequired,
      LeaveIssue.endBeforeStart => l.errEndBeforeStart,
      LeaveIssue.inPast => l.errLeaveInPast,
      LeaveIssue.spansYears => l.errLeaveSpansYears,
      LeaveIssue.insufficientBalance => l.errInsufficientLeave,
      LeaveIssue.reasonTooLong => l.errTextTooLong,
    };

Widget _leaveTile(BuildContext context, Map<String, dynamic> r, {Widget? trailing, bool showName = false}) {
  final l = context.l;
  final st = str(r['status']);
  return Card(
    child: ListTile(
      title: Text(showName ? '${str(r['user_name'])} — ${l.leaveKind(str(r['kind']))}' : l.leaveKind(str(r['kind']))),
      subtitle: Text([
        '${displayApiDate(r['starts_on'], l.localeName)} → ${displayApiDate(r['ends_on'], l.localeName)} (${l.daysCount(toInt(r['days']) ?? 0)})',
        if (showName && r['job_title'] != null) str(r['job_title']),
        str(r['reason']),
        if (r['decision_note'] != null) '${l.note}: ${r['decision_note']}',
      ].where((e) => e.isNotEmpty).join('\n')),
      isThreeLine: true,
      trailing: trailing ?? StatusChip(label: l.leaveStatus(st), color: leaveStatusColor(st)),
    ),
  );
}

/// "طلب إجازة": balance + my requests; FAB opens the form.
class MyLeavesScreen extends StatefulWidget {
  const MyLeavesScreen({super.key});
  @override
  State<MyLeavesScreen> createState() => _MyLeavesScreenState();
}

class _MyLeavesScreenState extends State<MyLeavesScreen> {
  final _view = GlobalKey<RemoteViewState>();

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.myLeaves)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          final sent = await context.push<bool>('/leave/new');
          if (sent == true) await _view.currentState?.reload();
        },
        icon: const Icon(Icons.add),
        label: Text(l.requestLeave),
      ),
      body: RemoteView(
        key: _view,
        cacheKey: 'leaves.mine',
        load: () async {
          final api = context.services.api;
          final r = await Future.wait([api.get('/staff/leave-balance'), api.get('/staff/leaves')]);
          return {'balance': r[0], 'leaves': r[1]};
        },
        isEmpty: (_) => false,
        builder: (context, data, reload) {
          final d = asMap(data);
          final b = asMap(d['balance']);
          final t = Theme.of(context);
          return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 96), children: [
            Card(
              key: const Key('leave-balance'),
              color: t.colorScheme.primaryContainer,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(l.annualLeaveBalance(toInt(b['year']) ?? DateTime.now().year), style: t.textTheme.titleMedium),
                  const SizedBox(height: 4),
                  Text(l.daysCount(toInt(b['available']) ?? 0), style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
                  Text([
                    '${l.leaveAllowance}: ${toInt(b['allowance']) ?? 0}',
                    '${l.leaveUsed}: ${toInt(b['used']) ?? 0}',
                    '${l.leavePending}: ${toInt(b['pending']) ?? 0}',
                  ].join(' • ')),
                ]),
              ),
            ),
            if (asList(d['leaves']).isEmpty) MessageView(icon: Icons.beach_access_outlined, text: l.noLeaves),
            for (final r in asList(d['leaves']))
              _leaveTile(
                context,
                r,
                trailing: r['status'] == 'pending'
                    ? Column(mainAxisSize: MainAxisSize.min, children: [
                        StatusChip(label: l.leaveStatus('pending'), color: leaveStatusColor('pending')),
                        SizedBox(
                          height: 28,
                          child: TextButton(
                            style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 6), visualDensity: VisualDensity.compact),
                            onPressed: () async {
                              if (!await confirm(context, l.cancelLeaveQ, destructive: true)) return;
                              if (!context.mounted) return;
                              try {
                                await context.services.api.post('/staff/leaves/${r['id']}/cancel');
                                await reload();
                              } catch (e) {
                                if (context.mounted) showError(context, e);
                              }
                            },
                            child: Text(l.cancel),
                          ),
                        ),
                      ])
                    : null,
              ),
          ]);
        },
      ),
    );
  }
}

/// Leave request form (kind, dates, reason, optional attachment).
class LeaveFormScreen extends StatefulWidget {
  const LeaveFormScreen({super.key});
  @override
  State<LeaveFormScreen> createState() => _LeaveFormScreenState();
}

class _LeaveFormScreenState extends State<LeaveFormScreen> {
  final _d = LeaveDraft();
  final _reason = TextEditingController();
  List<LocalAttachment> _files = [];
  int? _available;
  bool _tried = false;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    final c = context.services.store.readCache('leaves.mine');
    _available = toInt(asMap(asMap(c?.data)['balance'])['available']);
    context.services.api.get('/staff/leave-balance').then((b) {
      if (mounted) setState(() => _available = toInt(asMap(b)['available']));
    }).catchError((_) {});
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pick(bool start) async {
    final today = dateOnly(DateTime.now());
    final init = (start ? _d.startsOn : _d.effectiveEnd) ?? today;
    final p = await showDatePicker(context: context, firstDate: today.subtract(const Duration(days: 60)), lastDate: today.add(const Duration(days: 400)), initialDate: init);
    if (p == null) return;
    setState(() => start ? _d.startsOn = p : _d.endsOn = p);
  }

  Future<void> _submit() async {
    _d.reason = _reason.text;
    setState(() => _tried = true);
    if (_d.validate(today: DateTime.now(), available: _available).isNotEmpty) return;
    setState(() => _sending = true);
    final s = context.services;
    final l = context.l;
    try {
      final ids = _files.isEmpty ? const <String>[] : await s.files.uploadAll(_files, sensitive: _d.kind == 'sick');
      await s.api.post('/staff/leaves', data: _d.toPayload(fileIds: ids));
      if (!mounted) return;
      showOk(context, l.leaveSent);
      context.pop(true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final issues = _tried ? _d.validate(today: DateTime.now(), available: _available) : const <LeaveIssue>[];
    String? err(List<LeaveIssue> list) {
      for (final i in list) {
        if (issues.contains(i)) return leaveIssueText(l, i);
      }
      return null;
    }

    Widget dateField(Key key, String label, DateTime? v, String? e, VoidCallback onTap) => InkWell(
          key: key,
          onTap: onTap,
          child: InputDecorator(
            decoration: InputDecoration(labelText: label, border: const OutlineInputBorder(), errorText: e, errorMaxLines: 3, suffixIcon: const Icon(Icons.calendar_today, size: 18)),
            child: Text(v == null ? '' : formatShortDate(v, l.localeName)),
          ),
        );

    return Scaffold(
      appBar: AppBar(title: Text(l.requestLeave)),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final k in leaveKinds) ChoiceChip(label: Text(l.leaveKind(k)), selected: _d.kind == k, onSelected: (_) => setState(() => _d.kind = k)),
        ]),
        if (_d.kind == 'annual' && _available != null)
          Padding(padding: const EdgeInsets.only(top: 8), child: Text(l.leaveAvailable(_available!), style: Theme.of(context).textTheme.bodySmall)),
        const SizedBox(height: 16),
        Row(children: [
          Expanded(child: dateField(const Key('leave-from'), l.fromDate, _d.startsOn, err([LeaveIssue.noStart, LeaveIssue.inPast]), () => _pick(true))),
          const SizedBox(width: 12),
          Expanded(
            child: dateField(const Key('leave-to'), l.toDate, _d.effectiveEnd,
                err([LeaveIssue.endBeforeStart, LeaveIssue.spansYears, LeaveIssue.insufficientBalance]), () => _pick(false)),
          ),
        ]),
        if (_d.days > 0) Padding(padding: const EdgeInsets.only(top: 8), child: Text(l.daysCount(_d.days))),
        const SizedBox(height: 16),
        TextField(
          controller: _reason,
          maxLines: 3,
          maxLength: 2000,
          decoration: InputDecoration(labelText: '${l.reasonLabel} (${l.optional})', border: const OutlineInputBorder()),
        ),
        Text(l.attachments, style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        AttachmentPicker(items: _files, enabled: !_sending, onChanged: (v) => setState(() => _files = v)),
        const SizedBox(height: 24),
        FilledButton.icon(
          key: const Key('leave-submit'),
          onPressed: _sending ? null : _submit,
          icon: _sending ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send),
          label: Text(l.submit),
        ),
      ]),
    );
  }
}

/// Principal / vice: pending leave requests to approve or reject (`staff.manage`).
class LeaveReviewScreen extends StatelessWidget {
  const LeaveReviewScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.leaveRequests)),
      body: RemoteView(
        cacheKey: 'leaves.pending',
        load: () => context.services.api.get('/staff/leaves', query: {'status': 'pending'}),
        emptyText: l.noPendingLeaves,
        emptyIcon: Icons.beach_access_outlined,
        builder: (context, data, reload) {
          Future<void> decide(Map<String, dynamic> r, bool approve) async {
            String? note;
            if (approve) {
              if (!await confirm(context, l.approveLeaveQ(str(r['user_name'])), okLabel: l.approve)) return;
            } else {
              note = await askText(context, title: l.reject, label: l.rejectionNote, required: true);
              if (note == null) return;
            }
            if (!context.mounted) return;
            try {
              await context.services.api.post('/staff/leaves/${r['id']}/${approve ? 'approve' : 'reject'}', data: {'note': ?note});
              if (context.mounted) showOk(context, approve ? l.leaveApproved : l.leaveRejected);
              await reload();
            } catch (e) {
              if (context.mounted) showError(context, e);
            }
          }

          return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
            for (final r in asList(data)) ...[
              _leaveTile(context, r, showName: true),
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                  OutlinedButton(onPressed: () => decide(r, false), child: Text(l.reject)),
                  const SizedBox(width: 8),
                  FilledButton(onPressed: () => decide(r, true), child: Text(l.approve)),
                ]),
              ),
            ],
          ]);
        },
      ),
    );
  }
}
