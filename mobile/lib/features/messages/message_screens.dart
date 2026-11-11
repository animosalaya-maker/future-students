import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';

class ConversationsScreen extends StatelessWidget {
  const ConversationsScreen({super.key, this.embedded = false});
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final body = RemoteView(
      cacheKey: 'conversations',
      load: () => context.services.api.get('/messages/conversations'),
      emptyText: l.noConversations,
      emptyIcon: Icons.forum_outlined,
      builder: (context, data, reload) => ListView(children: [
        for (final c in asList(data))
          ListTile(
            leading: CircleAvatar(child: Text(str(c['full_name']).isEmpty ? '?' : str(c['full_name']).characters.first)),
            title: Text(str(c['full_name']), style: TextStyle(fontWeight: (toInt(c['unread']) ?? 0) > 0 ? FontWeight.bold : null)),
            subtitle: Text(str(c['last_body']), maxLines: 1, overflow: TextOverflow.ellipsis),
            trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(displayTimestamp(c['last_at'], l.localeName), style: Theme.of(context).textTheme.bodySmall),
              if ((toInt(c['unread']) ?? 0) > 0) Badge(label: Text('${c['unread']}')),
            ]),
            onTap: () async {
              await context.push('/messages/${c['user_id']}?name=${Uri.encodeComponent(str(c['full_name']))}');
              await reload();
            },
          ),
      ]),
    );
    final fab = FloatingActionButton(onPressed: () => context.push('/messages/new'), tooltip: l.newMessage, child: const Icon(Icons.edit));
    return Scaffold(appBar: embedded ? null : AppBar(title: Text(l.messages)), body: body, floatingActionButton: fab);
  }
}

class ContactsScreen extends StatelessWidget {
  const ContactsScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.chooseContact)),
      body: RemoteView(
        cacheKey: 'contacts',
        load: () => context.services.api.get('/messages/contacts'),
        builder: (context, data, reload) => ListView(children: [
          for (final c in asList(data))
            ListTile(
              leading: const CircleAvatar(child: Icon(Icons.person)),
              title: Text(str(c['full_name'])),
              subtitle: Text(strList(c['roles']).map(l.roleName).join('، ')),
              onTap: () => context.pushReplacement('/messages/${c['id']}?name=${Uri.encodeComponent(str(c['full_name']))}'),
            ),
        ]),
      ),
    );
  }
}

/// One conversation; refreshes every 10 s while open.
class ThreadScreen extends StatefulWidget {
  const ThreadScreen({super.key, required this.userId, this.name});
  final String userId;
  final String? name;
  @override
  State<ThreadScreen> createState() => _ThreadScreenState();
}

class _ThreadScreenState extends State<ThreadScreen> {
  List<Map<String, dynamic>>? _messages;
  Object? _error;
  final _text = TextEditingController();
  bool _sending = false;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    final c = context.services.store.readCache('thread.${widget.userId}');
    if (c != null) _messages = asList(c.data);
    _load();
    _poll = Timer.periodic(const Duration(seconds: 10), (_) => _load());
  }

  @override
  void dispose() {
    _poll?.cancel();
    _text.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final s = context.services;
      final d = await s.api.get('/messages/with/${widget.userId}');
      await s.store.writeCache('thread.${widget.userId}', d);
      if (mounted) {
        setState(() {
          _messages = asList(d);
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _send() async {
    final body = _text.text.trim();
    if (body.isEmpty) return;
    setState(() => _sending = true);
    try {
      await context.services.api.post('/messages', data: {'recipient_user_id': widget.userId, 'body': body});
      _text.clear();
      await _load();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _report(Map<String, dynamic> m) async {
    final l = context.l;
    final reason = await askText(context, title: l.reportMessage, label: l.reportReason, required: true);
    if (reason == null || reason.length < 3 || !mounted) return;
    try {
      await context.services.api.post('/messages/${m['id']}/report', data: {'reason': reason});
      if (mounted) showOk(context, l.reported);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final me = context.read<Session>().me!;
    final t = Theme.of(context);
    final msgs = _messages;
    return Scaffold(
      appBar: AppBar(title: Text(widget.name ?? l.messages)),
      body: Column(children: [
        Expanded(
          child: msgs == null
              ? (_error != null ? ErrorView(error: _error!, onRetry: _load) : const LoadingView())
              : ListView.builder(
                  reverse: true,
                  padding: const EdgeInsets.all(12),
                  itemCount: msgs.length,
                  itemBuilder: (c, i) {
                    final m = msgs[msgs.length - 1 - i];
                    final mine = m['sender_user_id'] == me.id;
                    return Align(
                      alignment: mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
                      child: GestureDetector(
                        onLongPress: mine ? null : () => _report(m),
                        child: Container(
                          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
                          margin: const EdgeInsets.symmetric(vertical: 3),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                          decoration: BoxDecoration(
                            color: mine ? t.colorScheme.primaryContainer : t.colorScheme.surfaceContainerHighest,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(str(m['body'])),
                            if (m['file_id'] != null) AttachmentList(files: [{'id': m['file_id'], 'name': l.attachments}]),
                            const SizedBox(height: 2),
                            Text(displayTimestamp(m['created_at'], l.localeName), style: t.textTheme.labelSmall),
                          ]),
                        ),
                      ),
                    );
                  },
                ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 4, 8, 8),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _text,
                  minLines: 1,
                  maxLines: 4,
                  textInputAction: TextInputAction.newline,
                  decoration: InputDecoration(hintText: l.typeMessage, border: const OutlineInputBorder(), isDense: true),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(
                onPressed: _sending ? null : _send,
                tooltip: l.send,
                icon: _sending ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}
