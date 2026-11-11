import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Access + refresh token pair.
class Tokens {
  const Tokens(this.access, this.refresh);
  final String access;
  final String refresh;
}

/// Where tokens live. Production uses the platform keystore/keychain.
abstract class TokenStore {
  Future<Tokens?> read();
  Future<void> write(Tokens tokens);
  Future<void> clear();
}

class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage])
      : _s = storage ??
            const FlutterSecureStorage(
              iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
            );

  final FlutterSecureStorage _s;
  static const _kAccess = 'access_token';
  static const _kRefresh = 'refresh_token';

  @override
  Future<Tokens?> read() async {
    try {
      final a = await _s.read(key: _kAccess);
      final r = await _s.read(key: _kRefresh);
      if (a == null || r == null) return null;
      return Tokens(a, r);
    } catch (_) {
      // corrupted keystore entry (e.g. after a backup restore): treat as logged out
      await clear();
      return null;
    }
  }

  @override
  Future<void> write(Tokens tokens) async {
    await _s.write(key: _kAccess, value: tokens.access);
    await _s.write(key: _kRefresh, value: tokens.refresh);
  }

  @override
  Future<void> clear() async {
    try {
      await _s.delete(key: _kAccess);
      await _s.delete(key: _kRefresh);
    } catch (_) {}
  }
}

/// In-memory store, used by tests.
class MemoryTokenStore implements TokenStore {
  MemoryTokenStore([this.tokens]);
  Tokens? tokens;
  @override
  Future<Tokens?> read() async => tokens;
  @override
  Future<void> write(Tokens t) async => tokens = t;
  @override
  Future<void> clear() async => tokens = null;
}
