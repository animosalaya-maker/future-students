import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import '../absence/absence_list_screen.dart';
import '../admin/overview_screen.dart';
import '../announcements/announcement_screens.dart';
import '../exams/exam_screens.dart';
import '../homework/homework_screens.dart';
import '../messages/message_screens.dart';
import '../teacher/classes_screen.dart';
import '../timetable/timetable_screen.dart';

class _Tab {
  const _Tab(this.label, this.icon, this.body);
  final String label;
  final IconData icon;
  final Widget body;
}

/// One app for everyone: tabs and home content depend on the user's roles.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  List<_Tab> _tabs(AppLocalizations l, Me me) {
    final more = _Tab(l.navMore, Icons.menu, const _MoreTab());
    if (me.isAdmin) {
      return [
        _Tab(l.navOverview, Icons.dashboard_outlined, const OverviewScreen()),
        _Tab(l.navReviews, Icons.event_busy_outlined, const AbsenceReviewListScreen(embedded: true)),
        _Tab(l.announcements, Icons.campaign_outlined, const AnnouncementsScreen(embedded: true)),
        _Tab(l.navMessages, Icons.forum_outlined, const ConversationsScreen(embedded: true)),
        more,
      ];
    }
    if (me.isTeacher) {
      return [
        _Tab(l.navHome, Icons.home_outlined, const _TeacherHome()),
        _Tab(l.navClasses, Icons.class_outlined, const ClassesScreen()),
        _Tab(l.navReviews, Icons.event_busy_outlined, const AbsenceReviewListScreen(embedded: true)),
        if (me.canMessage) _Tab(l.navMessages, Icons.forum_outlined, const ConversationsScreen(embedded: true)),
        more,
      ];
    }
    if (me.isParent) {
      return [
        _Tab(l.navHome, Icons.home_outlined, const _StudentHome()),
        _Tab(l.navHomework, Icons.menu_book_outlined, const HomeworkListScreen(embedded: true)),
        _Tab(l.navAbsence, Icons.event_busy_outlined, const MyAbsencesScreen(embedded: true)),
        _Tab(l.navMessages, Icons.forum_outlined, const ConversationsScreen(embedded: true)),
        more,
      ];
    }
    if (me.isStudent) {
      return [
        _Tab(l.navHome, Icons.home_outlined, const _StudentHome()),
        _Tab(l.navHomework, Icons.menu_book_outlined, const HomeworkListScreen(embedded: true)),
        _Tab(l.exams, Icons.quiz_outlined, const ExamsListScreen(embedded: true)),
        if (me.canRequestAbsence) _Tab(l.navAbsence, Icons.event_busy_outlined, const MyAbsencesScreen(embedded: true)) else _Tab(l.navTimetable, Icons.calendar_month, const TimetableScreen(embedded: true)),
        more,
      ];
    }
    // supervisor / staff
    return [
      _Tab(l.announcements, Icons.campaign_outlined, const AnnouncementsScreen(embedded: true)),
      if (me.canMessage) _Tab(l.navMessages, Icons.forum_outlined, const ConversationsScreen(embedded: true)),
      more,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final session = context.watch<Session>();
    final me = session.me;
    if (me == null) return const Scaffold(body: LoadingView());
    final tabs = _tabs(l, me);
    if (_index >= tabs.length) _index = 0;
    return Scaffold(
      appBar: AppBar(
        title: Text(_index == 0 ? (me.institution?.name ?? l.appTitle) : tabs[_index].label),
        actions: [
          IconButton(
            tooltip: l.notifications,
            onPressed: () => context.push('/notifications'),
            icon: Badge(isLabelVisible: session.unread > 0, label: Text('${session.unread}'), child: const Icon(Icons.notifications_outlined)),
          ),
        ],
      ),
      body: IndexedStack(index: _index, children: [for (final t in tabs) t.body]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: [for (final t in tabs) NavigationDestination(icon: Icon(t.icon), label: t.label)],
      ),
    );
  }
}

class _Action {
  const _Action(this.label, this.icon, this.route, [this.color]);
  final String label;
  final IconData icon;
  final String route;
  final Color? color;
}

class _ActionGrid extends StatelessWidget {
  const _ActionGrid(this.actions);
  final List<_Action> actions;
  @override
  Widget build(BuildContext context) => GridView.count(
        crossAxisCount: MediaQuery.sizeOf(context).width > 600 ? 6 : 3,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 12),
        childAspectRatio: 1.05,
        children: [
          for (final a in actions)
            Card(
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () => context.push(a.route),
                child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Icon(a.icon, size: 30, color: a.color ?? Theme.of(context).colorScheme.primary),
                  const SizedBox(height: 6),
                  Text(a.label, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12)),
                ]),
              ),
            ),
        ],
      );
}

