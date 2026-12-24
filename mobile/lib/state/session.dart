import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import '../core/api_client.dart';
import '../core/api_error.dart';
import '../core/config.dart';
import '../core/files.dart';
import '../core/google_auth.dart';
import '../core/local_store.dart';
import '../core/models.dart';
import '../core/push_service.dart';
import '../features/onboarding/signup_draft.dart';

enum AuthStatus { unknown, loggedOut, loggedIn }

/// Everything long-lived the screens need.
class Services {
  Services({required this.api, required this.store, required this.push, GoogleAuth? google, FileActions? files})
      : files = files ?? FileActions(api),
        google = google ?? GoogleAuth();
  final ApiClient api;
  final LocalStore store;
  final PushService push;
  final FileActions files;
  final GoogleAuth google;
}

/// Signed-in user, role, language, children (for parents) and the unread badge.
class Session extends ChangeNotifier with WidgetsBindingObserver {
  Session(this.s) {
    s.api.onSessionExpired = _expired;
    _locale = s.store.locale;
  }

  final Services s;
  ApiClient get api => s.api;

  AuthStatus status = AuthStatus.unknown;
  Me? me;
  String? _locale;
  List<Child> children = const [];
  String? _selectedChildId;
  int unread = 0;
  Timer? _poll;

  /// The UI locale: the user's local choice, else their account locale, else Arabic.
  Locale get locale {
    final code = _locale ?? me?.locale ?? 'ar';
    return Locale(AppConfig.supportedLocales.contains(code) ? code : 'ar');
  }

  Child? get selectedChild {
    if (children.isEmpty) return null;
    return children.firstWhere((c) => c.id == _selectedChildId, orElse: () => children.first);
  }

  /// The student whose data is shown: the selected child for parents, self for students.
  String? get viewedStudentId => me == null ? null : (me!.isParent ? selectedChild?.id : (me!.isStudent ? me!.id : null));

  // ------------------------------------------------------------------ startup
  Future<void> bootstrap() async {
    WidgetsBinding.instance.addObserver(this);
    final t = await api.currentTokens();
    if (t == null) {
      status = AuthStatus.loggedOut;
      notifyListeners();
      return;
    }
    try {
      await _loadMe();
    } on ApiError catch (e) {
      if (e.isNetwork) {
        // offline start: use the last known profile so cached screens still work
        final cached = s.store.readCacheForLastUser();
        if (cached != null) {
          me = Me(cached);
          s.store.userId = me!.id;
          _loadChildrenFromCache();
        } else {
          status = AuthStatus.loggedOut;
          notifyListeners();
          return;
        }
      } else {
        await api.clearSession();
        status = AuthStatus.loggedOut;
        notifyListeners();
        return;
      }
    }
    status = AuthStatus.loggedIn;
    notifyListeners();
    _afterSignIn();
  }

  Future<void> _loadMe() async {
    final data = asMap(await api.get('/me'));
    me = Me(data);
    s.store.userId = me!.id;
    await s.store.writeCache('me', data);
    await s.store.rememberLastUser(data);
    if (me!.isParent) await loadChildren();
  }

  Future<void> refreshMe() async {
    await _loadMe();
    notifyListeners();
  }

  // ------------------------------------------------------------------ sign in
  /// Password login. Throws [ApiError] (`choose_institution` carries `details: [{code,name}]`).
  Future<void> login(String identifier, String password, {String? institutionCode}) async {
    final r = await api.post('/auth/login', data: {
      'identifier': identifier.trim(),
      'password': password,
      'institution_code': ?institutionCode,
    });
    await _signedIn(asMap(r));
  }

  /// Returns the dev code when the server runs in development mode.
  Future<String?> requestOtp(String phone) async {
    final r = asMap(await api.post('/auth/otp/request', data: {'phone': phone.trim()}));
    return r['dev_code']?.toString();
  }

  Future<void> verifyOtp(String phone, String code, {String? institutionCode}) async {
    final r = await api.post('/auth/otp/verify', data: {
      'phone': phone.trim(),
      'code': code.trim(),
      'institution_code': ?institutionCode,
    });
    await _signedIn(asMap(r));
  }

