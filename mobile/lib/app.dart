import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'core/dates.dart';
import 'core/models.dart';
import 'features/absence/absence_detail_screen.dart';
import 'features/absence/absence_form_screen.dart';
import 'features/absence/absence_list_screen.dart';
import 'features/announcements/announcement_screens.dart';
import 'features/attendance/attendance_screens.dart';
import 'features/auth/change_password_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/register_screen.dart';
import 'features/bookings/booking_screens.dart';
import 'features/exams/exam_screens.dart';
import 'features/fees/fees_screen.dart';
import 'features/grades/grades_screen.dart';
import 'features/home/home_shell.dart';
import 'features/homework/homework_screens.dart';
import 'features/library/library_screens.dart';
import 'features/messages/message_screens.dart';
import 'features/notifications/notifications_screen.dart';
import 'features/onboarding/onboarding_screens.dart';
import 'features/onboarding/proof_upload_screen.dart';
import 'features/onboarding/signup_draft.dart';
import 'features/platform/application_screens.dart';
import 'features/platform/institution_screens.dart';
import 'features/platform/owner_widgets.dart';
import 'features/platform/platform_api.dart';
import 'features/platform/teacher_screens.dart';
import 'features/settings/settings_screen.dart';
import 'features/staff/leave_screens.dart';
import 'features/substitutions/substitution_screens.dart';
import 'features/teacher/classes_screen.dart';
import 'features/timetable/timetable_screen.dart';
import 'features/transport/transport_screen.dart';
import 'l10n/app_localizations.dart';
import 'state/session.dart';

final scaffoldMessengerKey = GlobalKey<ScaffoldMessengerState>();

/// Screens reachable without a session (sign-in, sign-up and waiting for approval).
bool isPublicLocation(String loc) =>
    loc == '/login' ||
    loc == '/register' ||
    loc == '/pending' ||
    loc == '/proof' ||
    loc == '/onboarding' ||
    loc.startsWith('/onboarding/') ||
    loc == '/signup' ||
    loc.startsWith('/signup/');

