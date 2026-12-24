import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'package:provider/provider.dart';

import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

/// Principal / president / vice: light overview (`GET /reports/overview`).
/// Full management stays in the web dashboard.
class OverviewScreen extends StatelessWidget {
  const OverviewScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    return RemoteView(
      cacheKey: 'overview',
      load: () => context.services.api.get('/reports/overview'),
      isEmpty: (_) => false,
      builder: (context, data, reload) {
        final d = asMap(data);
        final att = asMap(d['attendance_today']);
        final t = Theme.of(context);
        Widget stat(String label, Object? v, IconData icon, {VoidCallback? onTap, Color? color}) => Card(
              child: InkWell(
                onTap: onTap,
                borderRadius: BorderRadius.circular(12),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Icon(icon, color: color ?? t.colorScheme.primary),
                    const Spacer(),
                    Text('${toInt(v) ?? 0}', style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold, color: color)),
                    Flexible(child: Text(label, maxLines: 2, overflow: TextOverflow.ellipsis)),
                  ]),
                ),
              ),
            );
        final rate = toDouble(att['rate']);
        return ListView(padding: const EdgeInsets.all(12), children: [
          Card(
            color: t.colorScheme.primaryContainer,
            child: ListTile(
              leading: const Icon(Icons.fact_check),
              title: Text(l.attendanceToday),
              subtitle: Text([
                '${l.attStatus('present')}: ${toInt(att['present']) ?? 0}',
                '${l.attStatus('late')}: ${toInt(att['late']) ?? 0}',
                '${l.attStatus('absent')}: ${toInt(att['absent']) ?? 0}',
                '${l.attStatus('excused')}: ${toInt(att['excused']) ?? 0}',
              ].join(' • ')),
              trailing: rate == null ? null : Text(l.attendanceRate(fmtNum(rate <= 1 ? rate * 100 : rate))),
            ),
          ),
          const SizedBox(height: 8),
          GridView.count(
            crossAxisCount: MediaQuery.sizeOf(context).width > 600 ? 4 : 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            childAspectRatio: 1.5,
            children: [
              stat(l.statPendingAbsences, d['pending_absence_requests'], Icons.event_busy, color: Colors.orange.shade800, onTap: () => context.push('/reviews')),
              stat(l.statPendingAccounts, d['pending_accounts'], Icons.person_add_alt),
              stat(l.statStudents, d['students'], Icons.school_outlined),
              stat(l.statTeachers, d['teachers'], Icons.co_present_outlined),
              stat(l.statParents, d['parents'], Icons.family_restroom),
              stat(l.statSections, d['sections'], Icons.groups_outlined),
              stat(l.statAssignments7d, d['assignments_7d'], Icons.menu_book_outlined),
              stat(l.statUpcomingExams, d['upcoming_exams'], Icons.quiz_outlined),
              stat(l.statReports, d['open_message_reports'], Icons.report_outlined),
            ],
          ),
          const SizedBox(height: 8),
          if (me.can('timetable.manage'))
            Card(
              child: ListTile(
                leading: const Icon(Icons.person_off_outlined),
                title: Text(l.teacherAbsenceNew),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/admin/teacher-absence'),
              ),
            ),
          if (me.can('staff.manage'))
            Card(
              child: ListTile(
                leading: const Icon(Icons.beach_access_outlined),
                title: Text(l.leaveRequests),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/leave/review'),
              ),
            ),
          if (me.can('timetable.manage') || me.can('monitoring.view'))
            Card(
              child: ListTile(
                leading: const Icon(Icons.swap_horiz),
                title: Text(l.substitutionsToday),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/admin/substitutions'),
              ),
            ),
          const SizedBox(height: 12),
          Card(child: ListTile(leading: const Icon(Icons.desktop_windows_outlined), title: Text(l.webDashboardHint))),
        ]);
      },
    );
  }
}
