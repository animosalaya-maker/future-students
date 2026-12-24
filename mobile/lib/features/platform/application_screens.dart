import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_error.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import 'owner_widgets.dart';
import 'platform_api.dart';

/// "الطلبات": institutions waiting for the owner's approval (`GET /platform/institutions?approval_status=pending`).
class ApplicationsTab extends StatefulWidget {
  const ApplicationsTab({super.key});
  @override
  State<ApplicationsTab> createState() => _ApplicationsTabState();
}

class _ApplicationsTabState extends State<ApplicationsTab> {
  final _view = GlobalKey<RemoteViewState>();

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return RemoteView(
      key: _view,
      cacheKey: 'platform.applications',
      load: () async => (await platformApi(context).applications()).map((i) => i.raw).toList(),
      emptyText: l.ownNoApplications,
      emptyIcon: Icons.task_alt,
      builder: (context, data, reload) {
        final rows = asList(data).map(PlatformInstitution.new).toList();
        return ListView.builder(
          padding: const EdgeInsets.symmetric(vertical: 8),
          itemCount: rows.length,
          itemBuilder: (c, i) {
            final a = rows[i];
            return Card(
              margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              child: ListTile(
                key: Key('application-${a.id}'),
                leading: Icon(a.isUniversity ? Icons.account_balance_outlined : Icons.school_outlined, color: Colors.orange.shade800),
                title: Text(a.name),
                subtitle: Text(
                  [
                    l.institutionType(a.type),
                    if (a.place.isNotEmpty) a.place,
                    if (a.principalName != null) '${l.ownApplicant}: ${a.principalName}',
                    '${l.ownAppliedAt}: ${dayText(l, a.createdAt)}',
                  ].join('\n'),
                ),
                isThreeLine: true,
                trailing: const Icon(Icons.chevron_right),
                onTap: () async {
                  final decided = await context.push<bool>('/platform/applications/${a.id}', extra: a);
                  if (decided == true) await reload();
                },
              ),
            );
          },
        );
      },
    );
  }
}

/// One application: applicant, the institution's data, typed proof and the uploaded documents
/// (`GET /platform/institutions/:id/signup-documents`, links valid 5 minutes), with Approve / Reject.
/// Pops `true` once a decision was made.
class ApplicationDetailScreen extends StatefulWidget {
  const ApplicationDetailScreen({super.key, required this.id, this.initial});
  final String id;
  final PlatformInstitution? initial;

  @override
  State<ApplicationDetailScreen> createState() => _ApplicationDetailScreenState();
}

class _ApplicationDetailScreenState extends State<ApplicationDetailScreen> {
  PlatformInstitution? _inst;
  SignupDocuments? _docs;
  Object? _error;
  bool _loading = true;
  bool _busy = false;
  bool _missing = false;

  @override
  void initState() {
    super.initState();
    _inst = widget.initial;
    _load();
  }