GoRouter buildRouter(Session session) {
  String? q(GoRouterState s, String k) => s.uri.queryParameters[k];
  return GoRouter(
    initialLocation: '/',
    refreshListenable: session,
    redirect: (context, state) {
      final loc = state.matchedLocation;
      switch (session.status) {
        case AuthStatus.unknown:
          return loc == '/splash' ? null : '/splash';
        case AuthStatus.loggedOut:
          return isPublicLocation(loc) ? null : '/login';
        case AuthStatus.loggedIn:
          if (session.me?.mustChangePassword ?? false) return loc == '/force-password' ? null : '/force-password';
          if (isPublicLocation(loc) || loc == '/splash' || loc == '/force-password') return '/';
          // the owner section exists only for the platform owner
          if (isOwnerLocation(loc) && !(session.me?.isSuperAdmin ?? false)) return '/';
          return null;
      }
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const Scaffold(body: Center(child: CircularProgressIndicator()))),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
      // Google sign-up: "who are you?" → form for the role → waiting for approval.
      // The signup token travels in `extra`; without it (e.g. a restored route) start over.
      GoRoute(
        path: '/onboarding',
        redirect: (_, s) => s.extra is GoogleSignup ? null : '/login',
        builder: (_, s) => RolePickerScreen(signup: s.extra! as GoogleSignup),
      ),
      GoRoute(
        path: '/onboarding/:role',
        redirect: (_, s) =>
            s.extra is GoogleSignup && SignupRole.values.any((r) => r.name == s.pathParameters['role']) ? null : '/login',
        builder: (_, s) => SignupFormScreen(signup: s.extra! as GoogleSignup, role: SignupRole.values.byName(s.pathParameters['role']!)),
      ),
      // Sign-up with phone + password (no Google): the same "who are you?" and forms.
      GoRoute(path: '/signup', builder: (_, _) => const RolePickerScreen()),
      GoRoute(
        path: '/signup/:role',
        redirect: (_, s) => SignupRole.values.any((r) => r.name == s.pathParameters['role']) ? null : '/signup',
        builder: (_, s) => SignupFormScreen(role: SignupRole.values.byName(s.pathParameters['role']!)),
      ),
      // After any sign-up: optional proof documents (token from the sign-up answer, 2 h).
      GoRoute(
        path: '/proof',
        builder: (_, s) => ProofUploadScreen(registration: s.extra is PendingRegistration ? s.extra! as PendingRegistration : null),
      ),
      GoRoute(
        path: '/pending',
        builder: (_, s) => PendingApprovalScreen(registration: s.extra is PendingRegistration ? s.extra! as PendingRegistration : null),
      ),
      GoRoute(path: '/force-password', builder: (_, _) => const ChangePasswordScreen(forced: true)),
      GoRoute(path: '/change-password', builder: (_, _) => const ChangePasswordScreen()),
      GoRoute(path: '/', builder: (_, _) => const HomeShell()),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
      GoRoute(path: '/timetable', builder: (_, s) => TimetableScreen(initialDate: parseApiDate(q(s, 'date')))),
      GoRoute(path: '/substitutions/mine', builder: (_, _) => const MyCoversScreen()),
      GoRoute(path: '/admin/substitutions', builder: (_, s) => SubstitutionsDayScreen(initialDate: parseApiDate(q(s, 'date')))),
      GoRoute(path: '/fees', builder: (_, s) => FeesScreen(studentId: q(s, 'student_id'))),
      GoRoute(path: '/bus', builder: (_, s) => TransportScreen(studentId: q(s, 'student_id'))),
      GoRoute(path: '/library', builder: (_, s) => LibraryScreen(initialTab: q(s, 'tab') == 'mine' ? 1 : 0)),
      GoRoute(path: '/leave', builder: (_, _) => const MyLeavesScreen()),
      GoRoute(path: '/leave/new', builder: (_, _) => const LeaveFormScreen()),
      GoRoute(path: '/leave/review', builder: (_, _) => const LeaveReviewScreen()),
      GoRoute(path: '/bookings', builder: (_, s) => BookingsScreen(initialTab: q(s, 'tab') == 'mine' ? 1 : 0)),
      GoRoute(path: '/admin/teacher-absence', builder: (_, _) => const TeacherAbsenceFormScreen()),
      GoRoute(path: '/grades', builder: (_, _) => const GradesScreen()),
      GoRoute(path: '/attendance', builder: (_, _) => const AttendanceHistoryScreen()),
      GoRoute(path: '/attendance/take', builder: (_, s) => TakeAttendanceScreen(sectionId: q(s, 'section_id'), periodId: q(s, 'period_id'), date: parseApiDate(q(s, 'date')))),
      GoRoute(path: '/homework', builder: (_, _) => const HomeworkListScreen()),
      GoRoute(path: '/homework/new', builder: (_, s) => HomeworkCreateScreen(sectionId: q(s, 'section_id'))),
      GoRoute(path: '/homework/:id', builder: (_, s) => HomeworkDetailScreen(id: s.pathParameters['id']!, studentId: q(s, 'student_id'))),
      GoRoute(path: '/absence', builder: (_, _) => const MyAbsencesScreen()),
      GoRoute(path: '/absence/new', builder: (_, s) => AbsenceFormScreen(emergency: q(s, 'kind') == 'emergency')),
      GoRoute(path: '/absence/:id', builder: (_, s) => AbsenceDetailScreen(id: s.pathParameters['id']!)),
      GoRoute(path: '/reviews', builder: (_, _) => const AbsenceReviewListScreen()),
      GoRoute(path: '/exams', builder: (_, _) => const ExamsListScreen()),
      GoRoute(path: '/exams/:id', builder: (_, s) => ExamScreen(id: s.pathParameters['id']!, attemptsUsed: toInt(q(s, 'used')) ?? 0)),
      GoRoute(path: '/announcements', builder: (_, _) => const AnnouncementsScreen()),
      GoRoute(path: '/announcements/new', builder: (_, s) => AnnouncementCreateScreen(sectionId: q(s, 'section_id'))),
      GoRoute(path: '/messages', builder: (_, _) => const ConversationsScreen()),
      GoRoute(path: '/messages/new', builder: (_, _) => const ContactsScreen()),
      GoRoute(path: '/messages/:userId', builder: (_, s) => ThreadScreen(userId: s.pathParameters['userId']!, name: q(s, 'name'))),
      // Platform owner (super_admin only; see the redirect above).
      GoRoute(
        path: '/platform/applications/:id',
        builder: (_, s) => ApplicationDetailScreen(id: s.pathParameters['id']!, initial: s.extra is PlatformInstitution ? s.extra! as PlatformInstitution : null),
      ),
      GoRoute(
        path: '/platform/institutions/:id',
        builder: (_, s) => InstitutionDetailScreen(id: s.pathParameters['id']!, initial: s.extra is PlatformInstitution ? s.extra! as PlatformInstitution : null),
      ),
      GoRoute(path: '/platform/teachers', builder: (_, s) => PlatformTeachersScreen(institutionId: q(s, 'institution_id'), title: q(s, 'name'))),
      GoRoute(path: '/platform/teachers/:id', builder: (_, s) => PlatformTeacherDetailScreen(id: s.pathParameters['id']!)),
      GoRoute(path: '/classes/:id', builder: (_, s) => ClassDetailScreen(id: s.pathParameters['id']!, name: q(s, 'name'))),
    ],
  );
}

