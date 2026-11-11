import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_error.dart';
import '../../core/error_text.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import '../settings/language_menu.dart';

final _phoneRe = RegExp(r'^\+[1-9]\d{6,14}$');

/// Sign in with email/phone + password, an SMS code, or Google.
/// Handles `choose_institution` (409) by asking which institution and retrying.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  final _phone = TextEditingController();
  final _code = TextEditingController();

  bool _smsMode = false;
  bool _codeSent = false;
  String? _devCode;
  bool _busy = false;
  bool _obscure = true;
  String? _error;

  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    _phone.dispose();
    _code.dispose();
    super.dispose();
  }

  /// Runs a sign-in call; on `choose_institution` lets the user pick and runs it again with the code.
  Future<void> _run(Future<void> Function(String? institutionCode) attempt) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      try {
        await attempt(null);
      } on ApiError catch (e) {
        if (e.code != 'choose_institution') rethrow;
        if (!mounted) return;
        final code = await _chooseInstitution(e.detailsList);
        if (code == null) return;
        await attempt(code);
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorText(context.l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String?> _chooseInstitution(List<Map<String, dynamic>> options) {
    final l = context.l;
    return showDialog<String>(
      context: context,
      builder: (c) => SimpleDialog(
        title: Text(l.chooseInstitution),
        children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: 24), child: Text(l.chooseInstitutionHint)),
          const SizedBox(height: 8),
          for (final o in options)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(c, str(o['code'])),
              child: ListTile(leading: const Icon(Icons.school_outlined), title: Text(str(o['name'])), subtitle: Text(str(o['code']))),
            ),
        ],
      ),
    );
  }

  Future<void> _passwordLogin() async {
    if (!_form.currentState!.validate()) return;
    await _run((code) => context.session.login(_identifier.text, _password.text, institutionCode: code));
  }

  Future<void> _sendCode() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final dev = await context.session.requestOtp(_phone.text);
      setState(() {
        _codeSent = true;
        _devCode = kDebugMode ? dev : null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = errorText(context.l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyCode() async {
    if (!_form.currentState!.validate()) return;
    await _run((code) => context.session.verifyOtp(_phone.text, _code.text, institutionCode: code));
  }

  Future<void> _google() async {
    String? token;
    await _run((code) async {
      // reuse the same Google ID token when retrying with an institution code
      token = await context.session.loginWithGoogle(idToken: token, institutionCode: code);
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    return Scaffold(
      appBar: AppBar(actions: const [LanguageMenuButton()]),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Form(
                key: _form,
                child: AutofillGroup(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Icon(Icons.school_rounded, size: 72, color: t.colorScheme.primary),
                    const SizedBox(height: 8),
                    Text(l.appTitle, textAlign: TextAlign.center, style: t.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
                    const SizedBox(height: 4),
                    Text(l.loginTitle, textAlign: TextAlign.center, style: t.textTheme.titleMedium),
                    const SizedBox(height: 28),
                    if (!_smsMode) ..._passwordFields(l) else ..._smsFields(l),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: t.colorScheme.errorContainer, borderRadius: BorderRadius.circular(8)),
                        child: Text(_error!, key: const Key('login-error'), style: TextStyle(color: t.colorScheme.onErrorContainer)),
                      ),
                    ],
                    const SizedBox(height: 16),
                    TextButton.icon(
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                                _smsMode = !_smsMode;
                                _error = null;
                              }),
                      icon: Icon(_smsMode ? Icons.password : Icons.sms_outlined),
                      label: Text(_smsMode ? l.loginWithPassword : l.loginWithSms),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(children: [
                        const Expanded(child: Divider()),
                        Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: Text(l.orDivider)),
                        const Expanded(child: Divider()),
                      ]),
                    ),
                    OutlinedButton.icon(
                      key: const Key('google-login'),
                      onPressed: _busy ? null : _google,
                      icon: const Text('G', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                      label: Text(l.loginWithGoogle),
                    ),
                    const SizedBox(height: 24),
                    Wrap(alignment: WrapAlignment.center, crossAxisAlignment: WrapCrossAlignment.center, children: [
                      Text(l.noAccount),
                      TextButton(onPressed: () => context.push('/register'), child: Text(l.registerLink)),
                    ]),
                  ]),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _passwordFields(AppLocalizations l) => [
        TextFormField(
          key: const Key('identifier'),
          controller: _identifier,
          keyboardType: TextInputType.emailAddress,
          autofillHints: const [AutofillHints.username, AutofillHints.email],
          textDirection: TextDirection.ltr,
          decoration: InputDecoration(labelText: l.identifierLabel, hintText: l.identifierHint, prefixIcon: const Icon(Icons.person_outline), border: const OutlineInputBorder()),
          validator: (v) => (v == null || v.trim().length < 3) ? l.fieldRequired : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          key: const Key('password'),
          controller: _password,
          obscureText: _obscure,
          autofillHints: const [AutofillHints.password],
          onFieldSubmitted: (_) => _passwordLogin(),
          decoration: InputDecoration(
            labelText: l.passwordLabel,
            prefixIcon: const Icon(Icons.lock_outline),
            border: const OutlineInputBorder(),
            suffixIcon: IconButton(icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off), onPressed: () => setState(() => _obscure = !_obscure)),
          ),
          validator: (v) => (v == null || v.isEmpty) ? l.fieldRequired : null,
        ),
        const SizedBox(height: 20),
        FilledButton(
          key: const Key('login-button'),
          onPressed: _busy ? null : _passwordLogin,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          child: _busy ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2)) : Text(l.loginButton),
        ),
      ];

  List<Widget> _smsFields(AppLocalizations l) => [
        TextFormField(
          controller: _phone,
          enabled: !_codeSent,
          keyboardType: TextInputType.phone,
          textDirection: TextDirection.ltr,
          autofillHints: const [AutofillHints.telephoneNumber],
          decoration: InputDecoration(labelText: l.phoneLabel, hintText: l.phoneHint, prefixIcon: const Icon(Icons.phone_outlined), border: const OutlineInputBorder()),
          validator: (v) => _phoneRe.hasMatch((v ?? '').trim()) ? null : l.phoneInvalid,
        ),
        if (_codeSent) ...[
          const SizedBox(height: 8),
          Text(l.codeSent(_phone.text.trim())),
          if (_devCode != null) Text(l.devCode(_devCode!), style: const TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          TextFormField(
            controller: _code,
            keyboardType: TextInputType.number,
            textDirection: TextDirection.ltr,
            maxLength: 6,
            autofillHints: const [AutofillHints.oneTimeCode],
            decoration: InputDecoration(labelText: l.codeLabel, prefixIcon: const Icon(Icons.pin_outlined), border: const OutlineInputBorder()),
            validator: (v) => RegExp(r'^\d{6}$').hasMatch((v ?? '').trim()) ? null : l.fieldRequired,
            onFieldSubmitted: (_) => _verifyCode(),
          ),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
                onPressed: _busy
                    ? null
                    : () => setState(() {
                          _codeSent = false;
                          _code.clear();
                        }),
                child: Text(l.changeNumber)),
          ),
        ],
        const SizedBox(height: 12),
        FilledButton(
          onPressed: _busy ? null : (_codeSent ? _verifyCode : _sendCode),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          child: _busy
              ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2))
              : Text(_codeSent ? l.verifyCode : l.sendCode),
        ),
      ];
}
