import 'package:google_sign_in/google_sign_in.dart';

import 'api_error.dart';

/// Google Sign-In → ID token, which the API verifies at `POST /api/auth/google`.
///
/// `GOOGLE_SERVER_CLIENT_ID` (the *Web* OAuth client id; its `aud` must be listed in the
/// backend's GOOGLE_CLIENT_IDS) is required on Android to receive an ID token.
/// `GOOGLE_IOS_CLIENT_ID` is optional when `GIDClientID` is set in ios/Runner/Info.plist.
class GoogleAuth {
  static const _serverClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');
  static const _iosClientId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');

  bool _initialized = false;

  Future<void> _init() async {
    if (_initialized) return;
    await GoogleSignIn.instance.initialize(
      clientId: _iosClientId.isEmpty ? null : _iosClientId,
      serverClientId: _serverClientId.isEmpty ? null : _serverClientId,
    );
    _initialized = true;
  }

  /// Returns the ID token, or null if the user cancelled.
  Future<String?> idToken() async {
    try {
      await _init();
      if (!GoogleSignIn.instance.supportsAuthenticate()) throw ApiError(code: 'google_unavailable');
      final account = await GoogleSignIn.instance.authenticate();
      final token = account.authentication.idToken;
      if (token == null) throw ApiError(code: 'google_unavailable');
      return token;
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) return null;
      throw ApiError(code: 'google_unavailable', message: e.description);
    } on ApiError {
      rethrow;
    } catch (e) {
      throw ApiError(code: 'google_unavailable', message: e.toString());
    }
  }

  Future<void> signOut() async {
    if (!_initialized) return;
    try {
      await GoogleSignIn.instance.signOut();
    } catch (_) {}
  }
}