ThemeData buildTheme(Brightness b) {
  final scheme = ColorScheme.fromSeed(seedColor: const Color(0xFF1565C0), brightness: b);
  return ThemeData(
    colorScheme: scheme,
    useMaterial3: true,
    cardTheme: const CardThemeData(elevation: 0.5, shape: RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(12)))),
    inputDecorationTheme: const InputDecorationTheme(isDense: false),
  );
}

class EduApp extends StatefulWidget {
  const EduApp({super.key});
  @override
  State<EduApp> createState() => _EduAppState();
}

class _EduAppState extends State<EduApp> {
  late final GoRouter _router;
  final List<StreamSubscription<dynamic>> _subs = [];

  @override
  void initState() {
    super.initState();
    final session = context.read<Session>();
    _router = buildRouter(session);
    final push = context.read<Services>().push;
    _subs.add(push.opened.listen(_openFromPush));
    _subs.add(push.foreground.listen((data) {
      session.refreshUnread();
      if (changesTimetable(data)) session.timetableChanged();
      final route = routeForNotification(data);
      final msg = data['title'];
      if (msg != null) {
        scaffoldMessengerKey.currentState?.showSnackBar(SnackBar(
          content: Text(msg),
          action: route == null ? null : SnackBarAction(label: '›', onPressed: () => _router.push(route)),
        ));
      }
    }));
    final initial = push.initialMessage;
    if (initial != null) {
      push.initialMessage = null;
      WidgetsBinding.instance.addPostFrameCallback((_) => _openFromPush(initial));
    }
  }

  void _openFromPush(Map<String, String> data) {
    final session = context.read<Session>();
    session.refreshUnread();
    if (changesTimetable(data)) session.timetableChanged();
    final route = routeForNotification(data);
    if (route == null) return;
    if (session.status == AuthStatus.loggedIn) {
      _router.push(route);
    } else {
      // wait until bootstrap / login finished
      void listener() {
        if (session.status == AuthStatus.loggedIn) {
          session.removeListener(listener);
          _router.push(route);
        }
      }

      session.addListener(listener);
    }
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.select<Session, Locale>((s) => s.locale);
    return MaterialApp.router(
      onGenerateTitle: (c) => AppLocalizations.of(c).appTitle,
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: scaffoldMessengerKey,
      routerConfig: _router,
      locale: locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
    );
  }
}
