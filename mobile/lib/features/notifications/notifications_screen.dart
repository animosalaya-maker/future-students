import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

/// Notification types after which cached timetables are stale.
const timetableNotificationTypes = {'timetable_changed', 'substitution_assigned', 'substitution_class', 'substitution_cancelled'};

bool changesTimetable(Map<String, dynamic> data) => timetableNotificationTypes.contains(str(data['type']));

/// Where tapping a notification (in-app or push) leads, from the ids in its `data`.
String? routeForNotification(Map<String, dynamic> data) {
  final type = str(data['type']);
  // platform owner only (the router sends anybody else home)
  if (type == 'institution_application' && data['institution_id'] != null) return '/platform/applications/${data['institution_id']}';
  final sid = data['student_id'] == null ? '' : '?student_id=${data['student_id']}';
  if (type.startsWith('fee_')) return '/fees$sid';
  if (type.startsWith('bus_')) return '/bus$sid';
  if (type == 'library_reservation_ready') return '/library?tab=mine';
  if (type == 'leave_request_submitted') return '/leave/review';
  if (type == 'leave_request_decided') return '/leave';
  if (type == 'booking_decided') return '/bookings?tab=mine';
  if (data['absence_request_id'] != null) return '/absence/${data['absence_request_id']}';
  if (data['assignment_id'] != null) {
    return data['student_id'] != null ? '/homework/${data['assignment_id']}?student_id=${data['student_id']}' : '/homework/${data['assignment_id']}';
  }
  if (data['exam_id'] != null) return '/exams';
  if (data['announcement_id'] != null) return '/announcements';
  if (data['message_id'] != null && data['from'] != null) return '/messages/${data['from']}';
  if (type == 'substitution_cancelled') return '/substitutions/mine';
  if (type == 'substitution_assigned' || type == 'substitution_class' || type == 'timetable_changed') {
    final date = parseApiDate(data['date']?.toString());
    if (date != null) return '/timetable?date=${apiDate(date)}';
    return type == 'substitution_assigned' ? '/substitutions/mine' : '/timetable';
  }
  if (type == 'absence_recorded') return '/attendance';
  if (type == 'grade_published' || type == 'assignment_graded' || type == 'certificate_issued') return '/grades';
  return null;
}

IconData _iconFor(String type) {
  if (type.startsWith('absence')) return Icons.event_busy;
  if (type.startsWith('assignment') || type == 'submission_received') return Icons.menu_book;
  if (type.startsWith('exam')) return Icons.quiz;
  if (type.contains('message')) return Icons.chat_bubble_outline;
  if (type == 'announcement') return Icons.campaign;
  if (type == 'timetable_changed') return Icons.calendar_month;
  if (type.startsWith('substitution')) return Icons.swap_horiz;
  if (type.startsWith('fee_')) return Icons.receipt_long;
  if (type.startsWith('bus_')) return Icons.directions_bus;
  if (type.startsWith('library')) return Icons.local_library;
  if (type.startsWith('leave_')) return Icons.beach_access;
  if (type.startsWith('booking_')) return Icons.meeting_room;
  if (type == 'grade_published') return Icons.grade;
  if (type.startsWith('institution_')) return Icons.domain_add;
  return Icons.notifications;
}

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final _view = GlobalKey<RemoteViewState>();
  final List<Map<String, dynamic>> _older = [];
  bool _end = false;
  bool _loadingMore = false;

  Future<void> _more(List<Map<String, dynamic>> first) async {
    final all = [...first, ..._older];
    if (all.isEmpty || _loadingMore) return;
    setState(() => _loadingMore = true);
    try {
      final page = asList(await context.services.api.get('/notifications', query: {'before': all.last['created_at']}));
      setState(() {
        _older.addAll(page);
        _end = page.length < 50;
      });
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  Future<void> _open(Map<String, dynamic> n) async {
    final session = context.read<Session>();
    if (n['read_at'] == null) {
      n['read_at'] = DateTime.now().toIso8601String();
      session.setUnread(session.unread - 1);
      setState(() {});
      context.services.api.post('/notifications/${n['id']}/read').ignore();
    }
    final data = {...asMap(n['data']), 'type': n['type']};
    if (changesTimetable(data)) await session.timetableChanged();
    if (!mounted) return;
    final route = routeForNotification(data);
    if (route != null && mounted) context.push(route);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.notifications), actions: [
        IconButton(
          tooltip: l.markAllRead,
          icon: const Icon(Icons.done_all),
          onPressed: () async {
            try {
              await context.services.api.post('/notifications/read-all');
              if (!context.mounted) return;
              context.read<Session>().setUnread(0);
              _older.clear();
              await _view.currentState?.reload();
            } catch (e) {
              if (context.mounted) showError(context, e);
            }
          },
        ),
      ]),
      body: RemoteView(
        key: _view,
        cacheKey: 'notifications',
        load: () async {
          final session = context.read<Session>();
          final d = await context.services.api.get('/notifications');
          _older.clear();
          _end = asList(d).length < 50;
          session.refreshUnread();
          if (asList(d).any((n) => n['read_at'] == null && changesTimetable({'type': n['type']}))) session.timetableChanged().ignore();
          return d;
        },
        emptyText: l.noNotifications,
        emptyIcon: Icons.notifications_none,
        builder: (context, data, reload) {
          final first = asList(data);
          final all = [...first, ..._older];
          return ListView.separated(
            itemCount: all.length + (_end ? 0 : 1),
            separatorBuilder: (_, _) => const Divider(height: 1),
            itemBuilder: (c, i) {
              if (i == all.length) {
                return Padding(
                  padding: const EdgeInsets.all(12),
                  child: Center(child: _loadingMore ? const CircularProgressIndicator() : TextButton(onPressed: () => _more(first), child: Text(l.loadMore))),
                );
              }
              final n = all[i];
              final unread = n['read_at'] == null;
              return ListTile(
                tileColor: unread ? Theme.of(context).colorScheme.primaryContainer.withValues(alpha: 0.3) : null,
                leading: Icon(_iconFor(str(n['type']))),
                title: Text(str(n['title']), style: TextStyle(fontWeight: unread ? FontWeight.bold : null)),
                subtitle: Text('${str(n['body'])}\n${displayTimestamp(n['created_at'], l.localeName)}'),
                isThreeLine: true,
                onTap: () => _open(n),
              );
            },
          );
        },
      ),
    );
  }
}
