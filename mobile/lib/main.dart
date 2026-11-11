import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'app.dart';
import 'core/api_client.dart';
import 'core/config.dart';
import 'core/local_store.dart';
import 'core/push_service.dart';
import 'core/token_store.dart';
import 'state/session.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  _installCrashReporting();

  final store = await LocalStore.open();
  final api = ApiClient(tokens: SecureTokenStore());
  final push = PushService();
  await push.init(); // never throws: runs without Firebase config files

  final services = Services(api: api, store: store, push: push);
  final session = Session(services);
  unawaited(session.bootstrap());

  runApp(MultiProvider(
    providers: [
      Provider<Services>.value(value: services),
      ChangeNotifierProvider<Session>.value(value: session),
    ],
    child: const EduApp(),
  ));
}

/// Sends uncaught errors to `POST /api/client-errors` (no auth, no personal data).
void _installCrashReporting() {
  if (kDebugMode) return;
  final dio = Dio(BaseOptions(baseUrl: '${AppConfig.apiBaseUrl}/api', connectTimeout: const Duration(seconds: 5)));
  void report(Object error, StackTrace? stack) {
    dio.post<dynamic>('/client-errors', data: {
      'source': 'mobile',
      'message': error.toString().substring(0, error.toString().length.clamp(0, 2000)),
      'stack': stack?.toString(),
    }).ignore();
  }

  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    report(details.exception, details.stack);
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    report(error, stack);
    return true;
  };
}
