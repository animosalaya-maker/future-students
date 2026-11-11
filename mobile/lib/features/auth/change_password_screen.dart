import 'package:flutter/material.dart';

import '../../widgets/common.dart';

final _strong = RegExp(r'^(?=.*[A-Za-z؀-ۿ])(?=.*\d).{8,}$');

/// Change password; shown forcibly when the account has `must_change_password`.
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key, this.forced = false});
  final bool forced;
  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await context.session.changePassword(_current.text, _next.text);
      if (!mounted) return;
      showOk(context, context.l.passwordChanged);
      if (!widget.forced && Navigator.of(context).canPop()) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    const gap = SizedBox(height: 12);
    return Scaffold(
      appBar: AppBar(
        title: Text(l.changePassword),
        automaticallyImplyLeading: !widget.forced,
        actions: [if (widget.forced) TextButton(onPressed: () => context.session.logout(), child: Text(l.logout))],
      ),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (widget.forced) Card(child: Padding(padding: const EdgeInsets.all(12), child: Text(l.mustChangePassword))),
          gap,
          TextFormField(
            controller: _current,
            obscureText: true,
            decoration: InputDecoration(labelText: l.currentPassword, border: const OutlineInputBorder()),
          ),
          gap,
          TextFormField(
            controller: _next,
            obscureText: true,
            decoration: InputDecoration(labelText: l.newPassword, helperText: l.passwordRules, border: const OutlineInputBorder()),
            validator: (v) => _strong.hasMatch(v ?? '') ? null : l.passwordRules,
          ),
          gap,
          TextFormField(
            controller: _confirm,
            obscureText: true,
            decoration: InputDecoration(labelText: l.confirmPassword, border: const OutlineInputBorder()),
            validator: (v) => v == _next.text ? null : l.passwordsDontMatch,
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _busy ? null : _submit,
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
            child: _busy ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2)) : Text(l.save),
          ),
        ]),
      ),
    );
  }
}
