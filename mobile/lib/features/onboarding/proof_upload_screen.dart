import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/error_text.dart';
import '../../core/files.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import '../settings/language_menu.dart';
import 'signup_draft.dart';

/// At most this many files per upload request (server: `files` ≤ 5).
const maxProofFilesPerUpload = 5;

IconData proofKindIcon(String kind) => switch (kind) {
      'id_card' => Icons.badge_outlined,
      'certificate' => Icons.workspace_premium_outlined,
      'license' => Icons.verified_outlined,
      'appointment_letter' => Icons.description_outlined,
      'student_card' => Icons.credit_card,
      'family_book' => Icons.menu_book_outlined,
      _ => Icons.attach_file,
    };

/// Text for a failed proof upload: the sign-up specific codes first, then the shared mapping.
String proofErrorText(AppLocalizations l, Object error) {
  final e = ApiError.from(error);
  return switch (e.code) {
    'signup_expired' => l.errProofExpired,
    'file_type_not_allowed' || 'invalid_file' || 'no_files' => l.errProofFileType,
    _ => errorText(l, e),
  };
}

/// Step 3 of any sign-up (Google or phone): optional photos / PDFs that prove who the person is,
/// sent to `POST /auth/signup/proof` with the `proof_upload_token` of the sign-up answer (2 h).
/// Reachable again from the waiting screen while the token is valid.
class ProofUploadScreen extends StatefulWidget {
  const ProofUploadScreen({super.key, this.registration});

  /// The sign-up answer; null → the one kept on the device.
  final PendingRegistration? registration;

  @override
  State<ProofUploadScreen> createState() => _ProofUploadScreenState();
}

