import 'package:flutter/material.dart';

import '../../core/api_error.dart';
import '../../core/models.dart';
import '../../widgets/common.dart';
import '../onboarding/signup_draft.dart';

enum GoogleOutcome {
  /// The Google dialog (or the institution choice) was cancelled.
  cancelled,

  /// Signed in: the session is logged in and the router moves on.
  signedIn,

  /// No account yet: continue with the "who are you?" onboarding ([GoogleResult.signup]).
  signupRequired,

  /// The account exists but waits for approval (`403 account_pending_approval`).
  pending,
}

class GoogleResult {
  const GoogleResult(this.outcome, [this.signup]);
  final GoogleOutcome outcome;
  final GoogleSignup? signup;
}

/// Lets the user pick one of several institutions that hold an account for the same identity
/// (`409 choose_institution`). Returns the institution code, or null when dismissed.
Future<String?> chooseInstitutionDialog(BuildContext context, List<Map<String, dynamic>> options) {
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

/// Google sign-in end to end: gets an ID token once, answers `choose_institution` with the same
/// token, and turns the two sign-up answers into outcomes instead of errors. Other failures throw
/// an [ApiError].
Future<GoogleResult> runGoogleSignIn(BuildContext context) async {
  final session = context.session;
  final token = await context.services.google.idToken();
  if (token == null) return const GoogleResult(GoogleOutcome.cancelled);
  String? institutionCode;
  while (true) {
    try {
      await session.loginWithGoogle(idToken: token, institutionCode: institutionCode);
      return const GoogleResult(GoogleOutcome.signedIn);
    } on ApiError catch (e) {
      if (e.code == 'choose_institution' && institutionCode == null) {
        if (!context.mounted) return const GoogleResult(GoogleOutcome.cancelled);
        institutionCode = await chooseInstitutionDialog(context, e.detailsList);
        if (institutionCode == null) return const GoogleResult(GoogleOutcome.cancelled);
        continue;
      }
      final signup = GoogleSignup.fromError(e);
      if (signup != null) return GoogleResult(GoogleOutcome.signupRequired, signup);
      if (e.code == 'account_pending_approval') return const GoogleResult(GoogleOutcome.pending);
      rethrow;
    }
  }
}
