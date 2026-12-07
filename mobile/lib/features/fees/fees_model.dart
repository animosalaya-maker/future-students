import 'package:intl/intl.dart';

import '../../core/dates.dart';
import '../../core/models.dart';

/// Invoice states shown as chips, in the order used for sorting (most urgent first).
const invoiceStatuses = ['overdue', 'partially_paid', 'unpaid', 'paid', 'cancelled'];

/// `1250.5` + `SYP` → `1,250.50 SYP` (locale digits / separators).
String formatMoney(Object? amount, String currency, String locale) {
  final v = toDouble(amount) ?? 0;
  final f = NumberFormat.decimalPatternDigits(locale: locale, decimalDigits: 2);
  return currency.isEmpty ? f.format(v) : '${f.format(v)} $currency';
}

/// Typed view over an invoice of `GET /fees/students/:id/balance` or `GET /fees/invoices`.
class FeeInvoice {
  FeeInvoice(this.raw);
  final Map<String, dynamic> raw;

  String get id => str(raw['id']);
  String get number => str(raw['number']);
  String get description => str(raw['description']);
  String get currency => str(raw['currency']);
  double get total => toDouble(raw['total']) ?? 0;
  double get paid => toDouble(raw['paid_amount']) ?? 0;
  double get discount => toDouble(raw['discount']) ?? 0;

  /// Remaining amount (the API sends `balance`; falls back to total − paid).
  double get balance => toDouble(raw['balance']) ?? (total - paid);
  DateTime? get dueOn => parseApiDate(str(raw['due_on']));

  /// Effective status; an unpaid invoice past its due date is `overdue` even if the server value is stale.
  String effectiveStatus(DateTime today) {
    final s = str(raw['status']);
    final due = dueOn;
    if ((s == 'unpaid' || s == 'partially_paid') && due != null && due.isBefore(dateOnly(today)) && balance > 0) return 'overdue';
    return s;
  }

  bool get isOpen => !(raw['status'] == 'paid' || raw['status'] == 'cancelled');
}

/// Invoices sorted: overdue first, then open ones by due date, then paid / cancelled.
List<FeeInvoice> sortInvoices(Iterable<Map<String, dynamic>> raw, DateTime today) {
  final list = raw.map(FeeInvoice.new).toList();
  int rank(FeeInvoice i) {
    final r = invoiceStatuses.indexOf(i.effectiveStatus(today));
    return r < 0 ? invoiceStatuses.length : r;
  }

  list.sort((a, b) {
    final r = rank(a).compareTo(rank(b));
    if (r != 0) return r;
    final ad = a.dueOn, bd = b.dueOn;
    if (ad == null || bd == null) return a.number.compareTo(b.number);
    return ad.compareTo(bd);
  });
  return list;
}
