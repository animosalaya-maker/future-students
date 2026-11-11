/// Build-time configuration. Nothing secret lives here: the app only knows the API URL.
///
/// flutter run --dart-define=API_BASE_URL=https://api.example.com
class AppConfig {
  /// Default targets the Android emulator's alias for the host machine.
  static const String apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:4000');

  /// How often the unread notification badge is refreshed while the app is in the foreground.
  static const Duration notificationPoll = Duration(seconds: 60);

  static const List<String> supportedLocales = ['ar', 'en', 'tr'];
}