  /// Google sign-in. Returns the ID token used (null when the user cancelled the Google dialog).
  /// [idToken] may be passed to retry with an institution code after `choose_institution`.
  ///
  /// Throws `google_signup_required` (404, details `{signup_token, email, full_name}`) for a new
  /// Google identity and `account_pending_approval` (403) while a sign-up waits for approval.
  Future<String?> loginWithGoogle({String? idToken, String? institutionCode}) async {
    final token = idToken ?? await s.google.idToken();
    if (token == null) return null;
    final r = await api.post('/auth/google', data: {
      'id_token': token,
      'institution_code': ?institutionCode,
    });
    await _signedIn(asMap(r));
    return token;
  }

  /// Finishes a Google sign-up (`POST /auth/google/register`, body built by `SignupDraft`).
  /// The account is pending: nothing is signed in. The answer is kept for the waiting screen.
  Future<PendingRegistration> registerWithGoogle(Map<String, dynamic> payload) async {
    final r = asMap(await api.post('/auth/google/register', data: payload));
    return _keepPending(PendingRegistration.fromSignup(r, method: 'google'));
  }

  /// Step 1 of a sign-up with phone + password: sends a 6-digit code (`POST /auth/signup/otp`).
  /// Returns the code itself when the server runs in development mode (`dev_code`).
  /// Whether phone sign-up asks for an SMS code (off until an SMS provider is connected).
  Future<bool> signupNeedsCode() async {
    try {
      return asMap(await api.get('/auth/signup/options'))['phone_verification'] != false;
    } catch (_) {
      return true;
    }
  }

  Future<String?> requestSignupOtp(String phone) async {
    final r = asMap(await api.post('/auth/signup/otp', data: {'phone': phone.trim()}));
    return r['dev_code']?.toString();
  }

  /// Step 2: creates the pending account (`POST /auth/signup`, body built by `SignupDraft`).
  /// After approval the person signs in with this phone number and password.
  Future<PendingRegistration> registerWithPhone(Map<String, dynamic> payload) async {
    final r = asMap(await api.post('/auth/signup', data: payload));
    return _keepPending(PendingRegistration.fromSignup(r, method: 'phone', phone: payload['phone']?.toString()));
  }

  /// The sign-up waiting for approval that this device made (null when none is kept).
  PendingRegistration? get pendingRegistration {
    final raw = s.store.pendingSignup;
    return raw == null ? null : PendingRegistration(raw);
  }

  Future<PendingRegistration> _keepPending(PendingRegistration reg) async {
    await s.store.setPendingSignup(reg.raw);
    return reg;
  }

  /// Uploads proof documents of one [kind] for the pending sign-up [reg] and keeps the list.
  /// On `signup_expired` / `request_not_pending` the upload is closed locally, then the error is
  /// rethrown for the screen to explain.
  Future<PendingRegistration> uploadSignupProof(PendingRegistration reg, List<UploadFile> files, String kind,
      {void Function(double)? onProgress}) async {
    try {
      final saved = await api.uploadSignupProof(files, token: reg.proofUploadToken, kind: kind, onProgress: onProgress);
      return await _keepPending(reg.withDocuments(saved.map(ProofDocument.fromJson).toList()));
    } on ApiError catch (e) {
      if (e.code == 'signup_expired' || e.code == 'request_not_pending') await _keepPending(reg.closeProofUpload());
      rethrow;
    }
  }

  /// Public institution search for the sign-up form (`GET /auth/institutions?q=`, 2+ characters).
  Future<List<Map<String, dynamic>>> searchInstitutions(String q) async {
    final query = q.trim();
    if (query.length < 2) return const [];
    return asList(await api.get('/auth/institutions', query: {'q': query}));
  }

  /// Leaves the waiting screen: forgets the pending sign-up and the Google account choice.
  Future<void> abandonPendingSignup() async {
    await s.store.setPendingSignup(null);
    await s.google.signOut();
  }