/// Parent & student home: child switcher, today's timetable, shortcuts.
class _StudentHome extends StatelessWidget {
  const _StudentHome();
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final session = context.watch<Session>();
    final me = session.me!;
    final sid = session.viewedStudentId;
    final inst = me.institution;
    if (me.isParent && sid == null) return MessageView(icon: Icons.family_restroom, text: l.noChildren);
    final actions = [
      _Action(l.timetable, Icons.calendar_month, '/timetable'),
      _Action(l.grades, Icons.grade_outlined, '/grades'),
      _Action(l.attendance, Icons.fact_check_outlined, '/attendance'),
      if (me.canRequestAbsence) _Action(l.newAbsenceRequest, Icons.event_busy, '/absence/new'),
      if (me.canRequestAbsence && (inst?.allowEmergencyAbsence ?? false)) _Action(l.emergencyAbsence, Icons.warning_amber_rounded, '/absence/new?kind=emergency', Colors.red.shade700),
      if (me.canRequestAbsence) _Action(l.absenceRequests, Icons.list_alt, '/absence'),
      _Action(l.announcements, Icons.campaign_outlined, '/announcements'),
      if (me.isStudent) _Action(l.exams, Icons.quiz_outlined, '/exams'),
    ];
    return RefreshIndicator(
      onRefresh: () async {
        await session.refreshMe();
        await session.refreshUnread();
      },
      child: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 0), child: Text(l.hello(me.fullName), style: Theme.of(context).textTheme.titleLarge)),
        if (me.isParent) ...[const ChildSwitcher(), if (session.selectedChild != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(session.selectedChild!.sectionName))],
        if (me.isStudent && me.studentSectionName != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(me.studentSectionName!)),
        SectionTitle('${l.todaySchedule} — ${formatDate(DateTime.now(), l.localeName)}'),
        DayPeriods(key: ValueKey('today-$sid'), date: dateOnly(DateTime.now()), studentId: me.isParent ? sid : null, shrinkWrap: true),
        const SizedBox(height: 8),
        _ActionGrid(actions),
      ]),
    );
  }
}

/// Teacher / professor home: today's periods (tap → attendance for that period) and shortcuts.
class _TeacherHome extends StatelessWidget {
  const _TeacherHome();
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final session = context.watch<Session>();
    final me = session.me!;
    return RefreshIndicator(
      onRefresh: session.refreshUnread,
      child: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 16, 16, 0), child: Text(l.hello(me.fullName), style: Theme.of(context).textTheme.titleLarge)),
        SectionTitle('${l.todaySchedule} — ${formatDate(DateTime.now(), l.localeName)}'),
        DayPeriods(
          date: dateOnly(DateTime.now()),
          shrinkWrap: true,
          onTapPeriod: (p) => context.push('/attendance/take?section_id=${p['section_id']}&period_id=${p['id']}'),
        ),
        const SizedBox(height: 8),
        _ActionGrid([
          if (me.can('attendance.record')) _Action(l.takeAttendance, Icons.fact_check_outlined, '/attendance/take'),
          if (me.can('assignments.create')) _Action(l.newHomework, Icons.add_task, '/homework/new'),
          _Action(l.homework, Icons.menu_book_outlined, '/homework'),
          if (me.reviewsAbsences) _Action(l.pendingReviews, Icons.event_busy, '/reviews', Colors.orange.shade800),
          if (me.can('announcements.create')) _Action(l.newAnnouncement, Icons.campaign_outlined, '/announcements/new'),
          _Action(l.timetable, Icons.calendar_month, '/timetable'),
        ]),
      ]),
    );
  }
}

class _MoreTab extends StatelessWidget {
  const _MoreTab();
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final student = me.isParent || me.isStudent;
    Widget tile(IconData i, String t, String route) => ListTile(leading: Icon(i), title: Text(t), trailing: const Icon(Icons.chevron_right), onTap: () => context.push(route));
    return ListView(children: [
      if (student) tile(Icons.calendar_month, l.timetable, '/timetable'),
      if (student) tile(Icons.grade_outlined, l.grades, '/grades'),
      if (student) tile(Icons.fact_check_outlined, l.attendance, '/attendance'),
      if (me.isStudent) tile(Icons.quiz_outlined, l.exams, '/exams'),
      if (me.canRequestAbsence) tile(Icons.event_busy, l.absenceRequests, '/absence'),
      if (me.isTeacher) tile(Icons.menu_book_outlined, l.homework, '/homework'),
      if (me.isTeacher) tile(Icons.calendar_month, l.timetable, '/timetable'),
      if (me.isTeacher) tile(Icons.quiz_outlined, l.exams, '/exams'),
      if (me.isTeacher && me.can('attendance.record')) tile(Icons.fact_check_outlined, l.takeAttendance, '/attendance/take'),
      if (!me.isAdmin) tile(Icons.campaign_outlined, l.announcements, '/announcements'),
      if (me.canMessage && (me.isStudent || me.isStaffOnly)) tile(Icons.forum_outlined, l.messages, '/messages'),
      tile(Icons.notifications_outlined, l.notifications, '/notifications'),
      tile(Icons.settings_outlined, l.settings, '/settings'),
    ]);
  }
}
