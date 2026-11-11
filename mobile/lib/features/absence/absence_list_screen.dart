import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import 'absence_draft.dart';

/// One absence request row.
class AbsenceTile extends StatelessWidget {
  const AbsenceTile({super.key, required this.r, this.showStudent = true, this.onTap});
  final Map<String, dynamic> r;
  final bool showStudent;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final status = str(r['status']);
    final lecture = r['scope'] == 'lecture';
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      child: ListTile(
        onTap: onTap ?? () => context.push('/absence/${r['id']}'),
        leading: CircleAvatar(
          backgroundColor: absenceStatusColor(status).withValues(alpha: 0.15),
          child: Icon(absenceStatusIcon(status), color: absenceStatusColor(status)),
        ),
        title: Text(showStudent ? str(r['student_name']) : displayApiDate(r['absence_date'], l.localeName)),
        subtitle: Text([
          if (showStudent) displayApiDate(r['absence_date'], l.localeName),
          l.reasonName(str(r['reason'])),
          if (lecture && r['subject_name'] != null) '${r['subject_name']} ${formatTimeOfDay(r['period_starts_at'])}',
          if (showStudent && r['section_name'] != null) str(r['section_name']),
        ].join(' • ')),
        trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
          StatusChip(label: l.absStatus(status), color: absenceStatusColor(status)),
          if (r['kind'] == 'emergency') ...[
            const SizedBox(height: 4),
            StatusChip(label: l.emergencyBadge, color: Colors.red.shade700, icon: Icons.warning_amber_rounded),
          ],
        ]),
      ),
    );
  }
}

/// "My requests" for parents / students: all requests of the selected child (or self),
/// plus any request still waiting on this device to be sent.
class MyAbsencesScreen extends StatelessWidget {
  const MyAbsencesScreen({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final inst = me.institution!;
    final body = !me.canRequestAbsence
        ? MessageView(icon: Icons.info_outline, text: l.studentsCannotSubmit)
        : StudentScope(builder: (context, studentId) => _MyList(studentId: studentId));
    final fab = !me.canRequestAbsence
        ? null
        : Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
            if (inst.allowEmergencyAbsence) ...[
              FloatingActionButton.extended(
                heroTag: 'emergency',
                backgroundColor: Colors.red.shade50,
                foregroundColor: Colors.red.shade800,
                onPressed: () => context.push('/absence/new?kind=emergency'),
                icon: const Icon(Icons.warning_amber_rounded),
                label: Text(l.emergencyAbsence),
              ),
              const SizedBox(height: 12),
            ],
            FloatingActionButton.extended(
              heroTag: 'advance',
              key: const Key('new-absence'),
              onPressed: () => context.push('/absence/new'),
              icon: const Icon(Icons.add),
              label: Text(l.newAbsenceRequest),
            ),
          ]);
    if (embedded) return Scaffold(body: body, floatingActionButton: fab);
    return Scaffold(appBar: AppBar(title: Text(l.absenceRequests)), body: body, floatingActionButton: fab);
  }
}

class _MyList extends StatelessWidget {
  const _MyList({required this.studentId});
  final String studentId;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final s = context.services;
    final me = context.read<Session>().me!;
    final local = [
      for (final k in ['advance', 'emergency'])
        if (s.store.readDraft('absence.$k') case final d? when !AbsenceDraft.fromJson(d).isEmpty) (k, AbsenceDraft.fromJson(d)),
    ];
    return RemoteView(
      cacheKey: 'absences.$studentId',
      load: () => s.api.get('/absence-requests', query: {if (me.isParent) 'student_id': studentId}),
      isEmpty: (d) => (d as List).isEmpty && local.isEmpty,
      emptyText: l.noRequests,
      emptyIcon: Icons.event_busy_outlined,
      builder: (context, data, reload) {
        final rows = asList(data);
        return ListView(padding: const EdgeInsets.only(top: 8, bottom: 160), children: [
          for (final (kind, d) in local)
            Card(
              margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              color: Theme.of(context).colorScheme.tertiaryContainer,
              child: ListTile(
                leading: const Icon(Icons.phone_android),
                title: Text(kind == 'emergency' ? l.emergencyTitle : l.newAbsenceRequest),
                subtitle: Text([
                  if (d.date != null) formatDate(d.date!, l.localeName),
                  if (d.reason != null) l.reasonName(d.reason!),
                  l.keptOnDevice,
                ].join(' • ')),
                trailing: StatusChip(label: l.absStatus('draft'), color: absenceStatusColor('draft')),
                onTap: () async {
                  await context.push(kind == 'emergency' ? '/absence/new?kind=emergency' : '/absence/new');
                  await reload();
                },
              ),
            ),
          for (final r in rows)
            AbsenceTile(
              r: r,
              showStudent: false,
              onTap: () async {
                await context.push('/absence/${r['id']}');
                await reload();
              },
            ),
        ]);
      },
    );
  }
}

/// Requests to review (teachers: their classes; admins: all) with an open / all filter.
class AbsenceReviewListScreen extends StatefulWidget {
  const AbsenceReviewListScreen({super.key, this.embedded = false});
  final bool embedded;
  @override
  State<AbsenceReviewListScreen> createState() => _AbsenceReviewListScreenState();
}

class _AbsenceReviewListScreenState extends State<AbsenceReviewListScreen> {
  bool _openOnly = true;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final s = context.services;
    final body = Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
        child: SegmentedButton<bool>(
          segments: [ButtonSegment(value: true, label: Text(l.filterOpen)), ButtonSegment(value: false, label: Text(l.filterAll))],
          selected: {_openOnly},
          onSelectionChanged: (v) => setState(() => _openOnly = v.first),
        ),
      ),
      Expanded(
        child: RemoteView(
          key: ValueKey(_openOnly),
          cacheKey: 'reviews.$_openOnly',
          load: () => s.api.get('/absence-requests', query: {if (_openOnly) 'status': 'pending,needs_admin_review'}),
          emptyText: l.noRequests,
          emptyIcon: Icons.task_alt,
          builder: (context, data, reload) => ListView(padding: const EdgeInsets.only(top: 8, bottom: 24), children: [
            for (final r in asList(data))
              AbsenceTile(
                r: r,
                onTap: () async {
                  await context.push('/absence/${r['id']}');
                  await reload();
                },
              ),
          ]),
        ),
      ),
    ]);
    if (widget.embedded) return body;
    return Scaffold(appBar: AppBar(title: Text(l.pendingReviews)), body: body);
  }
}
