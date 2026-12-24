import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../state/session.dart';
import '../../widgets/common.dart';
import 'language_menu.dart';

/// Notification types a user can switch off (mandatory ones are filtered out per institution).
const _prefTypesByRole = <String, List<String>>{
  'parent': ['assignment_created', 'assignment_updated', 'assignment_due_soon', 'assignment_graded', 'announcement', 'exam_scheduled', 'exam_results', 'grade_published', 'message', 'absence_approved_info'],
  'student': ['assignment_created', 'assignment_updated', 'assignment_due_soon', 'assignment_graded', 'announcement', 'exam_scheduled', 'exam_results', 'grade_published'],
  'teacher': ['submission_received', 'absence_request_submitted', 'absence_request_cancelled', 'absence_approved_info', 'exam_needs_grading', 'announcement', 'message'],
  'admin': ['absence_request_submitted', 'absence_request_cancelled', 'registration_pending', 'message_reported', 'announcement', 'message'],
};

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final session = context.watch<Session>();
    final me = session.me!;
    final inst = me.institution;
    final mandatory = inst?.mandatoryNotificationTypes.toSet() ?? {};
    // the platform owner only gets notifications about new institution applications
    final types = me.isSuperAdmin
        ? const ['institution_application']
        : <String>{
            if (me.isParent) ..._prefTypesByRole['parent']!,
            if (me.isStudent) ..._prefTypesByRole['student']!,
            if (me.isTeacher) ..._prefTypesByRole['teacher']!,
            if (me.isAdmin) ..._prefTypesByRole['admin']!,
            if (me.isStaffOnly) ...['announcement', 'message'],
          }.where((t) => !mandatory.contains(t)).toList();
    final prefs = me.notificationPrefs;
    final push = context.services.push;

    return Scaffold(
      appBar: AppBar(title: Text(l.settings)),
      body: ListView(children: [
        // ------------------------------------------------ profile
        ListTile(
          leading: CircleAvatar(radius: 26, child: Text(me.fullName.isEmpty ? '?' : me.fullName.characters.first, style: const TextStyle(fontSize: 22))),
          title: Text(me.fullName, style: Theme.of(context).textTheme.titleMedium),
          subtitle: Text([
            me.roles.map(l.roleName).join('، '),
            if (inst != null) inst.name,
            if (me.studentSectionName != null) me.studentSectionName!,
          ].join('\n')),
          isThreeLine: true,
        ),
        if (me.email != null) ListTile(dense: true, leading: const Icon(Icons.alternate_email), title: Text(me.email!, textDirection: TextDirection.ltr)),
        if (me.phone != null) ListTile(dense: true, leading: const Icon(Icons.phone), title: Text(me.phone!, textDirection: TextDirection.ltr)),
        const Divider(),
        // ------------------------------------------------ language
        SectionTitle(l.language),
        RadioGroup<String>(
          groupValue: session.locale.languageCode,
          onChanged: (v) {
            if (v != null) session.setLocale(v);
          },
          child: Column(children: [
            for (final e in languageNames.entries) RadioListTile<String>(value: e.key, title: Text(e.value)),
          ]),
        ),
        const Divider(),
        // ------------------------------------------------ notifications
        SectionTitle(l.notificationSettings),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(l.notificationSettingsHint, style: Theme.of(context).textTheme.bodySmall)),
        if (!push.available) Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Text(l.pushUnavailable, style: Theme.of(context).textTheme.bodySmall)),
        for (final t in types)
          SwitchListTile(
            title: Text(l.notifType(t)),
            value: prefs[t] ?? true,
            onChanged: (v) async {
              try {
                await session.setNotificationPref(t, v);
              } catch (e) {
                if (context.mounted) showError(context, e);
              }
            },
          ),
        const Divider(),
        ListTile(leading: const Icon(Icons.password), title: Text(l.changePassword), onTap: () => context.push('/change-password')),
        if (me.isAdmin) ListTile(leading: const Icon(Icons.desktop_windows_outlined), title: Text(l.webDashboardHint)),
        ListTile(
          leading: Icon(Icons.logout, color: Theme.of(context).colorScheme.error),
          title: Text(l.logout, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          onTap: () async {
            if (await confirm(context, l.logoutConfirm, okLabel: l.logout, destructive: true)) await session.logout();
          },
        ),
        const SizedBox(height: 24),
      ]),
    );
  }
}
