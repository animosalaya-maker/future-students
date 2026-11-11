import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/api_error.dart';
import '../core/dates.dart';
import '../core/error_text.dart';
import '../core/files.dart';
import '../core/models.dart';
import '../l10n/app_localizations.dart';
import '../state/session.dart';

extension L10nX on BuildContext {
  AppLocalizations get l => AppLocalizations.of(this);
  Services get services => read<Services>();
  Session get session => read<Session>();
  String get lang => AppLocalizations.of(this).localeName;
}

void showError(BuildContext context, Object error) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(errorText(context.l, error)), backgroundColor: Theme.of(context).colorScheme.error));
}

void showOk(BuildContext context, String message) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

Future<bool> confirm(BuildContext context, String message, {String? okLabel, bool destructive = false}) async {
  final l = context.l;
  final r = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      content: Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
        FilledButton(
          style: destructive ? FilledButton.styleFrom(backgroundColor: Theme.of(c).colorScheme.error) : null,
          onPressed: () => Navigator.pop(c, true),
          child: Text(okLabel ?? l.confirm),
        ),
      ],
    ),
  );
  return r == true;
}

/// Asks for a text (e.g. a rejection note). Returns null when cancelled.
Future<String?> askText(BuildContext context, {required String title, required String label, bool required = false, int maxLines = 4}) {
  final ctrl = TextEditingController();
  final formKey = GlobalKey<FormState>();
  final l = context.l;
  return showDialog<String>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(title),
      content: Form(
        key: formKey,
        child: TextFormField(
          controller: ctrl,
          autofocus: true,
          maxLines: maxLines,
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
          validator: (v) => required && (v == null || v.trim().isEmpty) ? l.fieldRequired : null,
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c), child: Text(l.cancel)),
        FilledButton(
          onPressed: () {
            if (formKey.currentState!.validate()) Navigator.pop(c, ctrl.text.trim());
          },
          child: Text(l.confirm),
        ),
      ],
    ),
  );
}

// ---------------------------------------------------------------------------- states

class LoadingView extends StatelessWidget {
  const LoadingView({super.key});
  @override
  Widget build(BuildContext context) => const Center(child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator()));
}

class MessageView extends StatelessWidget {
  const MessageView({super.key, required this.icon, required this.text, this.action});
  final IconData icon;
  final String text;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 56, color: t.colorScheme.outline),
          const SizedBox(height: 12),
          Text(text, textAlign: TextAlign.center, style: t.textTheme.bodyLarge),
          if (action != null) ...[const SizedBox(height: 16), action!],
        ]),
      ),
    );
  }
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.error, this.onRetry});
  final Object error;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) {
    final e = ApiError.from(error);
    return MessageView(
      icon: e.isNetwork ? Icons.wifi_off_rounded : Icons.error_outline_rounded,
      text: errorText(context.l, e),
      action: onRetry == null ? null : OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: Text(context.l.retry)),
    );
  }
}

/// Loads data from the API, shows the cached copy immediately (and when offline),
/// and offers pull-to-refresh, loading, empty and error states.
class RemoteView extends StatefulWidget {
  const RemoteView({
    super.key,
    required this.load,
    required this.builder,
    this.cacheKey,
    this.isEmpty,
    this.emptyText,
    this.emptyIcon = Icons.inbox_outlined,
  });

  final Future<dynamic> Function() load;

  /// Builds the content; must return a scrollable (e.g. ListView) for pull-to-refresh.
  final Widget Function(BuildContext context, dynamic data, Future<void> Function() reload) builder;
  final String? cacheKey;
  final bool Function(dynamic data)? isEmpty;
  final String? emptyText;
  final IconData emptyIcon;

  @override
  State<RemoteView> createState() => RemoteViewState();
}

class RemoteViewState extends State<RemoteView> {
  dynamic _data;
  Object? _error;
  bool _loading = true;
  bool _stale = false;
  DateTime? _savedAt;

