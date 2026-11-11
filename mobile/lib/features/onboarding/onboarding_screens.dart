import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_error.dart';
import '../../core/dates.dart';
import '../../core/error_text.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import '../auth/google_flow.dart';
import '../settings/language_menu.dart';
import 'signup_draft.dart';

const _e164Hint = '+963912345678';

IconData roleIcon(SignupRole r) => switch (r) {
      SignupRole.parent => Icons.family_restroom,
      SignupRole.student => Icons.backpack_outlined,
      SignupRole.teacher => Icons.co_present_outlined,
      SignupRole.staff => Icons.badge_outlined,
      SignupRole.principal => Icons.account_balance_outlined,
    };

// ====================================================================== "who are you?"
/// Step 1 after a Google sign-in without an account: the person chooses who they are.
class RolePickerScreen extends StatelessWidget {
  const RolePickerScreen({super.key, required this.signup});
  final GoogleSignup signup;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final firstName = signup.fullName.trim().split(RegExp(r'\s+')).first;
    final colors = [
      (t.colorScheme.primaryContainer, t.colorScheme.onPrimaryContainer),
      (t.colorScheme.secondaryContainer, t.colorScheme.onSecondaryContainer),
      (t.colorScheme.tertiaryContainer, t.colorScheme.onTertiaryContainer),
    ];
    return Scaffold(
      appBar: AppBar(actions: const [LanguageMenuButton()]),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: ListView(padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
              Text(l.whoAreYouTitle, textAlign: TextAlign.center, style: t.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Text(l.whoAreYouHint(firstName), textAlign: TextAlign.center, style: t.textTheme.bodyLarge),
              if (signup.email.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(l.googleAccountLine(signup.email), textAlign: TextAlign.center, style: t.textTheme.bodySmall),
              ],
              const SizedBox(height: 20),
              for (final (i, role) in SignupRole.values.indexed)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Card(
                    key: Key('role-${role.name}'),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => context.push('/onboarding/${role.name}', extra: signup),
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Row(children: [
                          CircleAvatar(
                            radius: 28,
                            backgroundColor: colors[i % colors.length].$1,
                            child: Icon(roleIcon(role), size: 30, color: colors[i % colors.length].$2),
                          ),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(l.roleCardTitle(role.name), style: t.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
                              const SizedBox(height: 2),
                              Text(l.roleCardHint(role.name), style: t.textTheme.bodyMedium),
                            ]),
                          ),
                          const Icon(Icons.chevron_right),
                        ]),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}

// ====================================================================== form per role
/// Step 2: the short form for the chosen role, sent to `POST /auth/google/register`.
class SignupFormScreen extends StatefulWidget {
  const SignupFormScreen({super.key, required this.signup, required this.role});
  final GoogleSignup signup;
  final SignupRole role;
  @override
  State<SignupFormScreen> createState() => _SignupFormScreenState();
}

class _SignupFormScreenState extends State<SignupFormScreen> {
  final _form = GlobalKey<FormState>();
  late final SignupDraft _draft;
  late final TextEditingController _name;
  final _phone = TextEditingController();
  final _studentNo = TextEditingController();
  final _childNos = <TextEditingController>[];
  final _newName = TextEditingController();
  final _newCountry = TextEditingController();
  final _newCity = TextEditingController();
  final _newPhone = TextEditingController();
  final _newAddress = TextEditingController();
  List<SignupIssue> _issues = const [];
  bool _submitted = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _draft = SignupDraft(signupToken: widget.signup.signupToken, role: widget.role, fullName: widget.signup.fullName);
    _name = TextEditingController(text: widget.signup.fullName);
    if (widget.role == SignupRole.parent) _addChild();
  }

  @override
  void dispose() {
    for (final c in [_name, _phone, _studentNo, _newName, _newCountry, _newCity, _newPhone, _newAddress, ..._childNos]) {
      c.dispose();
    }
    super.dispose();
  }

  void _addChild() {
    _draft.children.add(ChildDraft());
    _childNos.add(TextEditingController());
  }

  void _removeChild(int i) {
    setState(() {
      _draft.children.removeAt(i);
      _childNos.removeAt(i).dispose();
      if (_submitted) _issues = _draft.validate();
    });
  }

  void _sync() {
    _draft
      ..fullName = _name.text
      ..phone = _phone.text
      ..studentNo = _studentNo.text
      ..locale = context.lang
      ..newName = _newName.text
      ..newCountry = _newCountry.text
      ..newCity = _newCity.text
      ..newPhone = _newPhone.text
      ..newAddress = _newAddress.text;
    for (var i = 0; i < _childNos.length; i++) {
      _draft.children[i].studentNo = _childNos[i].text;
    }
  }

  bool _has(SignupIssueKind k, [int? child]) => _issues.contains(SignupIssue(k, child));

  Future<void> _submit() async {
    _sync();
    setState(() {
      _submitted = true;
      _issues = _draft.validate();
    });
    final fieldsOk = _form.currentState!.validate();
    if (!fieldsOk || _issues.isNotEmpty) return;
    setState(() => _busy = true);
    try {
      final r = await context.session.registerWithGoogle(_draft.toPayload());
      if (!mounted) return;
      context.go('/pending', extra: PendingRegistration(r));
    } on ApiError catch (e) {
      if (!mounted) return;
      showError(context, e);
      if (e.code == 'signup_expired') context.go('/login');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDob(int i) async {
    final now = DateTime.now();
    final last = dateOnly(now).subtract(const Duration(days: 1));
    final current = _draft.children[i].dateOfBirth;
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime(now.year - 40),
      lastDate: last,
      initialDate: current ?? DateTime(now.year - 10, now.month, 1),
      initialEntryMode: DatePickerEntryMode.calendarOnly,
      helpText: context.l.dateOfBirth,
    );
    if (picked == null || !mounted) return;
    setState(() {
      _draft.children[i].dateOfBirth = picked;
      if (_submitted) {
        _sync();
        _issues = _draft.validate();
      }
    });
  }

  InputDecoration _deco(String label, {String? hint, IconData? icon, String? helper}) => InputDecoration(
        labelText: label,
        hintText: hint,
        helperText: helper,
        helperMaxLines: 2,
        prefixIcon: icon == null ? null : Icon(icon),
        border: const OutlineInputBorder(),
      );

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    const gap = SizedBox(height: 12);
    final titleKey = _draft.isDoctor ? 'doctor' : widget.role.name;
    return Scaffold(
      appBar: AppBar(title: Text(l.signupFormTitle(titleKey))),
      body: Form(
        key: _form,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(padding: const EdgeInsets.all(20), children: [
              if (_draft.isPrincipal) ..._principalFields(l, t, gap) else ..._institutionFields(l, t),
              const SizedBox(height: 20),
              _SectionTitle(l.yourDetails),
              TextFormField(
                key: const Key('signup-name'),
                controller: _name,
                textCapitalization: TextCapitalization.words,
                decoration: _deco(l.fullName, icon: Icons.person_outline),
                validator: (_) => _has(SignupIssueKind.nameInvalid) ? l.fullNameInvalid : null,
              ),
              gap,
              TextFormField(
                key: const Key('signup-phone'),
                controller: _phone,
                keyboardType: TextInputType.phone,
                textDirection: TextDirection.ltr,
                decoration: _deco('${l.phone} (${l.optional})', hint: _e164Hint, icon: Icons.phone_outlined),
                validator: (_) => _has(SignupIssueKind.phoneInvalid) ? l.phoneInvalid : null,
              ),
              if (widget.role == SignupRole.student) ...[
                gap,
                TextFormField(
                  key: const Key('signup-student-no'),
                  controller: _studentNo,
                  textDirection: TextDirection.ltr,
                  decoration: _deco('${l.studentNo} (${l.optional})', icon: Icons.numbers, helper: l.studentNoHint),
                ),
              ],
              if (widget.role == SignupRole.parent) ..._childrenFields(l, t),
              const SizedBox(height: 24),
              FilledButton.icon(
                key: const Key('signup-submit'),
                onPressed: _busy ? null : _submit,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                icon: _busy
                    ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.send_outlined),
                label: Text(l.signupSubmit),
              ),
            ]),
          ),
        ),
      ),
    );
  }

  List<Widget> _institutionFields(AppLocalizations l, ThemeData t) => [
        _SectionTitle(l.yourInstitution),
        InstitutionPicker(
          selected: _draft.institution,
          errorText: _has(SignupIssueKind.noInstitution) ? l.chooseInstitutionRequired : null,
          onChanged: (inst) => setState(() {
            _draft.institution = inst;
            if (_submitted) {
              _sync();
              _issues = _draft.validate();
            }
          }),
        ),
        if (_draft.isDoctor) ...[
          const SizedBox(height: 8),
          Row(children: [
            Icon(Icons.info_outline, size: 18, color: t.colorScheme.primary),
            const SizedBox(width: 6),
            Expanded(child: Text(l.doctorAtUniversity, style: t.textTheme.bodySmall)),
          ]),
        ],
      ];

  List<Widget> _principalFields(AppLocalizations l, ThemeData t, Widget gap) => [
        Card(
          color: t.colorScheme.secondaryContainer,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(children: [
              Icon(Icons.account_balance_outlined, color: t.colorScheme.onSecondaryContainer),
              const SizedBox(width: 12),
              Expanded(child: Text(l.newInstitutionInfo, style: TextStyle(color: t.colorScheme.onSecondaryContainer))),
            ]),
          ),
        ),
        gap,
        TextFormField(
          key: const Key('new-inst-name'),
          controller: _newName,
          decoration: _deco(l.newInstitutionName, icon: Icons.apartment),
          validator: (_) => _has(SignupIssueKind.newInstitutionNameInvalid) ? l.newInstitutionNameInvalid : null,
        ),
        gap,
        Text(l.institutionTypeLabel, style: t.textTheme.labelLarge),
        const SizedBox(height: 6),
        SegmentedButton<String>(
          key: const Key('new-inst-type'),
          segments: [
            ButtonSegment(value: 'school', icon: const Icon(Icons.school_outlined), label: Text(l.institutionType('school'))),
            ButtonSegment(value: 'university', icon: const Icon(Icons.account_balance), label: Text(l.institutionType('university'))),
          ],
          selected: {_draft.newType},
          onSelectionChanged: (v) => setState(() => _draft.newType = v.first),
        ),
        gap,
        Row(children: [
          Expanded(child: TextFormField(key: const Key('new-inst-country'), controller: _newCountry, decoration: _deco(l.country, icon: Icons.public))),
          const SizedBox(width: 12),
          Expanded(child: TextFormField(key: const Key('new-inst-city'), controller: _newCity, decoration: _deco(l.city))),
        ]),
        gap,
        TextFormField(
          key: const Key('new-inst-phone'),
          controller: _newPhone,
          keyboardType: TextInputType.phone,
          textDirection: TextDirection.ltr,
          decoration: _deco('${l.institutionPhone} (${l.optional})', icon: Icons.call_outlined),
          validator: (_) => _has(SignupIssueKind.newInstitutionPhoneInvalid) ? l.errValidation : null,
        ),
        gap,
        TextFormField(
          key: const Key('new-inst-address'),
          controller: _newAddress,
          maxLines: 2,
          decoration: _deco('${l.address} (${l.optional})', icon: Icons.location_on_outlined),
        ),
      ];

  List<Widget> _childrenFields(AppLocalizations l, ThemeData t) => [
        const SizedBox(height: 20),
        _SectionTitle(l.childrenTitle),
        Card(
          color: t.colorScheme.surfaceContainerHighest,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(Icons.verified_user_outlined, color: t.colorScheme.primary),
              const SizedBox(width: 10),
              Expanded(child: Text(l.childrenExplain)),
            ]),
          ),
        ),
        const SizedBox(height: 8),
        for (var i = 0; i < _draft.children.length; i++) _childCard(l, t, i),
        if (_has(SignupIssueKind.noChildren) || _has(SignupIssueKind.tooManyChildren))
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Text(
              _has(SignupIssueKind.noChildren) ? l.noChildrenError : l.tooManyChildren,
              key: const Key('children-error'),
              style: TextStyle(color: t.colorScheme.error),
            ),
          ),
        if (_draft.children.length < SignupDraft.maxChildren)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              key: const Key('add-child'),
              onPressed: () => setState(() {
                _addChild();
                if (_submitted) {
                  _sync();
                  _issues = _draft.validate();
                }
              }),
              icon: const Icon(Icons.person_add_alt_1_outlined),
              label: Text(l.addChild),
            ),
          ),
      ];

  Widget _childCard(AppLocalizations l, ThemeData t, int i) {
    final c = _draft.children[i];
    final dobError = _has(SignupIssueKind.childDobMissing, i)
        ? l.childDobRequired
        : (_has(SignupIssueKind.childDobInFuture, i) ? l.childDobFuture : null);
    return Card(
      key: Key('child-$i'),
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Icon(Icons.child_care, color: t.colorScheme.primary),
            const SizedBox(width: 8),
            Expanded(child: Text(l.childNumber(i + 1), style: t.textTheme.titleSmall)),
            IconButton(
              key: Key('remove-child-$i'),
              tooltip: l.removeChild,
              onPressed: () => _removeChild(i),
              icon: const Icon(Icons.delete_outline),
            ),
          ]),
          TextFormField(
            key: Key('child-no-$i'),
            controller: _childNos[i],
            textDirection: TextDirection.ltr,
            decoration: _deco(l.studentNo, icon: Icons.numbers),
            validator: (_) => _has(SignupIssueKind.childStudentNoMissing, i)
                ? l.fieldRequired
                : (_has(SignupIssueKind.childDuplicate, i) ? l.childDuplicate : null),
          ),
          const SizedBox(height: 10),
          InkWell(
            key: Key('child-dob-$i'),
            onTap: () => _pickDob(i),
            borderRadius: BorderRadius.circular(4),
            child: InputDecorator(
              decoration: _deco(l.dateOfBirth, icon: Icons.cake_outlined).copyWith(errorText: dobError),
              isEmpty: c.dateOfBirth == null,
              child: Text(c.dateOfBirth == null ? '' : formatDate(c.dateOfBirth!, l.localeName)),
            ),
          ),
          const SizedBox(height: 10),
          Text(l.relationLabel, style: t.textTheme.labelLarge),
          const SizedBox(height: 6),
          SegmentedButton<String>(
            key: Key('child-relation-$i'),
            showSelectedIcon: false,
            segments: [for (final r in ['father', 'mother', 'guardian']) ButtonSegment(value: r, label: Text(l.relationName(r)))],
            selected: {c.relation},
            onSelectionChanged: (v) => setState(() => c.relation = v.first),
          ),
        ]),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Text(text, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
      );
}

