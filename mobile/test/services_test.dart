import 'package:edu_mobile/app.dart';
import 'package:edu_mobile/core/api_error.dart';
import 'package:edu_mobile/core/error_text.dart';
import 'package:edu_mobile/features/bookings/booking_model.dart';
import 'package:edu_mobile/features/fees/fees_model.dart';
import 'package:edu_mobile/features/fees/fees_screen.dart';
import 'package:edu_mobile/features/library/library_model.dart';
import 'package:edu_mobile/features/notifications/notifications_screen.dart';
import 'package:edu_mobile/features/staff/leave_draft.dart';
import 'package:edu_mobile/features/transport/transport_model.dart';
import 'package:edu_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final today = DateTime(2026, 12, 7, 10);

  group('fees', () {
    test('money is formatted with two decimals and the currency', () {
      expect(formatMoney(1250.5, 'USD', 'en'), '1,250.50 USD');
      expect(formatMoney('0', 'TRY', 'en'), '0.00 TRY');
      expect(formatMoney(null, '', 'en'), '0.00');
    });

    test('an unpaid invoice past its due date is overdue', () {
      final inv = FeeInvoice({'status': 'unpaid', 'due_on': '2026-12-01', 'total': 100, 'paid_amount': 0});
      expect(inv.effectiveStatus(today), 'overdue');
      expect(inv.balance, 100);
      expect(FeeInvoice({'status': 'paid', 'due_on': '2026-12-01', 'total': 100, 'paid_amount': 100, 'balance': 0}).effectiveStatus(today), 'paid');
      expect(FeeInvoice({'status': 'partially_paid', 'due_on': '2026-12-20', 'total': 100, 'paid_amount': 40}).balance, 60);
    });

    test('invoices are sorted overdue first, then by due date', () {
      final sorted = sortInvoices([
        {'number': 'INV-3', 'status': 'paid', 'due_on': '2026-10-01'},
        {'number': 'INV-2', 'status': 'unpaid', 'due_on': '2027-01-01'},
        {'number': 'INV-1', 'status': 'unpaid', 'due_on': '2026-11-01', 'total': 10},
        {'number': 'INV-4', 'status': 'partially_paid', 'due_on': '2026-12-15'},
      ], today);
      expect(sorted.map((i) => i.number), ['INV-1', 'INV-4', 'INV-2', 'INV-3']);
    });

    testWidgets('fees view shows balance, status chips and receipts', (tester) async {
      await tester.pumpWidget(MaterialApp(
        locale: const Locale('ar'),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
        theme: buildTheme(Brightness.light),
        home: Scaffold(
          body: FeesView(today: today, data: {
            'currency': 'USD',
            'totals': {'billed': 300, 'paid': 140, 'balance': 160, 'overdue': 100, 'discount': 0, 'next_due_on': '2026-11-01'},
            'invoices': [
              {'id': 'a', 'number': 'INV-000001', 'description': 'القسط 1', 'total': 100, 'paid_amount': 0, 'balance': 100, 'due_on': '2026-11-01', 'status': 'overdue', 'currency': 'USD'},
              {'id': 'b', 'number': 'INV-000002', 'description': 'القسط 2', 'total': 100, 'paid_amount': 40, 'balance': 60, 'due_on': '2027-01-01', 'status': 'partially_paid', 'currency': 'USD'},
              {'id': 'c', 'number': 'INV-000003', 'description': 'القسط 3', 'total': 100, 'paid_amount': 100, 'balance': 0, 'due_on': '2026-10-01', 'status': 'paid', 'currency': 'USD'},
            ],
            'payments': [
              {'id': 'p1', 'kind': 'payment', 'receipt_no': 'RCP-000007', 'amount': 100, 'currency': 'USD', 'method': 'cash', 'paid_at': '2026-10-01T09:00:00Z', 'invoice_description': 'القسط 3'},
            ],
          }),
        ),
      ));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('fees-balance')), findsOneWidget);
      expect(find.byKey(const ValueKey('invoice-INV-000001-overdue')), findsOneWidget);
      expect(find.byKey(const ValueKey('invoice-INV-000002-partially_paid')), findsOneWidget);
      expect(find.text('متأخر'), findsWidgets);
      expect(find.text('مدفوع جزئياً'), findsOneWidget);
      await tester.scrollUntilVisible(find.textContaining('RCP-000007'), 200);
      expect(find.textContaining('إيصال RCP-000007'), findsOneWidget);
    });
  });

  test('bus trip summary takes the latest trip and its delay', () {
    expect(summarizeTrips(const []).isEmpty, isTrue);
    final s = summarizeTrips([
      {'direction': 'to_school', 'status': 'completed', 'my_status': 'dropped_off', 'events': []},
      {
        'direction': 'from_school',
        'status': 'in_progress',
        'my_status': 'boarded',
        'events': [
          {'kind': 'delay', 'delay_minutes': 15, 'message': 'traffic'},
          {'kind': 'completed', 'message': null},
        ],
      },
    ]);
    expect(s.direction, 'from_school');
    expect(s.myStatus, 'boarded');
    expect(s.delayMinutes, 15);
    expect(s.lastMessage, 'traffic');
  });

  group('library', () {
    test('loan states', () {
      expect(loanState({'due_on': '2026-12-20'}, today), LoanState.ok);
      expect(loanState({'due_on': '2026-12-09'}, today), LoanState.dueSoon);
      expect(loanState({'due_on': '2026-12-06'}, today), LoanState.overdue);
      expect(loanState({'due_on': '2026-12-20', 'is_overdue': true}, today), LoanState.overdue);
      expect(loanState({'due_on': '2026-12-01', 'returned_at': '2026-12-02T10:00:00Z'}, today), LoanState.returned);
    });

    test('catalog actions', () {
      expect(bookAction({'my_loan_id': 'l1', 'copies_total': 2}), BookAction.borrowed);
      expect(bookAction({'my_reservation_status': 'waiting', 'copies_total': 2}), BookAction.reserved);
      expect(bookAction({'my_reservation_status': 'ready', 'copies_total': 2}), BookAction.ready);
      expect(bookAction({'copies_total': 0, 'has_digital': true}), BookAction.unavailable);
      expect(bookAction({'copies_total': 1, 'available_copies': 0}), BookAction.reserve);
    });
  });

  group('leave request', () {
    LeaveDraft valid() => LeaveDraft(kind: 'annual', startsOn: DateTime(2026, 12, 14), endsOn: DateTime(2026, 12, 16), reason: ' trip ');

    test('valid request and payload', () {
      expect(valid().validate(today: today, available: 10), isEmpty);
      expect(valid().days, 3);
      expect(valid().toPayload(fileIds: ['f1']), {'kind': 'annual', 'starts_on': '2026-12-14', 'ends_on': '2026-12-16', 'reason': 'trip', 'file_ids': ['f1']});
    });

    test('dates are checked', () {
      expect(LeaveDraft().validate(today: today), contains(LeaveIssue.noStart));
      expect((valid()..endsOn = DateTime(2026, 12, 13)).validate(today: today), [LeaveIssue.endBeforeStart]);
      expect((valid()..endsOn = DateTime(2027, 1, 2)).validate(today: today), [LeaveIssue.spansYears]);
    });

    test('planned leave cannot start in the past; sick leave can', () {
      final past = valid()..startsOn = DateTime(2026, 12, 1);
      expect(past.validate(today: today), [LeaveIssue.inPast]);
      expect((past..kind = 'sick').validate(today: today), isEmpty);
    });

    test('annual leave respects the balance when known', () {
      expect(valid().validate(today: today, available: 2), [LeaveIssue.insufficientBalance]);
      expect(valid().validate(today: today), isEmpty);
      expect((valid()..kind = 'unpaid').validate(today: today, available: 0), isEmpty);
    });
  });

  group('room booking', () {
    final busy = [
      {'source': 'timetable', 'starts_at': '08:00', 'ends_at': '08:45'},
      {'source': 'booking', 'starts_at': '10:00', 'ends_at': '11:00', 'status': 'approved'},
      {'source': 'booking', 'starts_at': '12:00', 'ends_at': '13:00', 'status': 'rejected'},
    ];
    BookingDraft d() => BookingDraft(roomId: 'r1', date: DateTime(2026, 12, 8), startsAt: '09:00', endsAt: '10:00', purpose: 'Lab work');

    test('time parsing', () {
      expect(parseHhmm('08:30'), 510);
      expect(parseHhmm('8:05:00'), 485);
      expect(parseHhmm('25:00'), isNull);
      expect(hhmm(485), '08:05');
    });

    test('a free slot is valid and touching edges do not clash', () {
      expect(d().validate(today: today, busy: busy), isEmpty);
      expect(d().toPayload(), {'room_id': 'r1', 'date': '2026-12-08', 'starts_at': '09:00', 'ends_at': '10:00', 'purpose': 'Lab work'});
    });

    test('conflicts with lessons and active bookings, not with rejected ones', () {
      expect((d()..startsAt = '08:30').validate(today: today, busy: busy), [BookingIssue.conflict]);
      expect((d()..endsAt = '10:30').validate(today: today, busy: busy), [BookingIssue.conflict]);
      expect((d()
            ..startsAt = '12:00'
            ..endsAt = '12:30')
          .validate(today: today, busy: busy), isEmpty);
    });

    test('times, date and purpose are required', () {
      expect((d()..endsAt = '09:00').validate(today: today), [BookingIssue.endBeforeStart]);
      expect((d()..date = DateTime(2026, 12, 6)).validate(today: today), [BookingIssue.inPast]);
      expect(BookingDraft().validate(today: today), containsAll([BookingIssue.noRoom, BookingIssue.noDate, BookingIssue.badTime, BookingIssue.noPurpose]));
    });
  });

  test('service notifications open the right screen', () {
    expect(routeForNotification({'type': 'fee_due_soon', 'invoice_id': 'i1', 'student_id': 's1'}), '/fees?student_id=s1');
    expect(routeForNotification({'type': 'fee_payment_received', 'invoice_id': 'i1'}), '/fees');
    expect(routeForNotification({'type': 'bus_delay', 'trip_id': 't1'}), '/bus');
    expect(routeForNotification({'type': 'bus_student_boarded', 'student_id': 's2'}), '/bus?student_id=s2');
    expect(routeForNotification({'type': 'library_reservation_ready', 'book_id': 'b'}), '/library?tab=mine');
    expect(routeForNotification({'type': 'leave_request_submitted', 'leave_id': 'l'}), '/leave/review');
    expect(routeForNotification({'type': 'leave_request_decided', 'leave_id': 'l'}), '/leave');
    expect(routeForNotification({'type': 'booking_decided', 'booking_id': 'b'}), '/bookings?tab=mine');
  });

  test('booking conflicts are translated with the busy times', () async {
    final l = await AppLocalizations.delegate.load(const Locale('ar'));
    final e = ApiError(status: 409, code: 'booking_conflict', message: 'x', details: {
      'conflicts': [
        {'starts_at': '10:00', 'ends_at': '11:00'},
      ],
    });
    expect(errorText(l, e), 'القاعة محجوزة في هذا الوقت (10:00–11:00)');
    expect(errorText(l, ApiError(status: 409, code: 'max_loans_reached', message: 'x')), l.errMaxLoans);
    expect(errorText(l, ApiError(status: 400, code: 'insufficient_leave_balance', message: 'x')), l.errInsufficientLeave);
  });
}