class _ProofUploadScreenState extends State<ProofUploadScreen> {
  PendingRegistration? _reg;
  bool _busy = false;
  double? _progress;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reg ??= widget.registration ?? context.session.pendingRegistration;
  }

  Future<String?> _chooseSource() => showModalBottomSheet<String>(
        context: context,
        builder: (c) => SafeArea(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            ListTile(key: const Key('proof-src-camera'), leading: const Icon(Icons.photo_camera), title: Text(context.l.takePhoto), onTap: () => Navigator.pop(c, 'camera')),
            ListTile(key: const Key('proof-src-gallery'), leading: const Icon(Icons.photo_library), title: Text(context.l.fromGallery), onTap: () => Navigator.pop(c, 'gallery')),
            ListTile(key: const Key('proof-src-pdf'), leading: const Icon(Icons.picture_as_pdf), title: Text(context.l.pdfFile), onTap: () => Navigator.pop(c, 'pdf')),
          ]),
        ),
      );

  Future<void> _add(String kind) async {
    final reg = _reg;
    if (reg == null) return;
    final choice = await _chooseSource();
    if (choice == null || !mounted) return;
    final files = context.services.files;
    final session = context.session;
    final l = context.l;
    setState(() => _error = null);
    try {
      final picked = <LocalAttachment>[];
      if (choice == 'camera') picked.addAll([?await files.takePhoto()]);
      if (choice == 'gallery') picked.addAll(await files.pickPhotos());
      if (choice == 'pdf') picked.addAll([?await files.pickPdf()]);
      if (picked.isEmpty || !mounted) return;
      final room = PendingRegistration.maxDocuments - reg.documents.length;
      final take = picked.take(room < maxProofFilesPerUpload ? room : maxProofFilesPerUpload).toList();
      setState(() {
        _busy = true;
        _progress = null;
        if (take.length < picked.length) _error = l.errTooManyFiles;
      });
      final uploads = <UploadFile>[for (final a in take) await files.read(a)];
      final updated = await session.uploadSignupProof(reg, uploads, kind, onProgress: (p) {
        if (mounted) setState(() => _progress = p);
      });
      if (!mounted) return;
      setState(() => _reg = updated);
      showOk(context, l.proofUploadedOk);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = proofErrorText(l, e);
        if (e is ApiError && (e.code == 'signup_expired' || e.code == 'request_not_pending')) _reg = _reg?.closeProofUpload();
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _progress = null;
        });
      }
    }
  }

  void _finish() => context.go('/pending', extra: _reg);

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final reg = _reg;
    final docs = reg?.documents ?? const <ProofDocument>[];
    final canUpload = reg?.canUploadProof() ?? false;
    final deadline = reg?.proofDeadline;
    return Scaffold(
      appBar: AppBar(automaticallyImplyLeading: false, title: Text(l.proofUploadTitle), actions: const [LanguageMenuButton()]),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(padding: const EdgeInsets.all(20), children: [
              Card(
                color: t.colorScheme.primaryContainer,
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Icon(Icons.verified_user_outlined, color: t.colorScheme.onPrimaryContainer),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(l.proofUploadIntro, style: TextStyle(color: t.colorScheme.onPrimaryContainer)),
                        if (canUpload && deadline != null) ...[
                          const SizedBox(height: 6),
                          Text(
                            l.proofDeadline(formatClock(deadline.toLocal(), l.localeName)),
                            key: const Key('proof-deadline'),
                            style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.onPrimaryContainer, fontWeight: FontWeight.bold),
                          ),
                        ],
                      ]),
                    ),
                  ]),
                ),
              ),
              const SizedBox(height: 12),
              if (reg != null && !canUpload)
                Card(
                  key: const Key('proof-closed'),
                  color: t.colorScheme.surfaceContainerHighest,
                  child: ListTile(
                    leading: const Icon(Icons.lock_clock_outlined),
                    title: Text(docs.length >= PendingRegistration.maxDocuments ? l.proofLimitReached : l.proofClosed),
                  ),
                )
              else if (reg != null)
                for (final kind in reg.proofKinds) _kindCard(l, t, kind, docs.where((d) => d.kind == kind).length),
              if (_busy) ...[
                const SizedBox(height: 8),
                LinearProgressIndicator(key: const Key('proof-progress'), value: _progress),
              ],
              if (_error != null) ...[
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: t.colorScheme.errorContainer, borderRadius: BorderRadius.circular(8)),
                  child: Text(_error!, key: const Key('proof-error'), style: TextStyle(color: t.colorScheme.onErrorContainer)),
                ),
              ],
              if (docs.isNotEmpty) ...[
                const SizedBox(height: 16),
                Text(l.proofUploadedTitle(docs.length), style: t.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
                for (final d in docs)
                  ListTile(
                    key: Key('proof-doc-${d.id}'),
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(d.isPdf ? Icons.picture_as_pdf : Icons.image_outlined),
                    title: Text(d.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(l.proofKindName(d.kind)),
                    trailing: Icon(Icons.check_circle, color: Colors.green.shade700),
                  ),
              ],
              const SizedBox(height: 24),
              FilledButton.icon(
                key: const Key('proof-done'),
                onPressed: _busy ? null : _finish,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                icon: Icon(docs.isEmpty ? Icons.schedule : Icons.arrow_forward),
                label: Text(docs.isEmpty ? l.proofLater : l.proofDone),
              ),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _kindCard(AppLocalizations l, ThemeData t, String kind, int uploaded) => Card(
        key: Key('proof-kind-$kind'),
        margin: const EdgeInsets.only(bottom: 10),
        child: ListTile(
          leading: CircleAvatar(
            backgroundColor: t.colorScheme.secondaryContainer,
            child: Icon(proofKindIcon(kind), color: t.colorScheme.onSecondaryContainer),
          ),
          title: Text(l.proofKindName(kind)),
          subtitle: uploaded == 0
              ? null
              : Row(children: [
                  Icon(Icons.check, size: 16, color: Colors.green.shade700),
                  const SizedBox(width: 4),
                  Text('$uploaded'),
                ]),
          trailing: FilledButton.tonalIcon(
            key: Key('proof-add-$kind'),
            onPressed: _busy ? null : () => _add(kind),
            icon: const Icon(Icons.add_a_photo_outlined, size: 18),
            label: Text(l.proofAdd),
          ),
        ),
      );
}
