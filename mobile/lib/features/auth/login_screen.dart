import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_error.dart';
import '../../core/error_text.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import '../settings/language_menu.dart';
import 'google_flow.dart';

final _phoneRe = RegExp(r'^\+[1-9]\d{6,14}$');

/// Sign in with Google (primary; new Google users continue to the "who are you?" onboarding),
/// or with email/phone + password or an SMS code.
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
        final code = await chooseInstitutionDialog(context, e.detailsList);
        if (code == null) return;
        await attempt(code);
      }
    } on ApiError catch (e) {
      if (!mounted) return;
      // a sign-up made with phone + password that is not approved yet: show the waiting screen
      if (e.code == 'account_pending_approval') {
        context.push('/pending');
      } else {
        setState(() => _error = errorText(context.l, e));
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorText(context.l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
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
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await runGoogleSignIn(context);
      if (!mounted) return;
      switch (r.outcome) {
        case GoogleOutcome.signupRequired:
          context.push('/onboarding', extra: r.signup);
        case GoogleOutcome.pending:
          context.push('/pending');
        case GoogleOutcome.signedIn:
        case GoogleOutcome.cancelled:
          break;
      }
    } catch (e) {
      if (mounted) setState(() => _error = errorText(context.l, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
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
                    FilledButton.icon(
                      key: const Key('google-login'),
                      onPressed: _busy ? null : _google,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(60),
                        textStyle: t.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      ),
                      icon: CircleAvatar(
                        radius: 15,
                        backgroundColor: Colors.white,
                        child: Text('G', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: t.colorScheme.primary)),
                      ),
                      label: Text(l.continueWithGoogle),
                    ),
                    const SizedBox(height: 8),
                    Text(l.googleFirstTimeHint, textAlign: TextAlign.center, style: t.textTheme.bodySmall),

                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      child: Row(children: [
                        const Expanded(child: Divider()),
                        Flexible(
                          flex: 3,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            child: Text(l.otherSignInOptions, textAlign: TextAlign.center, style: t.textTheme.bodySmall),
                          ),
                        ),
                        const Expanded(child: Divider()),
                      ]),
                    ),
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
                    const SizedBox(height: 16),
                    // new here without Google: create an account with a mobile number + password
                    Text(l.noAccount, textAlign: TextAlign.center),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      key: const Key('phone-signup'),
                      onPressed: _busy ? null : () => context.push('/signup'),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      ),
                      icon: const Icon(Icons.phone_iphone),
                      label: Text(l.signupWithPhone),
                    ),
                    const SizedBox(height: 4),
                    Text(l.signupWithPhoneHint, textAlign: TextAlign.center, style: t.textTheme.bodySmall),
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
        FilledButton.tonal(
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
        FilledButton.tonal(
          onPressed: _busy ? null : (_codeSent ? _verifyCode : _sendCode),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          child: _busy
              ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2))
              : Text(_codeSent ? l.verifyCode : l.sendCode),
        ),
      ];
}