// ====================================================================== institution search
/// Debounced search of institutions that accept sign-ups (`GET /auth/institutions`).
class InstitutionPicker extends StatefulWidget {
  const InstitutionPicker({super.key, required this.selected, required this.onChanged, this.errorText});
  final InstitutionOption? selected;
  final ValueChanged<InstitutionOption?> onChanged;
  final String? errorText;

  static const debounce = Duration(milliseconds: 350);

  @override
  State<InstitutionPicker> createState() => _InstitutionPickerState();
}

class _InstitutionPickerState extends State<InstitutionPicker> {
  final _q = TextEditingController();
  Timer? _timer;
  int _seq = 0;
  bool _loading = false;
  List<InstitutionOption>? _results;
  Object? _error;

  @override
  void dispose() {
    _timer?.cancel();
    _q.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    _timer?.cancel();
    if (v.trim().length < 2) {
      _seq++;
      setState(() {
        _results = null;
        _loading = false;
        _error = null;
      });
      return;
    }
    _timer = Timer(InstitutionPicker.debounce, () => _search(v));
  }

  Future<void> _search(String v) async {
    final seq = ++_seq;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await context.session.searchInstitutions(v);
      if (!mounted || seq != _seq) return; // a newer query is on its way
      setState(() => _results = list.map(InstitutionOption.fromJson).toList());
    } catch (e) {
      if (mounted && seq == _seq) setState(() => _error = e);
    } finally {
      if (mounted && seq == _seq) setState(() => _loading = false);
    }
  }

  Widget _badge(BuildContext context, InstitutionOption o) {
    final t = Theme.of(context);
    final bg = o.isUniversity ? t.colorScheme.tertiaryContainer : t.colorScheme.primaryContainer;
    final fg = o.isUniversity ? t.colorScheme.onTertiaryContainer : t.colorScheme.onPrimaryContainer;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Text(context.l.institutionType(o.type), style: t.textTheme.labelSmall?.copyWith(color: fg)),
    );
  }

  String _place(InstitutionOption o) =>
      [o.city, o.country].where((s) => s.isNotEmpty).join(context.lang == 'ar' ? '، ' : ', ');

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final sel = widget.selected;
    if (sel != null) {
      return Card(
        key: const Key('institution-selected'),
        color: t.colorScheme.primaryContainer.withValues(alpha: 0.4),
        child: ListTile(
          leading: Icon(sel.isUniversity ? Icons.account_balance : Icons.school, color: t.colorScheme.primary),
          title: Text(sel.name, style: const TextStyle(fontWeight: FontWeight.bold)),
          subtitle: Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
              _badge(context, sel),
              if (_place(sel).isNotEmpty) Text(_place(sel)),
            ]),
          ),
          trailing: TextButton(
            key: const Key('institution-change'),
            onPressed: () => widget.onChanged(null),
            child: Text(l.changeInstitution),
          ),
        ),
      );
    }
    final results = _results;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(
        key: const Key('institution-search'),
        controller: _q,
        onChanged: _onChanged,
        textInputAction: TextInputAction.search,
        decoration: InputDecoration(
          labelText: l.institutionSearchLabel,
          hintText: l.institutionSearchHint,
          prefixIcon: const Icon(Icons.search),
          suffixIcon: _loading ? const Padding(padding: EdgeInsets.all(12), child: SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))) : null,
          errorText: widget.errorText,
          border: const OutlineInputBorder(),
        ),
      ),
      if (_error != null)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(errorText(l, _error!), style: TextStyle(color: t.colorScheme.error)),
        )
      else if (results != null && results.isEmpty && !_loading)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(l.institutionSearchEmpty, key: const Key('institution-empty'), style: t.textTheme.bodySmall),
        )
      else if (results != null)
        Card(
          margin: const EdgeInsets.only(top: 6),
          child: Column(children: [
            for (final o in results)
              ListTile(
                key: Key('institution-${o.code}'),
                leading: Icon(o.isUniversity ? Icons.account_balance : Icons.school_outlined),
                title: Text(o.name),
                subtitle: _place(o).isEmpty ? null : Text(_place(o)),
                trailing: _badge(context, o),
                onTap: () {
                  FocusScope.of(context).unfocus();
                  widget.onChanged(o);
                },
              ),
          ]),
        ),
    ]);
  }
}

