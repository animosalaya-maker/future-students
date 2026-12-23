import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:edu_mobile/app.dart';
import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/files.dart';
import 'package:edu_mobile/core/local_store.dart';
import 'package:edu_mobile/core/push_service.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:edu_mobile/features/onboarding/onboarding_screens.dart';
import 'package:edu_mobile/features/onboarding/signup_draft.dart';
import 'package:edu_mobile/l10n/app_localizations.dart';
import 'package:edu_mobile/state/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_adapter.dart';
import 'phone_signup_test.dart' show fakeJwt;

/// Pickers that return prepared files instead of opening the camera / gallery / file browser.
class FakeFiles extends FileActions {
  FakeFiles(super.api);
  int picks = 0;
  @override
  Future<LocalAttachment?> takePhoto() async => LocalAttachment(name: 'id-${++picks}.jpg', path: '/x/id.jpg', mimeType: 'image/jpeg');
  @override
  Future<List<LocalAttachment>> pickPhotos() async =>
      [for (var i = 0; i < 7; i++) LocalAttachment(name: 'g$i.jpg', path: '/x/g$i.jpg', mimeType: 'image/jpeg')];
  @override
  Future<LocalAttachment?> pickPdf() async => LocalAttachment(name: 'contract.pdf', path: '/x/c.pdf', mimeType: 'application/pdf');
  @override
  Future<UploadFile> read(LocalAttachment a) async => UploadFile(name: a.name, bytes: utf8.encode('data'), mimeType: a.mimeType);
}

final _institutions = [
  {'code': 'demo-school', 'name': 'مدرسة النور', 'type': 'school', 'city': 'دمشق', 'country': 'سوريا'},
];

