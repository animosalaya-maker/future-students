import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/models.dart';
import '../../widgets/common.dart';

/// Teacher / professor: classes they are connected to, with quick actions.
class ClassesScreen extends StatelessWidget {
  const ClassesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return RemoteView(
      cacheKey: 'sections',
      load: () => context.services.api.get('/structure/sections'),
      emptyText: l.noAssignedClasses,
      emptyIcon: Icons.class_outlined,
      builder: (context, data, reload) => ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 32), children: [
        for (final s in asList(data))
          Card(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              ListTile(
                leading: const CircleAvatar(child: Icon(Icons.groups)),
                title: Text(str(s['display_name'])),
                subtitle: Text([
                  if (s['stage_name'] != null) str(s['stage_name']),
                  if (s['department_name'] != null) str(s['department_name']),
                  '${l.statStudents}: ${toInt(s['student_count']) ?? 0}',
                ].join(' • ')),
                onTap: () => context.push('/classes/${s['id']}?name=${Uri.encodeComponent(str(s['display_name']))}'),
              ),
              OverflowBar(alignment: MainAxisAlignment.end, children: [
                TextButton.icon(onPressed: () => context.push('/attendance/take?section_id=${s['id']}'), icon: const Icon(Icons.fact_check_outlined), label: Text(l.takeAttendance)),
                TextButton.icon(onPressed: () => context.push('/homework/new?section_id=${s['id']}'), icon: const Icon(Icons.add_task), label: Text(l.newHomework)),
                TextButton.icon(onPressed: () => context.push('/announcements/new?section_id=${s['id']}'), icon: const Icon(Icons.campaign_outlined), label: Text(l.newAnnouncement)),
              ]),
            ]),
          ),
      ]),
    );
  }
}

/// Students and teachers of one class.
class ClassDetailScreen extends StatelessWidget {
  const ClassDetailScreen({super.key, required this.id, this.name});
  final String id;
  final String? name;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(name ?? l.classLabel)),
      body: RemoteView(
        cacheKey: 'section.$id',
        load: () => context.services.api.get('/structure/sections/$id'),
        isEmpty: (_) => false,
        builder: (context, data, reload) {
          final d = asMap(data);
          return ListView(children: [
            SectionTitle(l.teacherLabel),
            for (final t in asList(d['teachers'])) ListTile(dense: true, leading: const Icon(Icons.person_outline), title: Text(str(t['full_name'])), subtitle: Text(str(t['subject_name']))),
            SectionTitle('${l.statStudents} (${asList(d['students']).length})'),
            for (final s in asList(d['students'])) ListTile(dense: true, leading: const Icon(Icons.school_outlined), title: Text(str(s['full_name'])), subtitle: Text(str(s['student_no']))),
          ]);
        },
      ),
    );
  }
}
