import 'package:edu_mobile/app.dart';
import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/local_store.dart';
import 'package:edu_mobile/core/push_service.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:edu_mobile/features/auth/login_screen.dart';
import 'package:edu_mobile/l10n/app_localizations.dart';
import 'package:edu_mobile/state/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_adapter.dart';

Future<Widget> _app(Locale locale, {FakeAdapter? adapter}) async {
  SharedPreferences.setMockInitialValues({});
  final store = await LocalStore.open();
  final api = ApiClient(tokens: MemoryTokenStore(), baseUrl: 'http://test', adapter: adapter);
  final services = Services(api: api, store: store, push: PushService());
  return MultiProvider(
    providers: [Provider<Services>.value(value: services), ChangeNotifierProvider(create: (_) => Session(services))],
    child: MaterialApp(
      locale: locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      theme: buildTheme(Brightness.light),
      home: const LoginScreen(),
    ),
  );
}

void main() {
  testWidgets('login screen renders right-to-left in Arabic', (tester) async {
    await tester.pumpWidget(await _app(const Locale('ar')));
    await tester.pumpAndSettle();

    expect(find.text('طلاب المستقبل'), findsOneWidget);
    expect(find.text('دخول'), findsOneWidget);
    final ctx = tester.element(find.byType(LoginScreen));
    expect(Directionality.of(ctx), TextDirection.rtl);

    // the identifier field sits at the right edge in RTL; its label is right-aligned
    final field = tester.getRect(find.byKey(const Key('identifier')));
    final screen = tester.getRect(find.byType(LoginScreen));
    expect((screen.right - field.right) - (field.left - screen.left), closeTo(0, 1), reason: 'centered column');
    final icon = tester.getRect(find.descendant(of: find.byKey(const Key('identifier')), matching: find.byIcon(Icons.person_outline)));
    expect(icon.center.dx, greaterThan(field.center.dx), reason: 'leading icon sits on the right in RTL');
  });

  testWidgets('login screen is left-to-right in English and Turkish', (tester) async {
    for (final code in ['en', 'tr']) {
      await tester.pumpWidget(await _app(Locale(code)));
      await tester.pumpAndSettle();
      expect(Directionality.of(tester.element(find.byType(LoginScreen))), TextDirection.ltr);
    }
    expect(find.text('Geleceğin Öğrencileri'), findsOneWidget);
  });

  testWidgets('shows a translated API error', (tester) async {
    final adapter = FakeAdapter((o) async => (429, {'error': {'code': 'login_locked', 'message': 'locked'}}));
    await tester.pumpWidget(await _app(const Locale('ar'), adapter: adapter));
    await tester.enterText(find.byKey(const Key('identifier')), 'parent@demo-school.test');
    await tester.enterText(find.byKey(const Key('password')), 'x');
    await tester.tap(find.byKey(const Key('login-button')));
    await tester.pumpAndSettle();
    expect(find.text('محاولات فاشلة كثيرة. حاول مجدداً بعد 15 دقيقة.'), findsOneWidget);
  });
}
