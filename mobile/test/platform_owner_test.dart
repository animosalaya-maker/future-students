import 'package:dio/dio.dart';
import 'package:edu_mobile/app.dart';
import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/files.dart';
import 'package:edu_mobile/core/local_store.dart';
import 'package:edu_mobile/core/models.dart';
import 'package:edu_mobile/core/push_service.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:edu_mobile/features/notifications/notifications_screen.dart';
import 'package:edu_mobile/features/platform/application_screens.dart';
import 'package:edu_mobile/features/platform/owner_widgets.dart';
import 'package:edu_mobile/features/platform/platform_api.dart';
import 'package:edu_mobile/l10n/app_localizations.dart';
import 'package:edu_mobile/state/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_adapter.dart';

class FakeFiles extends FileActions {
  FakeFiles(super.api);
  final opened = <String>[];
  @override
  Future<void> openUrl(String url) async => opened.add(url);
}

const _owner = {
  'id': 'u-owner',
  'full_name': 'صاحب المنصة',
  'email': 'admin@platform.test',
  'roles': ['super_admin'],
  'permissions': ['platform.manage'],
  'institution': null,
};

const _parent = {
  'id': 'u-parent',
  'full_name': 'أبو سامر',
  'roles': ['parent'],
  'permissions': ['messages.send'],
  'institution': {'id': 'i1', 'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
};

const _principal = {
  'id': 'u-pr',
  'full_name': 'المدير',
  'roles': ['school_principal'],
  'permissions': ['timetable.manage'],
  'institution': {'id': 'i1', 'name': 'مدرسة النور', 'code': 'demo-school', 'type': 'school'},
};

final _overview = {
  'totals': {
    'schools': 3,
    'universities': 1,
    'pending_applications': 2,
    'suspended_institutions': 0,
    'teachers': 41,
    'students': 1250,
    'parents': 900,
    'pending_users': 5,
    'active_today': 77,
    'active_7d': 310,
    'revenue_total': 1520.5,
    'revenue_this_month': 300,
    'active_subscriptions': 3,
    'subscriptions_ending_30d': 1,
    'open_errors': 0,
    'brand_new_metric': 9,
  },
  'months': [
    {'month': '2026-11', 'revenue': 100, 'new_users': 20, 'new_institutions': 1},
    {'month': '2026-12', 'revenue': 300, 'new_users': 40, 'new_institutions': 2},
  ],
  'institutions': [
    {
      'id': 'i1',
      'name': 'مدرسة النور',
      'code': 'demo-school',
      'type': 'school',
      'approval_status': 'approved',
      'is_active': true,
      'students': 800,
      'teachers': 30,
      'active_7d': 200,
    },
  ],
  'pending_applications': [
    {'id': 'p1', 'name': 'مدرسة الأمل', 'type': 'school', 'applicant': 'رامي'},
    {'id': 'p2', 'name': 'جامعة الشام', 'type': 'university', 'applicant': 'سلمى'},
  ],
  'recent_activity': [
    {'id': 1, 'action': 'institution.approved', 'actor_name': 'Owner', 'created_at': '2026-12-20T10:00:00Z', 'institution_name': 'مدرسة النور'},
  ],
};

final _application = {
  'id': 'p1',
  'name': 'مدرسة الأمل',
  'code': 'school-a1b2c3',
  'type': 'school',
  'city': 'حمص',
  'country': 'سوريا',
  'phone': '+963311111111',
  'address': 'شارع الحضارة',
  'approval_status': 'pending',
  'is_active': false,
  'principal_name': 'رامي حداد',
  'created_at': '2026-12-20T09:00:00Z',
};

final _docs = {
  'applicant': {
    'full_name': 'رامي حداد',
    'email': 'rami@example.com',
    'phone': '+963991234567',
    'phone_verified_at': '2026-12-20T09:00:00Z',
    'created_at': '2026-12-20T09:00:00Z',
    'signup_note': {
      'role': 'principal',
      'method': 'phone',
      'license_no': 'LIC-2026-55',
      'proof': {'national_id': '01020304', 'job_title': 'مدير', 'note': 'أنا المدير منذ 2019'},
    },
  },
  'documents': [
    {
      'id': 'd1',
      'kind': 'license',
      'file_id': 'f1',
      'original_name': 'licence.pdf',
      'mime_type': 'application/pdf',
      'size_bytes': 204800,
      'link': 'http://test/api/files/download/f1?exp=1&sig=a',
    },
    {
      'id': 'd2',
      'kind': 'id_card',
      'file_id': 'f2',
      'original_name': 'id.jpg',
      'mime_type': 'image/jpeg',
      'size_bytes': 51200,
      'link': 'http://test/api/files/download/f2?exp=1&sig=b',
    },
  ],
};

class OwnerHarness {
  OwnerHarness(this.adapter, this.files, this.router, this.session);
  final FakeAdapter adapter;
  final FakeFiles files;
  final GoRouter router;
  final Session session;

  Iterable<RequestOptions> calls(String path) => adapter.requests.where((r) => r.path == path);
  bool get touchedPlatform => adapter.requests.any((r) => r.path.startsWith('/platform'));
}

Future<(int, Object?)> _ownerApi(RequestOptions o) async {
  final p = o.path;
  if (p == '/platform/overview') return (200, _overview);
  if (p == '/platform/institutions') {
    if (o.queryParameters['approval_status'] == 'pending') return (200, [_application]);
    return (200, [_application, ..._overview['institutions'] as List]);
  }
  if (p == '/platform/institutions/p1/signup-documents') return (200, _docs);
  if (p == '/platform/institutions/p1/approve') {
    return (200, {..._application, 'approval_status': 'approved', 'is_active': true, 'code': (o.data as Map)['code'] ?? _application['code']});
  }
  if (p == '/platform/institutions/p1/reject') return (200, {'ok': true});
  if (p == '/platform/teachers') {
    return (
      200,
      {
        'total': 1,
        'rows': [
          {
            'id': 't1',
            'full_name': 'سمر المعلمة',
            'institution_name': 'مدرسة النور',
            'institution_type': 'school',
            'status': 'active',
            'subjects': ['رياضيات'],
          },
        ],
        'summary': {'total': 41, 'active': 40, 'pending': 1, 'active_7d': 20, 'professors': 3},
      },
    );
  }
  if (p == '/notifications/unread-count') return (200, {'count': 0});
  if (p == '/notifications') return (200, <Object>[]);
  return (200, <Object>[]);
}

Future<OwnerHarness> pumpAs(
  WidgetTester tester,
  Map<String, Object?> me, {
  Handler handler = _ownerApi,
  String? initial,
  Size size = const Size(700, 2400),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  SharedPreferences.setMockInitialValues({});
  final store = await LocalStore.open();
  store.userId = str(me['id']);
  final adapter = FakeAdapter(handler);
  final api = ApiClient(tokens: MemoryTokenStore(), baseUrl: 'http://test', adapter: adapter);
  final files = FakeFiles(api);
  final services = Services(api: api, store: store, push: PushService(), files: files);
  final session = Session(services)
    ..me = Me(Map<String, dynamic>.from(me))
    ..status = AuthStatus.loggedIn;
  final router = buildRouter(session);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        Provider<Services>.value(value: services),
        ChangeNotifierProvider<Session>.value(value: session),
      ],
      child: MaterialApp.router(
        routerConfig: router,
        locale: const Locale('ar'),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: const [
          AppLocalizations.delegate,
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        theme: buildTheme(Brightness.light),
      ),
    ),
  );
  await tester.pumpAndSettle();
  if (initial != null) {
    router.go(initial);
    await tester.pumpAndSettle();
  }
  return OwnerHarness(adapter, files, router, session);
}

