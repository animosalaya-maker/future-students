import 'package:flutter/foundation.dart';

/// Build-time configuration. Nothing secret lives here: the app only knows the API URL.
///
/// flutter run --dart-define=API_BASE_URL=https://api.example.com
class AppConfig {
  /// Default targets the Android emulator's alias for the host machine.
  static const String _apiBaseUrl = String.fromEnvironment('API_BASE_URL');

  /// The server address. In the browser version the app is served by the same server, so it uses that address;
  /// otherwise the Android emulator's alias for the host machine.
  static String get apiBaseUrl => _apiBaseUrl.isNotEmpty ? _apiBaseUrl : (kIsWeb ? Uri.base.origin : 'http://10.0.2.2:4000');

  /// How often the unread notification badge is refreshed while the app is in the foreground.
  static const Duration notificationPoll = Duration(seconds: 60);

  static const List<String> supportedLocales = ['ar', 'en', 'tr'];
}
