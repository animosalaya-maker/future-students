import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:edu_mobile/app.dart';
import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/google_auth.dart';
import 'package:edu_mobile/core/local_store.dart';
import 'package:edu_mobile/core/push_service.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:edu_mobile/features/onboarding/onboarding_screens.dart';
import 'package:edu_mobile/l10n/app_localizations.dart';
import 'package:edu_mobile/state/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_adapter.dart';

class FakeGoogle extends GoogleAuth {
  int calls = 0;
  bool signedOut = false;
  @override
  Future<String?> idToken() async {
    calls++;
    return 'test:sub-1:rami@example.com:Rami Haddad';
  }

  @override
  Future<void> signOut() async => signedOut = true;
}

const _signupRequired = (
  404,
  {
    'error': {
      'code': 'google_signup_required',
      'message': 'No account yet',
      'details': {'signup_token': 'signup-token-xyz-0123456789', 'email': 'rami@example.com', 'full_name': 'Rami Haddad'},
    },
  }
);
const _pending = (403, {'error': {'code': 'account_pending_approval', 'message': 'waiting'}});

final _institutions = [
  {'code': 'demo-school', 'name': 'مدرسة النور', 'type': 'school', 'city': 'دمشق', 'country': 'سوريا'},
  {'code': 'demo-university', 'name': 'جامعة المستقبل', 'type': 'university', 'city': 'حلب', 'country': 'سوريا'},
];

class Harness {
  Harness(this.adapter, this.google, this.session, this.store);
  final FakeAdapter adapter;
  final FakeGoogle google;
  final Session session;
  final LocalStore store;

  Map<String, dynamic> body(String path) => Map<String, dynamic>.from(adapter.requests.lastWhere((r) => r.path == path).data as Map);
}