  @override
  void initState() {
    super.initState();
    if (widget.cacheKey != null) {
      final c = context.services.store.readCache(widget.cacheKey!);
      if (c != null) {
        _data = c.data;
        _savedAt = c.savedAt;
      }
    }
    reload();
  }

  Future<void> reload() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final store = context.services.store;
    try {
      final d = await widget.load();
      if (widget.cacheKey != null) await store.writeCache(widget.cacheKey!, d);
      if (!mounted) return;
      setState(() {
        _data = d;
        _stale = false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _stale = _data != null;
        _loading = false;
      });
    }
  }

  Widget _scrollable(Widget child) => LayoutBuilder(
        builder: (c, box) => ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [SizedBox(height: box.maxHeight, child: child)],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    Widget body;
    if (_data == null) {
      body = _loading ? const LoadingView() : _scrollable(ErrorView(error: _error!, onRetry: reload));
    } else if (widget.isEmpty?.call(_data) ?? (_data is List && (_data as List).isEmpty)) {
      body = _scrollable(MessageView(icon: widget.emptyIcon, text: widget.emptyText ?? l.emptyList));
    } else {
      body = widget.builder(context, _data, reload);
    }
    return Column(children: [
      if (_loading && _data != null) const LinearProgressIndicator(minHeight: 2),
      if (_stale && _error != null)
        MaterialBanner(
          leading: Icon(ApiError.from(_error!).isNetwork ? Icons.cloud_off : Icons.error_outline),
          content: Text(ApiError.from(_error!).isNetwork
              ? '${l.offlineCached}${_savedAt != null ? '\n${l.lastUpdated(formatDateTime(_savedAt!, l.localeName))}' : ''}'
              : errorText(l, _error!)),
          actions: [TextButton(onPressed: reload, child: Text(l.retry))],
        ),
      Expanded(child: RefreshIndicator(onRefresh: reload, child: body)),
    ]);
  }
}

// ---------------------------------------------------------------------------- chips & tiles

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, required this.color, this.icon});
  final String label;
  final Color color;
  final IconData? icon;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: color.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(20), border: Border.all(color: color.withValues(alpha: 0.5))),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 14, color: color), const SizedBox(width: 4)],
          Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 12)),
        ]),
      );
}

Color absenceStatusColor(String status) => switch (status) {
      'approved' => Colors.green.shade700,
      'rejected' => Colors.red.shade700,
      'pending' => Colors.orange.shade800,
      'needs_admin_review' => Colors.purple.shade600,
      'cancelled' => Colors.grey.shade600,
      'submitting' => Colors.blue.shade600,
      _ => Colors.blueGrey.shade600, // draft
    };

IconData absenceStatusIcon(String status) => switch (status) {
      'approved' => Icons.check_circle,
      'rejected' => Icons.cancel,
      'pending' => Icons.hourglass_top,
      'needs_admin_review' => Icons.admin_panel_settings,
      'cancelled' => Icons.block,
      'submitting' => Icons.cloud_upload,
      _ => Icons.edit_note,
    };

Color attendanceColor(String? status) => switch (status) {
      'present' => Colors.green.shade700,
      'late' => Colors.orange.shade800,
      'absent' || 'unexcused' => Colors.red.shade700,
      'excused' || 'excused_approved' => Colors.blue.shade700,
      _ => Colors.grey,
    };

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(16, 20, 16, 8),
        child: Row(children: [
          Expanded(child: Text(text, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold))),
          ?trailing,
        ]),
      );
}

/// Server-side attachments (`[{id, original_name|name, mime_type}]`), tap to open a signed link.
class AttachmentList extends StatelessWidget {
  const AttachmentList({super.key, required this.files});
  final List<Map<String, dynamic>> files;

