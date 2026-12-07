import 'package:edu_mobile/app.dart';
import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/local_store.dart';
import 'package:edu_mobile/core/push_service.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:edu_mobile/features/grades/grades_screen.dart';
import 'package:edu_mobile/features/notifications/notifications_screen.dart';
import 'package:edu_mobile/features/substitutions/substitution_model.dart';
import 'package:edu_mobile/features/substitutions/teacher_absence_draft.dart';
import 'package:edu_mobile/features/timetable/timetable_screen.dart';
import 'package:edu_mobile/l10n/app_localizations.dart';
import 'package:edu_mobile/state/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_adapter.dart';

Future<Widget> _host(Widget child, {FakeAdapter? adapter, Locale locale = const Locale('ar')}) async {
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
      home: Scaffold(body: child),
    ),
  );
}

void main() {
  group('substitution display mapping', () {
    test('normal lesson', () {
      expect(describePeriod({'subject_name': 'Math'}).kind, PeriodKind.normal);
      expect(describePeriod({'substitution': null}).kind, PeriodKind.normal);
    });

    test('assigned substitute shows the name', () {
      final i = describePeriod({'substitution': {'status': 'assigned', 'substitute_name': 'Ali', 'note': ''}});
      expect(i.kind, PeriodKind.substitute);
      expect(i.substituteName, 'Ali');
      expect(i.note, isNull);
      expect(i.muted, isFalse);
    });

    test('free period and open cover', () {
      final f = describePeriod({'substitution': {'status': 'free_period', 'note': 'library'}});
      expect(f.kind, PeriodKind.freePeriod);
      expect(f.note, 'library');
      expect(describePeriod({'substitution': {'status': 'open'}}).kind, PeriodKind.openCover);
    });

    test("teacher's own covered lesson is muted", () {
      final i = describePeriod({'teacher_absent': true, 'substitution': {'status': 'assigned', 'substitute_name': 'Sara'}});
      expect(i.kind, PeriodKind.coveredByOther);
      expect(i.muted, isTrue);
      expect(i.substituteName, 'Sara');
      expect(describePeriod({'teacher_absent': true, 'substitution': {'status': 'free_period'}}).subStatus, 'free_period');
      expect(describePeriod({'teacher_absent': true}).subStatus, 'open');
    });

    test('cover duty for an absent colleague', () {
      final i = describePeriod({'is_substitution': true, 'original_teacher_name': 'Omar', 'section_name': '5 – A'});
      expect(i.kind, PeriodKind.coverDuty);
      expect(i.originalTeacherName, 'Omar');
      expect(i.muted, isFalse);
    });

    test('covered classes are offered for attendance once', () {
      final periods = [
        {'section_id': 's1', 'section_name': 'Own', 'id': 'p1'},
        {'section_id': 's2', 'section_name': '6 – B', 'id': 'p2', 'is_substitution': true},
        {'section_id': 's2', 'section_name': '6 – B', 'id': 'p3', 'is_substitution': true},
        {'section_id': 's1', 'section_name': 'Own', 'id': 'p4', 'is_substitution': true},
      ];
      expect(coverSections(periods, ['s1']), [
        {'id': 's2', 'display_name': '6 – B', 'is_cover': true},
      ]);
    });
  });

  group('teacher absence form', () {
    TeacherAbsenceDraft valid() => TeacherAbsenceDraft(teacherId: 't1', startsOn: DateTime(2026, 12, 7), endsOn: DateTime(2026, 12, 9), reason: 'sick');

    test('a complete whole-day absence is valid', () {
      expect(valid().validate(), isEmpty);
      expect(valid().toPayload(), {
        'teacher_user_id': 't1',
        'starts_on': '2026-12-07',
        'ends_on': '2026-12-09',
        'period_nos': null,
        'reason': 'sick',
        'auto_assign': true,
      });
    });

    test('teacher and start date are required', () {
      expect(TeacherAbsenceDraft().validate(), containsAll([TeacherAbsenceIssue.noTeacher, TeacherAbsenceIssue.noStart]));
    });

    test('end must not be before start; one day when no end is picked', () {
      expect((valid()..endsOn = DateTime(2026, 12, 6)).validate(), [TeacherAbsenceIssue.endBeforeStart]);
      expect((valid()..endsOn = DateTime(2026, 12, 7)).validate(), isEmpty);
      final single = valid()..endsOn = null;
      expect(single.validate(), isEmpty);
      expect(single.toPayload()['ends_on'], '2026-12-07');
    });

    test('at most 120 days', () {
      expect((valid()..endsOn = DateTime(2027, 4, 5)).validate(), isEmpty); // 120 days
      expect((valid()..endsOn = DateTime(2027, 4, 6)).validate(), [TeacherAbsenceIssue.rangeTooLong]);
    });

    test('chosen periods need at least one period and are sent sorted', () {
      final d = valid()..wholeDay = false;
      expect(d.validate(), [TeacherAbsenceIssue.noPeriods]);
      d.periods.addAll([5, 2, 3]);
      expect(d.validate(), isEmpty);
      expect(d.toPayload()['period_nos'], [2, 3, 5]);
    });

    test('reason length is limited', () {
      expect((valid()..reason = 'x' * 501).validate(), [TeacherAbsenceIssue.reasonTooLong]);
      expect(valid().toPayload().containsKey('reason'), isTrue);
      expect((valid()..reason = '  ').toPayload().containsKey('reason'), isFalse);
    });
  });

  test('substitution notifications open the timetable at the date or the covers list', () {
    expect(routeForNotification({'type': 'substitution_assigned', 'date': '2026-12-08', 'section_id': 's1'}), '/timetable?date=2026-12-08');
    expect(routeForNotification({'type': 'substitution_assigned'}), '/substitutions/mine');
    expect(routeForNotification({'type': 'substitution_class', 'section_id': 's1'}), '/timetable');
    expect(routeForNotification({'type': 'substitution_cancelled', 'substitution_id': 'x'}), '/substitutions/mine');
    expect(changesTimetable({'type': 'timetable_changed'}), isTrue);
    expect(changesTimetable({'type': 'message'}), isFalse);
  });

  test('week starts on the locale first day', () {
    // 2026-12-09 is a Wednesday
    expect(weekStartOf(DateTime(2026, 12, 9, 15), 1), DateTime(2026, 12, 7)); // Monday
    expect(weekStartOf(DateTime(2026, 12, 9), 6), DateTime(2026, 12, 5)); // Saturday
    expect(weekStartOf(DateTime(2026, 12, 6), 0), DateTime(2026, 12, 6)); // Sunday itself
  });

  testWidgets('student timetable shows substitute, free period and open cover', (tester) async {
    final adapter = FakeAdapter((o) async => (200, {
          'date': '2026-12-08',
          'periods': [
            {'id': 'p1', 'period_no': 1, 'starts_at': '08:00:00', 'ends_at': '08:45:00', 'subject_name': 'رياضيات', 'teacher_name': 'أ. سامي',
              'substitution': {'status': 'assigned', 'substitute_name': 'أ. ليلى'}},
            {'id': 'p2', 'period_no': 2, 'starts_at': '09:00:00', 'ends_at': '09:45:00', 'subject_name': 'علوم', 'substitution': {'status': 'free_period'}},
            {'id': 'p3', 'period_no': 3, 'starts_at': '10:00:00', 'ends_at': '10:45:00', 'subject_name': 'لغة', 'substitution': {'status': 'open'}},
            {'id': 'p4', 'period_no': 4, 'starts_at': '11:00:00', 'ends_at': '11:45:00', 'subject_name': 'رسم'},
          ],
        }));
    await tester.pumpWidget(await _host(DayPeriods(date: DateTime(2026, 12, 8), studentId: 'kid'), adapter: adapter));
    await tester.pumpAndSettle();
    expect(find.text('بديل: أ. ليلى'), findsOneWidget);
    expect(find.text('حصة فراغ'), findsOneWidget);
    expect(find.byKey(const ValueKey('period-badge-openCover')), findsOneWidget);
    expect(find.text('رسم'), findsOneWidget);
    expect(adapter.requests.single.queryParameters['date'], '2026-12-08');
  });

  testWidgets('GPA card shows the GPA, credits and letters', (tester) async {
    await tester.pumpWidget(await _host(
      ListView(children: [
        const GpaCard(gpa: 3.456, subjects: [
          {'credits': 3, 'letter': 'A-'},
          {'credits': 4.0, 'letter': 'B+'},
        ]),
        const LetterChip('B+'),
      ]),
      locale: const Locale('en'),
    ));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('gpa-card')), findsOneWidget);
    expect(find.text('GPA'), findsOneWidget);
    expect(find.text('3.46'), findsOneWidget);
    expect(find.text('Total credits: 7'), findsOneWidget);
    expect(find.text('B+'), findsOneWidget);
  });
}