// ====================================================================== waiting for approval
/// Shown after a Google sign-up, and whenever Google sign-in answers `account_pending_approval`.
class PendingApprovalScreen extends StatefulWidget {
  const PendingApprovalScreen({super.key, this.registration});

  /// The sign-up answer; null when arriving from a later sign-in (then the locally kept one is used).
  final PendingRegistration? registration;

  @override
  State<PendingApprovalScreen> createState() => _PendingApprovalScreenState();
}

class _PendingApprovalScreenState extends State<PendingApprovalScreen> {
  bool _busy = false;
  PendingRegistration? _reg;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_reg == null) {
      final stored = context.services.store.pendingSignup;
      _reg = widget.registration ?? (stored == null ? null : PendingRegistration(stored));
    }
  }

  Future<void> _checkAgain() async {
    setState(() => _busy = true);
    try {
      final r = await runGoogleSignIn(context);
      if (!mounted) return;
      switch (r.outcome) {
        case GoogleOutcome.pending:
          showOk(context, context.l.stillPending);
        case GoogleOutcome.signupRequired:
          // e.g. the request was declined and removed: start over
          context.go('/onboarding', extra: r.signup);
        case GoogleOutcome.signedIn:
        case GoogleOutcome.cancelled:
          break; // signed in → the router opens the home screen
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _signOut() async {
    await context.session.abandonPendingSignup();
    if (mounted) context.go('/login');
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final reg = _reg;
    final String body;
    if (reg == null) {
      body = l.pendingGeneric;
    } else if (reg.waitsForPlatform) {
      body = l.pendingByPlatform(reg.institutionName);
    } else {
      body = l.pendingByInstitution(reg.institutionName);
    }
    final links = reg?.childLinks ?? const [];
    return Scaffold(
      appBar: AppBar(automaticallyImplyLeading: false, actions: const [LanguageMenuButton()]),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: ListView(padding: const EdgeInsets.fromLTRB(24, 8, 24, 24), children: [
              Center(
                child: CircleAvatar(
                  radius: 44,
                  backgroundColor: t.colorScheme.tertiaryContainer,
                  child: Icon(Icons.hourglass_top_rounded, size: 48, color: t.colorScheme.onTertiaryContainer),
                ),
              ),
              const SizedBox(height: 16),
              Text(l.pendingTitle, key: const Key('pending-title'), textAlign: TextAlign.center, style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
              const SizedBox(height: 12),
              Text(body, key: const Key('pending-body'), textAlign: TextAlign.center, style: t.textTheme.bodyLarge),
              if (reg != null) ...[
                const SizedBox(height: 16),
                Card(
                  child: ListTile(
                    leading: Icon(reg.isUniversity ? Icons.account_balance : Icons.school, color: t.colorScheme.primary),
                    title: Text(reg.institutionName),
                    subtitle: Text(l.pendingAs(l.roleName(reg.role))),
                  ),
                ),
              ],
              if (reg?.studentNoTaken ?? false)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Row(children: [
                    Icon(Icons.info_outline, size: 18, color: Colors.orange.shade800),
                    const SizedBox(width: 6),
                    Expanded(child: Text(l.studentNoTakenNote, key: const Key('student-no-taken'), style: t.textTheme.bodyMedium)),
                  ]),
                ),
              if (links.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(l.childrenTitle, style: t.textTheme.titleMedium),
                const SizedBox(height: 4),
                for (final c in links)
                  ListTile(
                    key: Key('child-link-${c.studentNo}'),
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(c.found ? Icons.check_circle : Icons.help_outline, color: c.found ? Colors.green.shade700 : Colors.orange.shade800),
                    title: Text(c.found ? l.childFound(c.studentNo) : l.childNotFound(c.studentNo)),
                  ),
              ],
              const SizedBox(height: 24),
              FilledButton.icon(
                key: const Key('pending-check'),
                onPressed: _busy ? null : _checkAgain,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                icon: _busy ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.refresh),
                label: Text(l.checkAgain),
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                key: const Key('pending-signout'),
                onPressed: _busy ? null : _signOut,
                icon: const Icon(Icons.logout),
                label: Text(l.logout),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