Future<(FakeAdapter, LocalStore)> _pump(WidgetTester tester, Handler handler) async {
  tester.view.physicalSize = const Size(700, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  SharedPreferences.setMockInitialValues({});
  final store = await LocalStore.open();
  final adapter = FakeAdapter(handler);
  final api = ApiClient(tokens: MemoryTokenStore(), baseUrl: 'http://test', adapter: adapter);
  final services = Services(api: api, store: store, push: PushService(), files: FakeFiles(api));
  final session = Session(services)..status = AuthStatus.loggedOut;
  await tester.pumpWidget(MultiProvider(
    providers: [Provider<Services>.value(value: services), ChangeNotifierProvider<Session>.value(value: session)],
    child: MaterialApp.router(
      routerConfig: buildRouter(session),
      locale: const Locale('ar'),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      theme: buildTheme(Brightness.light),
    ),
  ));
  await tester.pumpAndSettle();
  return (adapter, store);
}

Future<void> _tap(WidgetTester tester, String key) async {
  final f = find.byKey(Key(key));
  await tester.ensureVisible(f);
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Future<void> _type(WidgetTester tester, String key, String text) async {
  final f = find.byKey(Key(key));
  await tester.ensureVisible(f);
  await tester.enterText(f, text);
}

Map<String, dynamic> _body(FakeAdapter a, String path) => Map<String, dynamic>.from(a.requests.lastWhere((r) => r.path == path).data as Map);

void main() {
  testWidgets('teacher signs up with phone + password, proves who they are and uploads documents', (tester) async {
    final token = fakeJwt(DateTime.now().add(const Duration(hours: 2)));
    var proofCalls = 0;
    final (adapter, store) = await _pump(tester, (RequestOptions o) async {
      switch (o.path) {
        case '/auth/institutions':
          return (200, _institutions);
        case '/auth/signup/otp':
          return (200, {'sent': true, 'expires_in_seconds': 600, 'dev_code': '424242'});
        case '/auth/signup':
          if ((o.data as Map)['otp_code'] != '424242') return (401, {'error': {'code': 'invalid_code'}});
          return (201, {
            'status': 'pending',
            'waiting_for': 'institution',
            'role': 'teacher',
            'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
            'child_links': [],
            'student_no_taken': false,
            'proof_upload_token': token,
            'proof_kinds': ['id_card', 'certificate', 'license', 'appointment_letter', 'student_card', 'family_book', 'other'],
          });
        case '/auth/signup/proof':
          proofCalls++;
          if (proofCalls == 2) return (400, {'error': {'code': 'file_type_not_allowed'}});
          if (proofCalls == 3) return (401, {'error': {'code': 'signup_expired'}});
          final form = o.data as FormData;
          final kind = form.fields.firstWhere((f) => f.key == 'kind').value;
          return (201, [
            for (final (i, f) in form.files.indexed)
              {'id': 'doc-$proofCalls-$i', 'original_name': f.value.filename, 'mime_type': 'application/pdf', 'kind': kind},
          ]);
      }
      return (404, {'error': {'code': 'not_found'}});
    });

    // login → "create an account with a mobile number" → who are you?
    expect(find.byKey(const Key('phone-signup')), findsOneWidget);
    await _tap(tester, 'phone-signup');
    expect(find.text('مين انت؟'), findsOneWidget);
    expect(find.text('اختر ما يصفك، ثم أكمل بياناتك ورقم موبايلك.'), findsOneWidget);
    expect(find.byKey(const Key('switch-to-phone')), findsNothing);
    await _tap(tester, 'role-teacher');
    expect(find.text('تسجيل مدرس'), findsOneWidget);

    // empty submit: institution, name, phone and password are reported; nothing is sent
    await _tap(tester, 'signup-submit');
    expect(find.text('أدخل رقم موبايلك'), findsOneWidget);
    expect(find.text('8 أحرف على الأقل وتحتوي على حروف وأرقام'), findsWidgets);
    expect(adapter.requests.where((r) => r.path == '/auth/signup'), isEmpty);

    await tester.enterText(find.byKey(const Key('institution-search')), 'النور');
    await tester.pump(InstitutionPicker.debounce + const Duration(milliseconds: 50));
    await tester.pumpAndSettle();
    await _tap(tester, 'institution-demo-school');
    await _type(tester, 'signup-name', 'سامر الأحمد');
    await _type(tester, 'proof-employee-no', 'E-77');
    await _type(tester, 'proof-job-title', 'مدرس رياضيات');
    await _type(tester, 'proof-national-id', '0101');

    // a local number gets +963; the dev code is shown in debug builds
    await _type(tester, 'signup-phone', 'abc');
    await _tap(tester, 'signup-send-code');
    expect(find.text('أدخل الرقم بالصيغة الدولية، مثل ‎+963912345678'), findsOneWidget);
    expect(adapter.requests.where((r) => r.path == '/auth/signup/otp'), isEmpty);
    await _type(tester, 'signup-phone', '0991 234 567');
    await _tap(tester, 'signup-send-code');
    expect(_body(adapter, '/auth/signup/otp'), {'phone': '+963991234567'});
    expect(find.byKey(const Key('signup-dev-code')), findsOneWidget);
    expect(find.text('رمز التطوير: 424242'), findsOneWidget);

    // weak password and mismatch are caught before sending
    await _type(tester, 'signup-code', '111111');
    await _type(tester, 'signup-password', 'password');
    await _type(tester, 'signup-password-confirm', 'other');
    await _tap(tester, 'signup-submit');
    expect(find.text('كلمتا المرور غير متطابقتين'), findsOneWidget);
    expect(adapter.requests.where((r) => r.path == '/auth/signup'), isEmpty);

    // a wrong code comes back from the server as invalid_code
    await _type(tester, 'signup-password', 'Secret123');
    await _type(tester, 'signup-password-confirm', 'Secret123');
    await _tap(tester, 'signup-submit');
    expect(find.text('الرمز غير صحيح أو منتهي الصلاحية'), findsOneWidget);

    await _type(tester, 'signup-code', '424242');
    await _tap(tester, 'signup-submit');
    final body = _body(adapter, '/auth/signup');
    expect(body, {
      'phone': '+963991234567',
      'otp_code': '424242',
      'password': 'Secret123',
      'role': 'teacher',
      'full_name': 'سامر الأحمد',
      'locale': 'ar',
      'proof': {'national_id': '0101', 'employee_no': 'E-77', 'job_title': 'مدرس رياضيات'},
      'institution_code': 'demo-school',
    });

    // step 3: proof documents suggested for a teacher
    expect(find.text('وثائق تثبت هويتك'), findsOneWidget);
    for (final k in ['certificate', 'appointment_letter', 'id_card', 'other']) {
      expect(find.byKey(Key('proof-kind-$k')), findsOneWidget);
    }
    expect(find.byKey(const Key('proof-kind-family_book')), findsNothing);
    expect(find.byKey(const Key('proof-deadline')), findsOneWidget);
    expect(find.text('لاحقاً'), findsOneWidget);

    await _tap(tester, 'proof-add-appointment_letter');
    await _tap(tester, 'proof-src-pdf');
    final up = adapter.requests.lastWhere((r) => r.path == '/auth/signup/proof');
    expect(up.headers['X-Signup-Token'], token);
    expect((up.data as FormData).fields.map((f) => (f.key, f.value)), [('kind', 'appointment_letter')]);
    expect(find.byKey(const Key('proof-doc-doc-1-0')), findsOneWidget);
    expect(find.text('الوثائق المرفوعة (1)'), findsOneWidget);
    expect(store.pendingSignup?['documents'], hasLength(1));

    // the server refuses the file type → explained, the upload stays open
    await _tap(tester, 'proof-add-id_card');
    await _tap(tester, 'proof-src-camera');
    expect(find.text('صور أو ملفات PDF فقط'), findsOneWidget);
    expect(find.byKey(const Key('proof-add-id_card')), findsOneWidget);

    // the 2-hour token expired → explained, the upload closes
    await _tap(tester, 'proof-add-id_card');
    await _tap(tester, 'proof-src-gallery');
    expect(find.text('انتهت مهلة رفع الوثائق (ساعتان بعد التسجيل).'), findsOneWidget);
    expect(find.byKey(const Key('proof-closed')), findsOneWidget);
    expect(find.byKey(const Key('proof-add-id_card')), findsNothing);

    // waiting screen: sign in with phone + password after approval
    await _tap(tester, 'proof-done');
    expect(find.text('طلبك قيد المراجعة'), findsOneWidget);
    expect(find.text('ستراجع إدارة مدرسة النور طلبك.'), findsOneWidget);
    expect(find.byKey(const Key('pending-login-phone')), findsOneWidget);
    expect(find.textContaining('+963991234567'), findsOneWidget);
    expect(find.byKey(const Key('pending-check')), findsNothing, reason: 'no Google retry for phone sign-ups');
    expect(find.byKey(const Key('pending-upload-proof')), findsNothing, reason: 'upload closed');
    expect(find.text('الوثائق المرفوعة (1)'), findsOneWidget);
    await _tap(tester, 'pending-login');
    expect(find.byKey(const Key('login-button')), findsOneWidget);
  });

  testWidgets('pending phone sign-up: login answers account_pending_approval → waiting screen with upload', (tester) async {
    final stored = {
      'status': 'pending',
      'waiting_for': 'institution',
      'role': 'parent',
      'institution': {'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
      'child_links': [],
      'proof_upload_token': fakeJwt(DateTime.now().add(const Duration(hours: 1))),
      'proof_kinds': ['id_card', 'family_book', 'other'],
      'method': 'phone',
      'login_phone': '+963991234567',
      'documents': [],
    };
    final (adapter, store) = await _pump(tester, (o) async {
      if (o.path == '/auth/login') return (403, {'error': {'code': 'account_pending_approval'}});
      if (o.path == '/auth/signup/proof') {
        return (201, [
          {'id': 'fb', 'original_name': 'contract.pdf', 'mime_type': 'application/pdf', 'kind': 'family_book'},
        ]);
      }
      return (404, {'error': {'code': 'not_found'}});
    });
    await store.setPendingSignup(stored);
    await tester.enterText(find.byKey(const Key('identifier')), '+963991234567');
    await tester.enterText(find.byKey(const Key('password')), 'Secret123');
    await _tap(tester, 'login-button');
    expect(find.byKey(const Key('login-error')), findsNothing);
    expect(find.text('طلبك قيد المراجعة'), findsOneWidget);

    await _tap(tester, 'pending-upload-proof');
    expect(find.byKey(const Key('proof-kind-family_book')), findsOneWidget);
    expect(find.byKey(const Key('proof-kind-certificate')), findsNothing);
    await _tap(tester, 'proof-add-family_book');
    await _tap(tester, 'proof-src-pdf');
    expect(adapter.requests.last.path, '/auth/signup/proof');
    await _tap(tester, 'proof-done');
    expect(find.text('الوثائق المرفوعة (1)'), findsOneWidget);
  });

  testWidgets('the Google "who are you?" screen offers the phone sign-up instead', (tester) async {
    await _pump(tester, (o) async => (404, {'error': {'code': 'not_found'}}));
    GoRouter.of(tester.element(find.byKey(const Key('google-login'))))
        .push('/onboarding', extra: const GoogleSignup(signupToken: 'tok-0123456789abcdefghij', email: 'r@x.com', fullName: 'Rami'));
    await tester.pumpAndSettle();
    expect(find.text('أهلاً Rami! اختر ما يصفك لنكمل إنشاء حسابك.'), findsOneWidget);
    await _tap(tester, 'switch-to-phone');
    expect(find.text('اختر ما يصفك، ثم أكمل بياناتك ورقم موبايلك.'), findsOneWidget);
    await _tap(tester, 'role-principal');
    expect(find.byKey(const Key('proof-license')), findsOneWidget);
    expect(find.byKey(const Key('proof-employee-no')), findsNothing);
    expect(find.byKey(const Key('signup-send-code')), findsOneWidget);
  });
}
