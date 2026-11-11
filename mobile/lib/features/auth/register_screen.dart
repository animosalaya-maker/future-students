import 'package:flutter/material.dart';

import '../../widgets/common.dart';

final _phoneRe = RegExp(r'^\+[1-9]\d{6,14}$');
final _strong = RegExp(r'^(?=.*[A-Za-z؀-ۿ])(?=.*\d).{8,}$');

/// Self registration with an institution code (`POST /auth/register`). The account stays
/// `pending` until the administration approves it.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});
  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _code = TextEditingController();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _studentNo = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  String _role = 'parent';
  bool _busy = false;
  bool _done = false;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await context.services.api.post('/auth/register', data: {
        'institution_code': _code.text.trim().toLowerCase(),
        'role': _role,
        'full_name': _name.text.trim(),
        if (_email.text.trim().isNotEmpty) 'email': _email.text.trim(),
        if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim(),
        'password': _password.text,
        if (_role == 'student' && _studentNo.text.trim().isNotEmpty) 'student_no': _studentNo.text.trim(),
      });
      setState(() => _done = true);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    if (_done) {
      return Scaffold(
        appBar: AppBar(title: Text(l.registerTitle)),
        body: MessageView(
          icon: Icons.mark_email_read_outlined,
          text: '${l.registrationPendingTitle}\n\n${l.registrationPendingBody}',
          action: FilledButton(onPressed: () => Navigator.of(context).pop(), child: Text(l.backToLogin)),
        ),
      );
    }
    InputDecoration deco(String label, {String? hint, IconData? icon}) =>
        InputDecoration(labelText: label, hintText: hint, prefixIcon: icon == null ? null : Icon(icon), border: const OutlineInputBorder());
    const gap = SizedBox(height: 12);
    return Scaffold(
      appBar: AppBar(title: Text(l.registerTitle)),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          Card(child: Padding(padding: const EdgeInsets.all(12), child: Text(l.registerInfo))),
          gap,
          TextFormField(
            controller: _code,
            textDirection: TextDirection.ltr,
            decoration: deco(l.institutionCode, hint: 'demo-school', icon: Icons.apartment),
            validator: (v) => (v ?? '').trim().length < 2 ? l.fieldRequired : null,
          ),
          gap,
          DropdownButtonFormField<String>(
            initialValue: _role,
            decoration: deco(l.roleLabel, icon: Icons.badge_outlined),
            items: [for (final r in ['parent', 'student', 'teacher', 'professor']) DropdownMenuItem(value: r, child: Text(l.roleName(r)))],
            onChanged: (v) => setState(() => _role = v ?? 'parent'),
          ),
          gap,
          TextFormField(controller: _name, decoration: deco(l.fullName, icon: Icons.person_outline), validator: (v) => (v ?? '').trim().length < 3 ? l.fieldRequired : null),
          gap,
          TextFormField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            textDirection: TextDirection.ltr,
            decoration: deco(l.email, icon: Icons.alternate_email),
            validator: (v) {
              final e = (v ?? '').trim();
              if (e.isEmpty && _phone.text.trim().isEmpty) return l.emailOrPhoneRequired;
              if (e.isNotEmpty && !e.contains('@')) return l.errValidation;
              return null;
            },
          ),
          gap,
          TextFormField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            decoration: deco(l.phone, hint: l.phoneHint, icon: Icons.phone_outlined),
            validator: (v) {
              final p = (v ?? '').trim();
              if (p.isNotEmpty && !_phoneRe.hasMatch(p)) return l.phoneInvalid;
              return null;
            },
          ),
          if (_role == 'student') ...[gap, TextFormField(controller: _studentNo, decoration: deco('${l.studentNo} (${l.optional})', icon: Icons.numbers))],
          gap,
          TextFormField(
            controller: _password,
            obscureText: true,
            decoration: deco(l.passwordLabel, hint: l.passwordRules, icon: Icons.lock_outline),
            validator: (v) => _strong.hasMatch(v ?? '') ? null : l.passwordRules,
          ),
          gap,
          TextFormField(
            controller: _confirm,
            obscureText: true,
            decoration: deco(l.confirmPassword, icon: Icons.lock_outline),
            validator: (v) => v == _password.text ? null : l.passwordsDontMatch,
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _busy ? null : _submit,
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
            child: _busy ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2)) : Text(l.registerSubmit),
          ),
        ]),
      ),
    );
  }
}