Future<void> tapKey(WidgetTester tester, String key) async {
  final f = find.byKey(Key(key));
  await tester.ensureVisible(f);
  await tester.tap(f);
  await tester.pumpAndSettle();
}

String _location(GoRouter r) => r.routerDelegate.currentConfiguration.uri.toString();

void main() {
  group('parsing', () {
    test('overview totals keep the display order and keep new keys', () {
      final o = PlatformOverview(_overview);
      expect(o.pendingCount, 2);
      final keys = o.stats.map((s) => s.key).toList();
      expect(keys.first, 'pending_applications');
      expect(keys.sublist(1, 6), ['schools', 'universities', 'teachers', 'students', 'parents']);
      expect(keys.last, 'brand_new_metric', reason: 'a total the app does not know yet is still shown');
      expect(o.stats.firstWhere((s) => s.key == 'revenue_total').value, 1520.5);
      expect(o.months, hasLength(2));
      expect(o.pendingApplications.map((a) => a['name']), ['مدرسة الأمل', 'جامعة الشام']);
      // a broken / empty answer does not throw
      expect(PlatformOverview(const {}).stats, isEmpty);
      expect(PlatformOverview(const {}).pendingCount, 0);
    });

    test('institution status and signup documents', () {
      final i = PlatformInstitution(_application);
      expect(i.isPending, isTrue);
      expect(i.displayStatus, 'pending');
      expect(i.place, 'حمص، سوريا');
      expect(PlatformInstitution({'approval_status': 'approved', 'is_active': false}).displayStatus, 'suspended');
      expect(PlatformInstitution({'approval_status': 'approved', 'is_active': true}).displayStatus, 'active');

      final d = SignupDocuments(_docs);
      expect(d.method, 'phone');
      expect(d.phoneVerified, isTrue);
      expect(d.typedProof, [('national_id', '01020304'), ('job_title', 'مدير'), ('license_no', 'LIC-2026-55'), ('note', 'أنا المدير منذ 2019')]);
      expect(d.documents.map((x) => x.kind), ['license', 'id_card']);
      expect(d.documents.first.link, startsWith('http://test/api/files/download/f1'));
      expect(SignupDocuments({'applicant': null, 'documents': <Object>[]}).typedProof, isEmpty);
    });

    test('teacher query drops empty filters', () {
      expect(const TeacherQuery(q: ' سمر ', institutionType: 'school').toQuery(), {
        'q': 'سمر',
        'institution_id': null,
        'institution_type': 'school',
        'status': null,
        'sort': 'name',
        'offset': 0,
        'limit': 50,
      });
    });
  });

  group('API calls', () {
    late FakeAdapter adapter;
    late PlatformApi api;
    setUp(() {
      adapter = FakeAdapter(_ownerApi);
      api = PlatformApi(ApiClient(tokens: MemoryTokenStore(), baseUrl: 'http://test', adapter: adapter));
    });

    test('approve sends the code only when it changed, and the note when given', () async {
      final inst = PlatformInstitution(_application);
      await api.approve(inst, code: 'school-a1b2c3', note: '  ');
      expect(adapter.requests.last.path, '/platform/institutions/p1/approve');
      expect(adapter.requests.last.method, 'POST');
      expect(adapter.requests.last.data, <String, dynamic>{});

      final r = await api.approve(inst, code: 'al-amal', note: 'تم التحقق');
      expect(adapter.requests.last.data, {'code': 'al-amal', 'note': 'تم التحقق'});
      expect(r.code, 'al-amal');
    });

    test('reject posts the trimmed note', () async {
      await api.reject('p1', '  الوثائق غير واضحة ');
      expect(adapter.requests.last.path, '/platform/institutions/p1/reject');
      expect(adapter.requests.last.data, {'note': 'الوثائق غير واضحة'});
    });

    test('applications ask for pending institutions; teachers pass filters', () async {
      expect((await api.applications()).single.id, 'p1');
      expect(adapter.requests.last.queryParameters, {'approval_status': 'pending'});
      await api.teachers(const TeacherQuery(q: 'سمر', status: 'active', offset: 50));
      expect(adapter.requests.last.queryParameters, {'q': 'سمر', 'status': 'active', 'sort': 'name', 'offset': 50, 'limit': 50});
    });

    test('institution code rule matches the server', () {
      expect(institutionCodeRe.hasMatch('al-amal-2'), isTrue);
      expect(institutionCodeRe.hasMatch('Al Amal'), isFalse);
      expect(institutionCodeRe.hasMatch('a'), isFalse);
    });
  });

  group('role gating', () {
    test('only super_admin is the owner', () {
      expect(
        Me({
          'roles': ['super_admin'],
        }).isSuperAdmin,
        isTrue,
      );
      for (final r in ['school_principal', 'university_president', 'vice_principal', 'teacher', 'parent', 'student', 'staff']) {
        expect(
          Me({
            'roles': [r],
          }).isSuperAdmin,
          isFalse,
          reason: r,
        );
      }
      expect(isOwnerLocation('/platform/applications/x'), isTrue);
      expect(isOwnerLocation('/platformer'), isFalse);
    });

    test('an institution application notification opens the application', () {
      expect(routeForNotification({'type': 'institution_application', 'institution_id': 'p1'}), '/platform/applications/p1');
      expect(routeForNotification({'type': 'institution_approved', 'institution_id': 'p1'}), isNull, reason: 'the principal is not sent to owner screens');
    });

    testWidgets('a parent never sees owner UI and owner routes send them home', (tester) async {
      final h = await pumpAs(tester, _parent);
      for (final label in ['لوحتي', 'الطلبات', 'المؤسسات']) {
        expect(find.text(label), findsNothing, reason: label);
      }
      for (final loc in ['/platform/applications/p1', '/platform/teachers', '/platform/teachers/t1', '/platform/institutions/i1']) {
        h.router.go(loc);
        await tester.pumpAndSettle();
        expect(_location(h.router), '/', reason: loc);
        expect(find.byType(ApplicationDetailScreen), findsNothing);
      }
      expect(h.touchedPlatform, isFalse, reason: 'no /platform call is ever made for a parent');
    });

    testWidgets('a school principal (admin, not owner) gets the school home, not the owner home', (tester) async {
      // phone width (the school overview grid is laid out for phones)
      final h = await pumpAs(tester, _principal, handler: (o) async => (200, <Object>[]), size: const Size(400, 1600));
      expect(find.text('لوحتي'), findsNothing);
      expect(find.text('مدرسة النور'), findsOneWidget);
      h.router.go('/platform/applications/p1');
      await tester.pumpAndSettle();
      expect(_location(h.router), '/');
      expect(h.touchedPlatform, isFalse);
    });

    testWidgets('the owner gets the owner home with the overview', (tester) async {
      final h = await pumpAs(tester, _owner);
      for (final label in ['لوحتي', 'الطلبات', 'الأساتذة', 'المؤسسات', 'المزيد']) {
        expect(
          find.descendant(of: find.byType(NavigationBar), matching: find.text(label)),
          findsOneWidget,
          reason: label,
        );
      }
      expect(h.calls('/platform/overview'), isNotEmpty);
      expect(find.byKey(const Key('owner-pending-banner')), findsOneWidget);
      expect(find.text('طلبات مؤسسات جديدة بانتظار مراجعتك: 2'), findsOneWidget);
      expect(find.descendant(of: find.byKey(const Key('stat-students')), matching: find.text('1,250')), findsOneWidget);
      expect(find.descendant(of: find.byKey(const Key('stat-teachers')), matching: find.text('41')), findsOneWidget);
      expect(find.byKey(const Key('stat-brand_new_metric')), findsOneWidget);

      // the banner switches to the applications tab
      await tester.tap(find.text('راجعها الآن'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('application-p1')), findsOneWidget);
    });
  });

  group('applications', () {
    testWidgets('detail shows applicant, typed proof and documents; documents open and refresh', (tester) async {
      final h = await pumpAs(tester, _owner, initial: '/platform/applications/p1');
      expect(find.byType(ApplicationDetailScreen), findsOneWidget);
      expect(find.text('رامي حداد'), findsWidgets);
      expect(find.text('LIC-2026-55'), findsOneWidget);
      expect(find.text('01020304'), findsOneWidget);
      expect(find.text('حمص، سوريا'), findsOneWidget);
      expect(find.text('ترخيص المدرسة أو الجامعة'), findsOneWidget);
      expect(find.text('الهوية الشخصية'), findsOneWidget);
      expect(find.byKey(const Key('no-documents')), findsNothing);

      await tapKey(tester, 'doc-d1');
      expect(h.files.opened, ['http://test/api/files/download/f1?exp=1&sig=a']);

      final before = h.calls('/platform/institutions/p1/signup-documents').length;
      await tapKey(tester, 'docs-refresh');
      expect(h.calls('/platform/institutions/p1/signup-documents').length, before + 1);
    });

    testWidgets('approve: confirmation dialog, code check, POST and back to the list', (tester) async {
      final h = await pumpAs(tester, _owner);
      await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('الطلبات')));
      await tester.pumpAndSettle();
      await tapKey(tester, 'application-p1');
      expect(find.byType(ApplicationDetailScreen), findsOneWidget);

      await tapKey(tester, 'application-approve');
      expect(find.byType(ApproveInstitutionDialog), findsOneWidget);
      await tester.enterText(find.byKey(const Key('approve-code')), 'Al Amal');
      await tapKey(tester, 'approve-confirm');
      expect(find.text('رمز غير صالح'), findsOneWidget);
      expect(h.calls('/platform/institutions/p1/approve'), isEmpty);

      await tester.enterText(find.byKey(const Key('approve-code')), 'al-amal');
      await tester.enterText(find.byKey(const Key('approve-note')), 'تم التحقق من الترخيص');
      await tapKey(tester, 'approve-confirm');
      final call = h.calls('/platform/institutions/p1/approve').single;
      expect(call.data, {'code': 'al-amal', 'note': 'تم التحقق من الترخيص'});
      expect(find.byType(ApplicationDetailScreen), findsNothing, reason: 'back to the list');
      expect(find.text('تم قبول مدرسة الأمل — الرمز: al-amal'), findsOneWidget);
      // the list was reloaded after the decision
      expect(h.calls('/platform/institutions').where((r) => r.queryParameters['approval_status'] == 'pending').length, greaterThanOrEqualTo(2));
    });

    testWidgets('approve: a taken code is shown in the dialog', (tester) async {
      final h = await pumpAs(
        tester,
        _owner,
        initial: '/platform/applications/p1',
        handler: (o) async {
          if (o.path == '/platform/institutions/p1/approve') {
            return (
              409,
              {
                'error': {'code': 'duplicate_code', 'message': 'taken'},
              },
            );
          }
          return _ownerApi(o);
        },
      );
      await tapKey(tester, 'application-approve');
      await tester.enterText(find.byKey(const Key('approve-code')), 'demo-school');
      await tapKey(tester, 'approve-confirm');
      expect(h.calls('/platform/institutions/p1/approve'), hasLength(1));
      expect(find.text('هذا الرمز مستخدم لمؤسسة أخرى'), findsOneWidget);
      expect(find.byType(ApproveInstitutionDialog), findsOneWidget);
    });

    testWidgets('reject needs a reason, then posts it', (tester) async {
      final h = await pumpAs(tester, _owner, initial: '/platform/applications/p1');
      await tapKey(tester, 'application-reject');
      await tapKey(tester, 'reject-confirm');
      expect(find.text('اكتب سبباً من 3 أحرف على الأقل'), findsOneWidget);
      expect(h.calls('/platform/institutions/p1/reject'), isEmpty);

      await tester.enterText(find.byKey(const Key('reject-note')), 'الترخيص غير صحيح');
      await tapKey(tester, 'reject-confirm');
      expect(h.calls('/platform/institutions/p1/reject').single.data, {'note': 'الترخيص غير صحيح'});
      expect(find.byType(ApplicationDetailScreen), findsNothing);
    });

    testWidgets('an application without documents warns the owner', (tester) async {
      await pumpAs(
        tester,
        _owner,
        initial: '/platform/applications/p1',
        handler: (o) async {
          if (o.path == '/platform/institutions/p1/signup-documents') return (200, {'applicant': _docs['applicant'], 'documents': <Object>[]});
          return _ownerApi(o);
        },
      );
      expect(find.byKey(const Key('no-documents')), findsOneWidget);
    });
  });

  testWidgets('teachers tab searches across institutions', (tester) async {
    final h = await pumpAs(tester, _owner);
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('الأساتذة')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('teacher-t1')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('teachers-search')), 'سمر');
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pumpAndSettle();
    expect(h.calls('/platform/teachers').last.queryParameters['q'], 'سمر');
    await tapKey(tester, 'type-university');
    expect(h.calls('/platform/teachers').last.queryParameters['institution_type'], 'university');
  });
}