  Future<void> _load() async {
    final api = platformApi(context);
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final inst = _inst ?? await api.institution(widget.id);
      if (inst == null) {
        setState(() {
          _missing = true;
          _loading = false;
        });
        return;
      }
      final docs = await api.signupDocuments(widget.id);
      if (!mounted) return;
      setState(() {
        _inst = inst;
        _docs = docs;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loading = false;
        _missing = e is ApiError && e.code == 'not_found';
      });
    }
  }

  Future<void> _approve() async {
    final inst = _inst!;
    final l = context.l;
    final api = platformApi(context);
    final done = await showDialog<PlatformInstitution>(
      context: context,
      builder: (_) => ApproveInstitutionDialog(inst: inst, api: api),
    );
    if (done == null || !mounted) return;
    showOk(context, l.ownApproved(inst.name, done.code.isEmpty ? inst.code : done.code));
    _close();
  }

  Future<void> _reject() async {
    final inst = _inst!;
    final l = context.l;
    final api = platformApi(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => RejectInstitutionDialog(inst: inst, api: api),
    );
    if (ok != true || !mounted) return;
    showOk(context, l.ownRejected(inst.name));
    _close();
  }

  /// Back to where the owner came from (or home when the screen was opened directly).
  void _close() {
    if (context.canPop()) {
      context.pop(true);
    } else {
      context.go('/');
    }
  }

  Future<void> _openDoc(SignupDocument d) async {
    final files = context.services.files;
    setState(() => _busy = true);
    try {
      if (d.link != null) {
        await files.openUrl(d.link!);
      } else {
        await files.open(d.fileId);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final inst = _inst;
    final pending = inst?.isPending ?? false;
    Widget body;
    if (_missing) {
      body = MessageView(icon: Icons.search_off, text: l.ownNotFound);
    } else if (_loading && _docs == null) {
      body = const LoadingView();
    } else if (_error != null && _docs == null) {
      body = ErrorView(error: _error!, onRetry: _load);
    } else {
      body = RefreshIndicator(onRefresh: _load, child: _content(l, inst!, _docs!));
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(inst?.name ?? l.ownOpenApplication),
        actions: [IconButton(key: const Key('docs-refresh'), tooltip: l.ownRefresh, onPressed: _loading ? null : _load, icon: const Icon(Icons.refresh))],
        bottom: _loading || _busy ? const PreferredSize(preferredSize: Size.fromHeight(2), child: LinearProgressIndicator(minHeight: 2)) : null,
      ),
      body: body,
      bottomNavigationBar: pending && _docs != null
          ? SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        key: const Key('application-reject'),
                        style: OutlinedButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error),
                        onPressed: _reject,
                        icon: const Icon(Icons.close),
                        label: Text(l.ownReject),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: FilledButton.icon(
                        key: const Key('application-approve'),
                        style: FilledButton.styleFrom(backgroundColor: Colors.green.shade700),
                        onPressed: _approve,
                        icon: const Icon(Icons.check),
                        label: Text(l.ownApprove),
                      ),
                    ),
                  ],
                ),
              ),
            )
          : null,
    );
  }

  Widget _content(AppLocalizations l, PlatformInstitution inst, SignupDocuments docs) {
    final a = docs.applicant;
    final t = Theme.of(context);
    String proofLabel(String k) => switch (k) {
      'national_id' => l.nationalId,
      'employee_no' => l.employeeNo,
      'job_title' => l.jobTitle,
      'license_no' => l.licenseNo,
      _ => l.proofNote,
    };
    final phone = str(a?['phone']);
    return ListView(
      padding: const EdgeInsets.only(bottom: 24),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Wrap(spacing: 8, runSpacing: 8, children: [TypeChip(inst.type), InstitutionStatusChip(inst)]),
        ),
        SectionTitle(l.ownApplicant),
        if (a == null)
          FactList([(l.ownName, '—')])
        else
          FactList([
            (l.ownName, str(a['full_name'])),
            (l.ownSignupMethod, docs.method == null ? null : l.ownMethod(docs.method!)),
            (
              l.ownPhone,
              phone.isEmpty
                  ? null
                  : Row(
                      children: [
                        Flexible(child: LtrText(phone)),
                        const SizedBox(width: 8),
                        StatusChip(
                          label: docs.phoneVerified ? l.ownPhoneVerified : l.ownPhoneUnverified,
                          color: docs.phoneVerified ? Colors.green.shade700 : Colors.orange.shade800,
                        ),
                      ],
                    ),
            ),
            (l.ownEmail, str(a['email']).isEmpty ? null : LtrText(str(a['email']))),
            (l.ownAppliedAt, a['created_at'] == null ? null : whenText(l, a['created_at'])),
          ]),
        SectionTitle(l.ownInstitutionData),
        FactList([
          (l.ownName, inst.name),
          (l.ownType, l.institutionType(inst.type)),
          (l.ownPlace, inst.place),
          (l.ownPhone, inst.phone == null ? null : LtrText(inst.phone!)),
          (l.ownEmail, inst.email == null ? null : LtrText(inst.email!)),
          (l.ownAddress, inst.address),
          (l.ownCode, LtrText(inst.code)),
          (l.ownDecisionNote, inst.approvalNote),
        ]),
        SectionTitle(l.ownTypedProof),
        if (docs.typedProof.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(l.ownNoTypedProof, style: TextStyle(color: t.colorScheme.outline)),
          )
        else
          FactList([for (final (k, v) in docs.typedProof) (proofLabel(k), v)]),
        SectionTitle(l.ownDocuments),
        if (docs.documents.isEmpty)
          Card(
            key: const Key('no-documents'),
            margin: const EdgeInsets.symmetric(horizontal: 12),
            color: Colors.orange.withValues(alpha: 0.1),
            child: ListTile(
              leading: Icon(Icons.warning_amber_rounded, color: Colors.orange.shade800),
              title: Text(l.ownNoDocuments),
            ),
          )
        else ...[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Text(l.ownLinksValid, style: t.textTheme.bodySmall?.copyWith(color: t.colorScheme.outline)),
          ),
          for (final d in docs.documents)
            Card(
              margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 3),
              child: ListTile(
                key: Key('doc-${d.id}'),
                leading: Icon(d.isImage ? Icons.image_outlined : Icons.picture_as_pdf_outlined, color: t.colorScheme.primary),
                title: Text(l.proofKindName(d.kind)),
                // file name isolated so Arabic names with a latin extension read correctly
                subtitle: Text('\u2068${d.name}\u2069 • \u2066${_size(d.size)}\u2069'),
                trailing: TextButton.icon(onPressed: _busy ? null : () => _openDoc(d), icon: const Icon(Icons.open_in_new, size: 18), label: Text(l.openFile)),
                onTap: _busy ? null : () => _openDoc(d),
              ),
            ),
        ],
      ],
    );
  }
}

