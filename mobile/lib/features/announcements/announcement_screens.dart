import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/files.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

class AnnouncementsScreen extends StatelessWidget {
  const AnnouncementsScreen({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.watch<Session>().me!;
    final body = RemoteView(
      cacheKey: 'announcements',
      load: () => context.services.api.get('/announcements'),
      emptyText: l.noAnnouncements,
      emptyIcon: Icons.campaign_outlined,
      builder: (context, data, reload) => ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 96), children: [
        for (final a in asList(data))
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Icon(a['scope'] == 'section' ? Icons.groups : Icons.campaign, color: Theme.of(context).colorScheme.primary),
                  const SizedBox(width: 8),
                  Expanded(child: Text(str(a['title']), style: Theme.of(context).textTheme.titleMedium)),
                ]),
                const SizedBox(height: 4),
                Text([str(a['author_name']), if (a['section_name'] != null) str(a['section_name']), displayTimestamp(a['created_at'], l.localeName)].join(' • '),
                    style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 8),
                Text(str(a['body'])),
                AttachmentList(files: asList(a['attachments'])),
              ]),
            ),
          ),
      ]),
    );
    final fab = me.can('announcements.create')
        ? FloatingActionButton.extended(onPressed: () => context.push('/announcements/new'), icon: const Icon(Icons.add), label: Text(l.newAnnouncement))
        : null;
    return Scaffold(appBar: embedded ? null : AppBar(title: Text(l.announcements)), body: body, floatingActionButton: fab);
  }
}

/// Teachers post to their classes; admins / staff can also post to the whole institution.
class AnnouncementCreateScreen extends StatefulWidget {
  const AnnouncementCreateScreen({super.key, this.sectionId});
  final String? sectionId;
  @override
  State<AnnouncementCreateScreen> createState() => _AnnouncementCreateScreenState();
}

class _AnnouncementCreateScreenState extends State<AnnouncementCreateScreen> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _body = TextEditingController();
  String? _target; // 'institution' or a section id
  List<LocalAttachment> _files = [];
  bool _busy = false;

  Future<void> _submit() async {
    if (!_form.currentState!.validate() || _target == null) return;
    final s = context.services;
    final l = context.l;
    setState(() => _busy = true);
    try {
      final ids = await s.files.uploadAll(_files);
      await s.api.post('/announcements', data: {
        'scope': _target == 'institution' ? 'institution' : 'section',
        if (_target != 'institution') 'section_id': _target,
        'title': _title.text.trim(),
        'body': _body.text.trim(),
        if (ids.isNotEmpty) 'file_ids': ids,
      });
      if (!mounted) return;
      showOk(context, l.announcementPublished);
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.read<Session>().me!;
    final wide = me.isAdmin || me.has('staff');
    return Scaffold(
      appBar: AppBar(title: Text(l.newAnnouncement)),
      body: RemoteView(
        cacheKey: 'sections',
        load: () => context.services.api.get('/structure/sections'),
        isEmpty: (d) => !wide && asList(d).isEmpty,
        emptyText: l.noAssignedClasses,
        builder: (context, data, reload) {
          final sections = asList(data);
          _target ??= widget.sectionId ?? (wide ? 'institution' : str(sections.first['id']));
          return Form(
            key: _form,
            child: ListView(padding: const EdgeInsets.all(16), children: [
              DropdownButtonFormField<String>(
                initialValue: _target,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.audience, border: const OutlineInputBorder()),
                items: [
                  if (wide) DropdownMenuItem(value: 'institution', child: Text(l.wholeInstitution)),
                  for (final s in sections) DropdownMenuItem(value: str(s['id']), child: Text(str(s['display_name']))),
                ],
                onChanged: (v) => setState(() => _target = v),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _title,
                decoration: InputDecoration(labelText: l.title, border: const OutlineInputBorder()),
                validator: (v) => (v ?? '').trim().length < 2 ? l.fieldRequired : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _body,
                maxLines: 6,
                decoration: InputDecoration(labelText: l.bodyLabel, border: const OutlineInputBorder()),
                validator: (v) => (v ?? '').trim().isEmpty ? l.fieldRequired : null,
              ),
              SectionTitle(l.attachments),
              AttachmentPicker(items: _files, max: 10, enabled: !_busy, onChanged: (v) => setState(() => _files = v)),
              const SizedBox(height: 24),
              FilledButton.icon(
                onPressed: _busy ? null : _submit,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                icon: _busy ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.campaign),
                label: Text(l.publish),
              ),
            ]),
          );
        },
      ),
    );
  }
}
