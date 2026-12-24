import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import 'api_client.dart';

/// Firebase Cloud Messaging wrapper.
///
/// The Firebase config files (`google-services.json`, `GoogleService-Info.plist`) are not part of
/// the repository. Without them [init] fails quietly, [available] stays false and the app falls
/// back to polling `/api/notifications/unread-count` — the in-app notification list always works.
class PushService {
  bool available = false;
  String? _token;
  StreamSubscription<String>? _tokenSub;

  /// Data payload of a tapped notification (`{type, notification_id, absence_request_id, ...}`).
  final StreamController<Map<String, String>> _opened = StreamController.broadcast();
  final StreamController<Map<String, String>> _foreground = StreamController.broadcast();
  Stream<Map<String, String>> get opened => _opened.stream;
  Stream<Map<String, String>> get foreground => _foreground.stream;

  /// The message that launched the app from a terminated state, if any.
  Map<String, String>? initialMessage;

  Future<void> init() async {
    if (kIsWeb) return;
    try {
      await Firebase.initializeApp();
      available = true;
    } catch (e) {
      debugPrint('Push disabled (Firebase not configured): $e');
      return;
    }
    try {
      FirebaseMessaging.onMessage.listen((m) => _foreground.add(_data(m)));
      FirebaseMessaging.onMessageOpenedApp.listen((m) => _opened.add(_data(m)));
      final initial = await FirebaseMessaging.instance.getInitialMessage();
      if (initial != null) initialMessage = _data(initial);
    } catch (e) {
      debugPrint('Push listeners failed: $e');
    }
  }

  static Map<String, String> _data(RemoteMessage m) => m.data.map((k, v) => MapEntry(k, v.toString()));

  /// Asks for permission and registers this device's token with the API (`POST /me/devices`).
  Future<void> register(ApiClient api) async {
    if (!available) return;
    try {
      final fm = FirebaseMessaging.instance;
      await fm.requestPermission();
      // Classic FCM registration tokens: the backend sends with HTTP v1 `message.token`.
      // ignore: deprecated_member_use
      _token = await fm.getToken();
      if (_token != null) await _send(api, _token!);
      await _tokenSub?.cancel();
      // ignore: deprecated_member_use
      _tokenSub = fm.onTokenRefresh.listen((t) {
        _token = t;
        _send(api, t);
      });
    } catch (e) {
      debugPrint('Push registration failed: $e');
    }
  }

  Future<void> _send(ApiClient api, String token) async {
    try {
      await api.post('/me/devices', data: {'token': token, 'platform': kIsWeb ? 'web' : (defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android')});
    } catch (e) {
      debugPrint('Device token not registered: $e');
    }
  }

  /// The token to send with `POST /auth/logout {device_token}` so this device stops receiving pushes.
  String? get token => _token;

  Future<void> unregisterLocal() async {
    await _tokenSub?.cancel();
    _tokenSub = null;
    if (!available) return;
    try {
      // ignore: deprecated_member_use
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
    _token = null;
  }
}