String _size(int bytes) {
  if (bytes >= 1024 * 1024) return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
  if (bytes >= 1024) return '${(bytes / 1024).round()} KB';
  return '$bytes B';
}

/// Approve an application; the owner may change the institution code. Pops the approved institution.
class ApproveInstitutionDialog extends StatefulWidget {
  const ApproveInstitutionDialog({super.key, required this.inst, required this.api});
  final PlatformInstitution inst;
  final PlatformApi api;
  @override
  State<ApproveInstitutionDialog> createState() => _ApproveInstitutionDialogState();
}

class _ApproveInstitutionDialogState extends State<ApproveInstitutionDialog> {
  late final _code = TextEditingController(text: widget.inst.code);
  final _note = TextEditingController();
  String? _codeError;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _code.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final l = context.l;
    final code = _code.text.trim().toLowerCase();
    if (!institutionCodeRe.hasMatch(code)) {
      setState(() => _codeError = l.ownCodeInvalid);
      return;
    }
    setState(() {
      _busy = true;
      _codeError = null;
      _error = null;
    });
    try {
      final r = await widget.api.approve(widget.inst, code: code, note: _note.text);
      if (mounted) Navigator.pop(context, r.code.isEmpty ? PlatformInstitution({...widget.inst.raw, 'code': code}) : r);
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      if (e.code == 'duplicate_code') {
        setState(() => _codeError = l.ownCodeTaken);
      } else if (e.code == 'not_pending' || e.code == 'not_found') {
        setState(() => _error = l.ownAlreadyDecided);
      } else {
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final i = widget.inst;
    return AlertDialog(
      title: Text(l.ownApproveTitle),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(i.name, style: Theme.of(context).textTheme.titleMedium),
            Text([l.institutionType(i.type), i.city, i.principalName].whereType<String>().join(' • ')),
            const SizedBox(height: 16),
            TextField(
              key: const Key('approve-code'),
              controller: _code,
              textDirection: TextDirection.ltr,
              autocorrect: false,
              enabled: !_busy,
              decoration: InputDecoration(labelText: l.ownCode, helperText: l.ownCodeHint, errorText: _codeError, border: const OutlineInputBorder()),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('approve-note'),
              controller: _note,
              maxLines: 2,
              maxLength: 1000,
              enabled: !_busy,
              decoration: InputDecoration(labelText: l.ownApproveNote, border: const OutlineInputBorder()),
            ),
            Text(l.ownApproveInfo, style: Theme.of(context).textTheme.bodySmall),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(
                _error!,
                key: const Key('approve-error'),
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: _busy ? null : () => Navigator.pop(context), child: Text(l.cancel)),
        FilledButton(
          key: const Key('approve-confirm'),
          style: FilledButton.styleFrom(backgroundColor: Colors.green.shade700),
          onPressed: _busy ? null : _submit,
          child: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(l.ownApprove),
        ),
      ],
    );
  }
}

/// Reject an application with a reason (3+ characters, required by the server). Pops `true`.
class RejectInstitutionDialog extends StatefulWidget {
  const RejectInstitutionDialog({super.key, required this.inst, required this.api});
  final PlatformInstitution inst;
  final PlatformApi api;
  @override
  State<RejectInstitutionDialog> createState() => _RejectInstitutionDialogState();
}

class _RejectInstitutionDialogState extends State<RejectInstitutionDialog> {
  final _note = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final l = context.l;
    final note = _note.text.trim();
    if (note.length < 3) {
      setState(() => _error = l.ownRejectTooShort);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.reject(widget.inst.id, note);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      // 404 here means the application is no longer pending
      if (e is ApiError && e.code == 'not_found') {
        setState(() => _error = l.ownAlreadyDecided);
      } else {
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return AlertDialog(
      title: Text(l.ownRejectTitle),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.inst.name, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 16),
            TextField(
              key: const Key('reject-note'),
              controller: _note,
              autofocus: true,
              maxLines: 3,
              maxLength: 1000,
              enabled: !_busy,
              decoration: InputDecoration(labelText: l.ownRejectReason, errorText: _error, border: const OutlineInputBorder()),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: _busy ? null : () => Navigator.pop(context), child: Text(l.cancel)),
        FilledButton(
          key: const Key('reject-confirm'),
          style: FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error),
          onPressed: _busy ? null : _submit,
          child: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(l.ownReject),
        ),
      ],
    );
  }
}