Future<Harness> pumpApp(WidgetTester tester, Handler handler, {Map<String, Object> prefs = const {}}) async {
  tester.view.physicalSize = const Size(700, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  SharedPreferences.setMockInitialValues(prefs);
  final store = await LocalStore.open();
  final adapter = FakeAdapter(handler);
  final google = FakeGoogle();
  final api = ApiClient(tokens: MemoryTokenStore(), baseUrl: 'http://test', adapter: adapter);
  final services = Services(api: api, store: store, push: PushService(), google: google);
  final session = Session(services)..status = AuthStatus.loggedOut;
  final router = buildRouter(session);
  await tester.pumpWidget(MultiProvider(
    providers: [Provider<Services>.value(value: services), ChangeNotifierProvider<Session>.value(value: session)],
    child: MaterialApp.router(
      routerConfig: router,
      locale: const Locale('ar'),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      theme: buildTheme(Brightness.light),
    ),
  ));
  await tester.pumpAndSettle();
  return Harness(adapter, google, session, store);
}

Future<void> tapKey(WidgetTester tester, String key) async {
  final f = find.byKey(Key(key));
  await tester.ensureVisible(f);
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Future<void> chooseInstitution(WidgetTester tester, String code) async {
  await tester.enterText(find.byKey(const Key('institution-search')), 'النور');
  await tester.pump(InstitutionPicker.debounce + const Duration(milliseconds: 50));
  await tester.pumpAndSettle();
  await tapKey(tester, 'institution-$code');
}

Future<(int, Object?)> _default(RequestOptions o) async {
  if (o.path == '/auth/google') return _signupRequired;
  if (o.path == '/auth/institutions') return (200, _institutions);
  return (404, {'error': {'code': 'not_found'}});
}

void main() {
  testWidgets('Google is the primary sign-in and a new user lands on "who are you?"', (tester) async {
    final h = await pumpApp(tester, _default);
    expect(find.text('المتابعة بحساب Google'), findsOneWidget);
    // the Google button sits above the email / password form
    expect(tester.getRect(find.byKey(const Key('google-login'))).top, lessThan(tester.getRect(find.byKey(const Key('identifier'))).top));

    await tapKey(tester, 'google-login');
    expect(h.body('/auth/google')['id_token'], 'test:sub-1:rami@example.com:Rami Haddad');
    expect(find.text('مين انت؟'), findsOneWidget);
    for (final r in ['parent', 'student', 'teacher', 'staff', 'principal']) {
      expect(find.byKey(Key('role-$r')), findsOneWidget);
    }
    expect(find.text('أنا ولي أمر'), findsOneWidget);
    expect(find.text('أنا مدرس / دكتور'), findsOneWidget);
    expect(find.text('أنا مدير مدرسة أو جامعة'), findsOneWidget);

    // role picker navigation: each card opens the form for its role
    await tapKey(tester, 'role-student');
    expect(find.text('تسجيل طالب'), findsOneWidget);
    expect(find.byKey(const Key('signup-student-no')), findsOneWidget);
    expect(find.byKey(const Key('institution-search')), findsOneWidget);
    expect(tester.widget<TextFormField>(find.byKey(const Key('signup-name'))).controller!.text, 'Rami Haddad', reason: 'prefilled from Google');
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();

    await tapKey(tester, 'role-principal');
    expect(find.text('سجّل مدرستك أو جامعتك'), findsOneWidget);
    expect(find.byKey(const Key('institution-search')), findsNothing);
    expect(find.byKey(const Key('new-inst-name')), findsOneWidget);
  });

  testWidgets('parent form validates children, then submits and shows the waiting screen', (tester) async {
    final h = await pumpApp(tester, (o) async {
      if (o.path == '/auth/google/register') {
        return (201, {
          'status': 'pending',
          'waiting_for': 'institution',
          'role': 'parent',
          'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
          'child_links': [
            {'student_no': 'S-1', 'found': true},
            {'student_no': 'S-9', 'found': false},
          ],
        });
      }
      return _default(o);
    });
    await tapKey(tester, 'google-login');
    await tapKey(tester, 'role-parent');
    expect(find.text('تسجيل ولي أمر'), findsOneWidget);
    expect(find.byKey(const Key('child-0')), findsOneWidget, reason: 'starts with one child row');

    // empty submit: institution, student number and date of birth are reported; nothing is sent
    await tapKey(tester, 'signup-submit');
    expect(find.text('اختر مدرستك أو جامعتك من نتائج البحث'), findsOneWidget);
    expect(find.text('هذا الحقل مطلوب'), findsOneWidget);
    expect(find.text('اختر تاريخ الميلاد'), findsOneWidget);
    expect(h.adapter.requests.where((r) => r.path == '/auth/google/register'), isEmpty);

    await chooseInstitution(tester, 'demo-school');
    expect(find.byKey(const Key('institution-selected')), findsOneWidget);
    expect(h.adapter.requests.where((r) => r.path == '/auth/institutions').single.queryParameters['q'], 'النور');

    await tester.enterText(find.byKey(const Key('child-no-0')), 'S-1');
    await tapKey(tester, 'child-dob-0');
    final ok = MaterialLocalizations.of(tester.element(find.byType(DatePickerDialog))).okButtonLabel;
    await tester.tap(find.text(ok));
    await tester.pumpAndSettle();

    // a second child with the same number is a duplicate
    await tapKey(tester, 'add-child');
    await tester.enterText(find.byKey(const Key('child-no-1')), 'S-1');
    await tapKey(tester, 'signup-submit');
    expect(find.text('رقم الطالب مكرر'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('child-no-1')), 'S-9');
    await tapKey(tester, 'child-dob-1');
    await tester.tap(find.text(ok));
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(of: find.byKey(const Key('child-relation-1')), matching: find.text('الأم')));
    await tester.pumpAndSettle();

    await tapKey(tester, 'signup-submit');
    final body = h.body('/auth/google/register');
    expect(body['role'], 'parent');
    expect(body['signup_token'], 'signup-token-xyz-0123456789');
    expect(body['institution_code'], 'demo-school');
    expect(body['locale'], 'ar');
    final kids = (body['children'] as List).cast<Map>();
    expect(kids.map((c) => c['student_no']), ['S-1', 'S-9']);
    expect(kids.map((c) => c['relation']), ['guardian', 'mother']);
    expect(RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(kids.first['date_of_birth'] as String), isTrue);

    expect(find.text('طلبك قيد المراجعة'), findsOneWidget);
    expect(find.textContaining('ستراجع إدارة مدرسة النور'), findsOneWidget);
    expect(find.byKey(const Key('child-link-S-1')), findsOneWidget);
    expect(find.byKey(const Key('student-no-taken')), findsNothing);
    expect(find.textContaining('S-9: لم نجده'), findsOneWidget);
    expect(h.store.pendingSignup?['waiting_for'], 'institution', reason: 'kept for later sign-ins');

    // signing out from the waiting screen forgets it and returns to the login screen
    await tapKey(tester, 'pending-signout');
    expect(find.byKey(const Key('google-login')), findsOneWidget);
    expect(h.store.pendingSignup, isNull);
    expect(h.google.signedOut, isTrue);
  });

  testWidgets('principal registers a new institution and waits for the platform', (tester) async {
    final h = await pumpApp(tester, (o) async {
      if (o.path == '/auth/google/register') {
        return (201, {
          'status': 'pending',
          'waiting_for': 'platform',
          'role': 'university_president',
          'institution': {'name': 'جامعة الأمل', 'code': 'uni-abc123', 'type': 'university'},
          'child_links': [],
        });
      }
      return _default(o);
    });
    await tapKey(tester, 'google-login');
    await tapKey(tester, 'role-principal');
    await tapKey(tester, 'signup-submit');
    expect(find.text('اكتب اسم المؤسسة (3 أحرف على الأقل)'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('new-inst-name')), 'جامعة الأمل');
    await tester.tap(find.descendant(of: find.byKey(const Key('new-inst-type')), matching: find.text('جامعة')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('new-inst-city')), 'حلب');
    await tapKey(tester, 'signup-submit');

    final body = h.body('/auth/google/register');
    expect(body.containsKey('institution_code'), isFalse);
    expect(body['new_institution'], {'name': 'جامعة الأمل', 'type': 'university', 'city': 'حلب'});
    expect(find.textContaining('سيراجع فريق منصة طلاب المستقبل طلب تسجيل جامعة الأمل'), findsOneWidget);
    expect(find.text('التسجيل بصفة: رئيس الجامعة'), findsOneWidget);
  });

  testWidgets('a teacher at a university is shown as doctor', (tester) async {
    await pumpApp(tester, _default);
    await tapKey(tester, 'google-login');
    await tapKey(tester, 'role-teacher');
    expect(find.text('تسجيل مدرس'), findsOneWidget);
    await chooseInstitution(tester, 'demo-university');
    expect(find.text('تسجيل دكتور'), findsOneWidget);
  });

  testWidgets('expired signup token sends the user back to Google sign-in', (tester) async {
    await pumpApp(tester, (o) async {
      if (o.path == '/auth/google/register') return (401, {'error': {'code': 'signup_expired'}});
      return _default(o);
    });
    await tapKey(tester, 'google-login');
    await tapKey(tester, 'role-staff');
    await chooseInstitution(tester, 'demo-school');
    await tapKey(tester, 'signup-submit');
    expect(find.byKey(const Key('google-login')), findsOneWidget);
    expect(find.text('انتهت مهلة التسجيل. تابع بحساب Google مرة أخرى.'), findsOneWidget);
  });

  testWidgets('account_pending_approval shows the waiting screen, and "check again" retries Google', (tester) async {
    final stored = {
      'status': 'pending',
      'waiting_for': 'institution',
      'role': 'student',
      'student_no_taken': true,
      'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
      'child_links': [],
    };
    final h = await pumpApp(tester, (o) async => _pending, prefs: {'pending_signup': jsonEncode(stored)});
    await tapKey(tester, 'google-login');
    expect(find.byKey(const Key('login-error')), findsNothing, reason: 'not shown as an error');
    expect(find.text('طلبك قيد المراجعة'), findsOneWidget);
    expect(find.textContaining('ستراجع إدارة مدرسة النور'), findsOneWidget, reason: 'details of the kept sign-up');
    expect(find.byKey(const Key('student-no-taken')), findsOneWidget);

    await tapKey(tester, 'pending-check');
    expect(h.google.calls, 2);
    expect(h.adapter.requests.where((r) => r.path == '/auth/google'), hasLength(2));
    expect(find.text('ما زال طلبك قيد المراجعة'), findsOneWidget);
  });

  testWidgets('waiting screen without a kept sign-up explains generically', (tester) async {
    await pumpApp(tester, (o) async => _pending);
    await tapKey(tester, 'google-login');
    expect(find.byKey(const Key('pending-body')), findsOneWidget);
    expect(find.textContaining('أو فريق المنصة'), findsOneWidget);
  });
}
