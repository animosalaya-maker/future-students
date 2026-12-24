import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import 'owner_widgets.dart';
import 'platform_api.dart';

/// Tab indexes of the owner home (see `HomeShell`).
abstract final class OwnerTab {
  static const home = 0;
  static const applications = 1;
  static const teachers = 2;
  static const institutions = 3;
}

IconData _statIcon(String key) => switch (key) {
  'pending_applications' => Icons.inbox_outlined,
  'schools' => Icons.school_outlined,
  'universities' => Icons.account_balance_outlined,
  'teachers' => Icons.co_present_outlined,
  'students' => Icons.groups_outlined,
  'parents' => Icons.family_restroom,
  'active_today' || 'active_7d' => Icons.insights_outlined,
  'pending_users' => Icons.person_add_alt,
  'suspended_institutions' => Icons.block,
  'revenue_this_month' || 'revenue_total' => Icons.payments_outlined,
  'active_subscriptions' || 'subscriptions_ending_30d' => Icons.card_membership_outlined,
  'open_errors' => Icons.bug_report_outlined,
  _ => Icons.analytics_outlined,
};

/// "لوحتي": everything that concerns the platform owner (`GET /platform/overview`).
class OwnerDashboard extends StatelessWidget {
  const OwnerDashboard({super.key, this.onOpenTab});

  /// Switches the owner home to another tab (applications, teachers, institutions).
  final void Function(int tab)? onOpenTab;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    return RemoteView(
      cacheKey: 'platform.overview',
      load: () async => (await platformApi(context).overview()).raw,
      isEmpty: (_) => false,
      builder: (context, data, reload) {
        final o = PlatformOverview(asMap(data));
        final t = Theme.of(context);
        final lang = l.localeName;
        final pending = o.pendingCount;
        int? tabFor(String key) => switch (key) {
          'pending_applications' => OwnerTab.applications,
          'teachers' => OwnerTab.teachers,
          'schools' || 'universities' || 'suspended_institutions' => OwnerTab.institutions,
          _ => null,
        };
        Color? colorFor(OwnerStat s) => switch (s.key) {
          'pending_applications' || 'subscriptions_ending_30d' || 'pending_users' => s.value > 0 ? Colors.orange.shade800 : null,
          'open_errors' || 'suspended_institutions' => s.value > 0 ? t.colorScheme.error : null,
          'revenue_this_month' || 'revenue_total' || 'active_today' => Colors.green.shade700,
          _ => null,
        };
        final months = o.months;
        final maxUsers = months.fold<int>(1, (m, x) => (toInt(x['new_users']) ?? 0) > m ? toInt(x['new_users'])! : m);
        return ListView(
          key: const Key('owner-dashboard'),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
              child: Text(l.hello(me.fullName), style: t.textTheme.titleLarge),
            ),
            if (pending > 0)
              Card(
                key: const Key('owner-pending-banner'),
                margin: const EdgeInsets.fromLTRB(12, 8, 12, 4),
                color: Colors.orange.withValues(alpha: 0.12),
                child: ListTile(
                  leading: Badge(
                    label: Text('$pending'),
                    child: Icon(Icons.inbox_outlined, color: Colors.orange.shade800),
                  ),
                  title: Text(l.ownPendingBanner(pending)),
                  subtitle: Text(o.pendingApplications.map((a) => str(a['name'])).where((n) => n.isNotEmpty).take(3).join('، ')),
                  trailing: TextButton(onPressed: () => onOpenTab?.call(OwnerTab.applications), child: Text(l.ownReviewNow)),
                ),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: StatGrid(
                children: [
                  for (final s in o.stats)
                    StatTile(
                      key: Key('stat-${s.key}'),
                      label: l.ownStat(s.key),
                      value: s.key.startsWith('revenue') ? fmtMoney(s.value, lang) : fmtCount(s.value, lang),
                      icon: _statIcon(s.key),
                      color: colorFor(s),
                      onTap: tabFor(s.key) == null || onOpenTab == null ? null : () => onOpenTab!(tabFor(s.key)!),
                    ),
                ],
              ),
            ),
            if (months.isNotEmpty) ...[
              SectionTitle(l.ownGrowth),
              Card(
                margin: const EdgeInsets.symmetric(horizontal: 12),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    children: [
                      for (final m in months)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 3),
                          child: Row(
                            children: [
                              SizedBox(
                                width: 64,
                                child: Text(str(m['month']), textDirection: TextDirection.ltr, style: t.textTheme.bodySmall),
                              ),
                              Expanded(
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(4),
                                  child: LinearProgressIndicator(value: (toInt(m['new_users']) ?? 0) / maxUsers, minHeight: 10),
                                ),
                              ),
                              SizedBox(width: 48, child: Text(fmtCount(toInt(m['new_users']) ?? 0, lang), textAlign: TextAlign.end)),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
            if (o.institutions.isNotEmpty) ...[
              SectionTitle(l.ownTopInstitutions),
              for (final i in o.institutions.take(10).map(PlatformInstitution.new))
                Card(
                  margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 3),
                  child: ListTile(
                    leading: Icon(i.isUniversity ? Icons.account_balance_outlined : Icons.school_outlined),
                    title: Text(i.name),
                    subtitle: Text(l.ownInstitutionCounts(toInt(i.raw['students']) ?? 0, toInt(i.raw['teachers']) ?? 0, toInt(i.raw['active_7d']) ?? 0)),
                    trailing: i.displayStatus == 'active' ? null : InstitutionStatusChip(i),
                    onTap: () => context.push(i.isPending ? '/platform/applications/${i.id}' : '/platform/institutions/${i.id}'),
                  ),
                ),
            ],
            if (o.recentActivity.isNotEmpty) ...[
              SectionTitle(l.ownRecentActivity),
              Card(
                margin: const EdgeInsets.symmetric(horizontal: 12),
                child: Column(
                  children: [
                    for (final a in o.recentActivity.take(10))
                      ListTile(
                        dense: true,
                        title: Text(
                          str(a['action']),
                          textDirection: TextDirection.ltr,
                          style: const TextStyle(fontFamily: 'monospace'),
                        ),
                        subtitle: Text([str(a['actor_name']), str(a['institution_name']), whenText(l, a['created_at'])].where((s) => s.isNotEmpty).join(' • ')),
                      ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 12),
            Card(
              margin: const EdgeInsets.symmetric(horizontal: 12),
              child: ListTile(leading: const Icon(Icons.desktop_windows_outlined), title: Text(l.ownWebHint)),
            ),
          ],
        );
      },
    );
  }
}

/// "المزيد" for the owner: notifications, settings, sign out.
class OwnerMoreTab extends StatelessWidget {
  const OwnerMoreTab({super.key});
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final session = context.watch<Session>();
    final err = Theme.of(context).colorScheme.error;
    return ListView(
      children: [
        ListTile(
          leading: const Icon(Icons.notifications_outlined),
          title: Text(l.notifications),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/notifications'),
        ),
        ListTile(
          leading: const Icon(Icons.settings_outlined),
          title: Text(l.settings),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push('/settings'),
        ),
        ListTile(leading: const Icon(Icons.desktop_windows_outlined), title: Text(l.ownWebHint)),
        ListTile(
          key: const Key('owner-logout'),
          leading: Icon(Icons.logout, color: err),
          title: Text(l.logout, style: TextStyle(color: err)),
          onTap: () async {
            if (await confirm(context, l.logoutConfirm, okLabel: l.logout, destructive: true)) await session.logout();
          },
        ),
      ],
    );
  }
}