  Future<void> _signedIn(Map<String, dynamic> session) async {
    await s.store.setPendingSignup(null);
    await api.saveSession(session);
    await _loadMe();
    status = AuthStatus.loggedIn;
    notifyListeners();
    _afterSignIn();
  }

  void _afterSignIn() {
    s.push.register(api);
    refreshUnread();
    _poll?.cancel();
    _poll = Timer.periodic(AppConfig.notificationPoll, (_) => refreshUnread());
  }

  Future<void> changePassword(String current, String next) async {
    await api.post('/auth/change-password', data: {'current_password': current, 'new_password': next});
    if (me != null) me = me!.copyWith({'must_change_password': false});
    notifyListeners();
  }

  Future<void> logout() async {
    final token = s.push.token;
    try {
      await api.post('/auth/logout', data: {'device_token': ?token});
    } catch (_) {
      // offline: the server session expires on its own; local sign-out still happens
    }
    await s.push.unregisterLocal();
    await s.google.signOut();
    await s.store.clearUserCache();
    await api.clearSession();
    _reset();
  }

  void _expired() => _reset();

  void _reset() {
    _poll?.cancel();
    me = null;
    children = const [];
    unread = 0;
    s.store.userId = null;
    status = AuthStatus.loggedOut;
    notifyListeners();
  }

  // ------------------------------------------------------------------ parent
  Future<void> loadChildren() async {
    try {
      final list = asList(await api.get('/me/children'));
      await s.store.writeCache('children', list);
      children = list.map(Child.new).toList();
    } on ApiError catch (e) {
      if (!e.isNetwork) rethrow;
      _loadChildrenFromCache();
    }
    _selectedChildId = s.store.selectedChildId;
  }

  void _loadChildrenFromCache() {
    children = asList(s.store.readCache('children')?.data).map(Child.new).toList();
    _selectedChildId = s.store.selectedChildId;
  }

  void selectChild(String id) {
    _selectedChildId = id;
    s.store.setSelectedChildId(id);
    notifyListeners();
  }

  // ------------------------------------------------------------------ preferences
  Future<void> setLocale(String code) async {
    _locale = code;
    await s.store.setLocale(code);
    notifyListeners();
    if (status == AuthStatus.loggedIn) {
      try {
        await api.patch('/me', data: {'locale': code});
        me = me?.copyWith({'locale': code});
      } catch (_) {
        // the local choice still applies; the server copy is only used for push texts
      }
    }
  }

  Future<void> setNotificationPref(String type, bool enabled) async {
    final prefs = {...?me?.notificationPrefs, type: enabled};
    me = me?.copyWith({'notification_prefs': prefs});
    notifyListeners();
    try {
      await api.patch('/me', data: {
        'notification_prefs': {type: enabled}
      });
    } catch (e) {
      final reverted = {...prefs, type: !enabled};
      me = me?.copyWith({'notification_prefs': reverted});
      notifyListeners();
      rethrow;
    }
  }

  // ------------------------------------------------------------------ timetable changes
  /// Bumped when the timetable changed (push / notification); open timetables reload.
  int timetableVersion = 0;

  /// Clears the cached timetables (and cover lists) so they are fetched again.
  Future<void> timetableChanged() async {
    await s.store.removeCacheWithPrefix('timetable.');
    await s.store.removeCacheWithPrefix('substitutions.');
    timetableVersion++;
    notifyListeners();
  }

  // ------------------------------------------------------------------ notifications badge
  Future<void> refreshUnread() async {
    if (status != AuthStatus.loggedIn) return;
    try {
      final r = asMap(await api.get('/notifications/unread-count'));
      final n = toInt(r['count']) ?? 0;
      if (n != unread) {
        unread = n;
        notifyListeners();
      }
    } catch (e) {
      if (kDebugMode) debugPrint('unread-count: $e');
    }
  }

  void setUnread(int n) {
    unread = n < 0 ? 0 : n;
    notifyListeners();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) refreshUnread();
  }

  @override
  void dispose() {
    _poll?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }
}
