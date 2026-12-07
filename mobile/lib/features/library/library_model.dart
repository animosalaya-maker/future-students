import '../../core/dates.dart';
import '../../core/models.dart';

enum LoanState { returned, ok, dueSoon, overdue }

/// State of a loan of `GET /library/my` (due soon = within [soonDays] days).
LoanState loanState(Map<String, dynamic> loan, DateTime today, {int soonDays = 2}) {
  if (loan['returned_at'] != null) return LoanState.returned;
  final due = parseApiDate(str(loan['due_on']));
  if (loan['is_overdue'] == true) return LoanState.overdue;
  if (due == null) return LoanState.ok;
  final d = dateOnly(today);
  if (due.isBefore(d)) return LoanState.overdue;
  if (!due.isAfter(d.add(Duration(days: soonDays)))) return LoanState.dueSoon;
  return LoanState.ok;
}

/// What the catalog offers for a book: e-book, borrowed by me, reserved by me, available, or reservable.
enum BookAction { borrowed, reserved, ready, reserve, unavailable }

BookAction bookAction(Map<String, dynamic> b) {
  if (b['my_loan_id'] != null) return BookAction.borrowed;
  if (b['my_reservation_status'] == 'ready') return BookAction.ready;
  if (b['my_reservation_status'] == 'waiting') return BookAction.reserved;
  if ((toInt(b['copies_total']) ?? 0) <= 0) return BookAction.unavailable; // digital only
  return BookAction.reserve;
}
