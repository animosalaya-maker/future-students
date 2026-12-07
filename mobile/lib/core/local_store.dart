import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// A cached API response with the time it was stored.
class CachedValue {
  CachedValue(this.data, this.savedAt);
  final dynamic data;
  final DateTime savedAt;
}

/// Non-secret local storage: UI preferences, the last loaded lists (so the app shows something
/// offline) and unsent drafts. Tokens are NOT stored here (see [SecureTokenStore]).
///
/// Cache keys are namespaced by user id so a shared phone never shows another account's data.
class LocalStore {
  LocalStore(this._prefs);
  final SharedPreferences _prefs;

  static Future<LocalStore> open() async => LocalStore(await SharedPreferences.getInstance());

  String? userId;

  // ------------------------------------------------------------ preferences
  String? get locale => _prefs.getString('locale');
  Future<void> setLocale(String code) => _prefs.setString('locale', code);

  String? get selectedChildId => userId == null ? null : _prefs.getString('child.$userId');
  Future<void> setSelectedChildId(String id) async {
    if (userId != null) await _prefs.setString('child.$userId', id);
  }

  /// Profile of the last signed-in user, so the app can start offline.
  Future<void> rememberLastUser(Map<String, dynamic> me) => _prefs.setString('last_user', jsonEncode(me));
  Map<String, dynamic>? readCacheForLastUser() {
    final raw = _prefs.getString('last_user');
    if (raw == null) return null;
    try {
      return Map<String, dynamic>.from(jsonDecode(raw) as Map);
    } catch (_) {
      return null;
    }
  }

  /// The last Google sign-up that is waiting for approval (answer of `/auth/google/register`),
  /// so the waiting screen can still explain it after the app restarts. Not user-namespaced:
  /// nobody is signed in yet. Cleared on a successful sign-in or sign-out.
  Map<String, dynamic>? get pendingSignup {
    final raw = _prefs.getString('pending_signup');
    if (raw == null) return null;
    try {
      return Map<String, dynamic>.from(jsonDecode(raw) as Map);
    } catch (_) {
      return null;
    }
  }

  Future<void> setPendingSignup(Map<String, dynamic>? value) =>
      value == null ? _prefs.remove('pending_signup') : _prefs.setString('pending_signup', jsonEncode(value));

  // ------------------------------------------------------------ response cache
  String _ck(String key) => 'cache.${userId ?? '-'}.$key';

  CachedValue? readCache(String key) {
    final raw = _prefs.getString(_ck(key));
    if (raw == null) return null;
    try {
      final m = jsonDecode(raw) as Map<String, dynamic>;
      return CachedValue(m['d'], DateTime.parse(m['t'] as String));
    } catch (_) {
      return null;
    }
  }

  Future<void> writeCache(String key, dynamic data) async {
    try {
      await _prefs.setString(_ck(key), jsonEncode({'t': DateTime.now().toIso8601String(), 'd': data}));
    } catch (_) {
      // not JSON-encodable or storage full: caching is best effort
    }
  }

  /// Drops cached responses whose key starts with [prefix] (e.g. `timetable.` after a change).
  Future<void> removeCacheWithPrefix(String prefix) async {
    final full = _ck(prefix);
    for (final k in _prefs.getKeys().where((k) => k.startsWith(full)).toList()) {
      await _prefs.remove(k);
    }
  }

  // ------------------------------------------------------------ drafts (kept until sent)
  String _dk(String key) => 'draft.${userId ?? '-'}.$key';

  Map<String, dynamic>? readDraft(String key) {
    final raw = _prefs.getString(_dk(key));
    if (raw == null) return null;
    try {
      return Map<String, dynamic>.from(jsonDecode(raw) as Map);
    } catch (_) {
      return null;
    }
  }

  Future<void> writeDraft(String key, Map<String, dynamic> value) => _prefs.setString(_dk(key), jsonEncode(value));
  Future<void> deleteDraft(String key) => _prefs.remove(_dk(key));

  /// Removes cached responses of the current user (on logout). Drafts are kept on purpose:
  /// an unsent absence request must survive an accidental sign-out.
  Future<void> clearUserCache() async {
    await _prefs.remove('last_user');
    final prefix = 'cache.${userId ?? '-'}.';
    for (final k in _prefs.getKeys().where((k) => k.startsWith(prefix)).toList()) {
      await _prefs.remove(k);
    }
  }
}