  @override
  Widget build(BuildContext context) {
    if (files.isEmpty) return const SizedBox.shrink();
    return Column(
      children: [
        for (final f in files)
          ListTile(
            dense: true,
            leading: Icon(str(f['mime_type']).startsWith('image/')
                ? Icons.image_outlined
                : str(f['mime_type']) == 'application/pdf'
                    ? Icons.picture_as_pdf_outlined
                    : Icons.insert_drive_file_outlined),
            title: Text(str(f['original_name'] ?? f['name']), maxLines: 1, overflow: TextOverflow.ellipsis),
            trailing: const Icon(Icons.open_in_new, size: 18),
            onTap: () async {
              try {
                await context.services.files.open(str(f['id']));
              } catch (e) {
                if (context.mounted) showError(context, e);
              }
            },
          ),
      ],
    );
  }
}

/// Picked-but-not-sent files with buttons to add photos (camera / gallery) and PDFs.
class AttachmentPicker extends StatelessWidget {
  const AttachmentPicker({super.key, required this.items, required this.onChanged, this.enabled = true, this.max = 5});
  final List<LocalAttachment> items;
  final ValueChanged<List<LocalAttachment>> onChanged;
  final bool enabled;
  final int max;

  Future<void> _add(BuildContext context, Future<List<LocalAttachment>> Function() pick) async {
    try {
      final picked = await pick();
      if (picked.isEmpty) return;
      onChanged([...items, ...picked].take(max).toList());
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final files = context.services.files;
    final canAdd = enabled && items.length < max;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final a in items)
          InputChip(
            avatar: Icon(a.isImage ? Icons.image_outlined : Icons.picture_as_pdf_outlined, size: 18),
            label: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 180), child: Text(a.name, overflow: TextOverflow.ellipsis)),
            onDeleted: enabled ? () => onChanged([...items]..remove(a)) : null,
            deleteButtonTooltipMessage: l.remove,
          ),
      ]),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        OutlinedButton.icon(
          onPressed: canAdd ? () => _add(context, () async => [?(await files.takePhoto())]) : null,
          icon: const Icon(Icons.photo_camera_outlined),
          label: Text(l.takePhoto),
        ),
        OutlinedButton.icon(
          onPressed: canAdd ? () => _add(context, files.pickPhotos) : null,
          icon: const Icon(Icons.photo_library_outlined),
          label: Text(l.fromGallery),
        ),
        OutlinedButton.icon(
          onPressed: canAdd ? () => _add(context, () async => [?(await files.pickPdf())]) : null,
          icon: const Icon(Icons.picture_as_pdf_outlined),
          label: Text(l.pdfFile),
        ),
      ]),
    ]);
  }
}

/// Horizontal child switcher for parents with several children on one account.
class ChildSwitcher extends StatelessWidget {
  const ChildSwitcher({super.key});
  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final kids = session.children;
    if (kids.length < 2) return const SizedBox.shrink();
    final sel = session.selectedChild?.id;
    return SizedBox(
      height: 56,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        children: [
          for (final c in kids)
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 8),
              child: ChoiceChip(
                avatar: CircleAvatar(child: Text(c.fullName.isEmpty ? '?' : c.fullName.characters.first)),
                label: Text(c.fullName),
                selected: c.id == sel,
                onSelected: (_) => session.selectChild(c.id),
              ),
            ),
        ],
      ),
    );
  }
}

/// A scaffold body that requires a selected child (parents) or the student themself.
/// Rebuilds [builder] (with a fresh key) when the parent switches child.
class StudentScope extends StatelessWidget {
  const StudentScope({super.key, required this.builder});
  final Widget Function(BuildContext context, String studentId) builder;
  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final id = session.viewedStudentId;
    if (id == null) {
      return MessageView(icon: Icons.family_restroom, text: context.l.noChildren);
    }
    return Column(children: [
      if (session.me?.isParent ?? false) const ChildSwitcher(),
      Expanded(child: KeyedSubtree(key: ValueKey(id), child: builder(context, id))),
    ]);
  }
}
