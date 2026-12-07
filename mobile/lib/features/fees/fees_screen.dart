import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../state/session.dart';
import '../../widgets/common.dart';
import 'fees_model.dart';

Color invoiceStatusColor(String status) => switch (status) {
      'paid' => Colors.green.shade700,
      'partially_paid' => Colors.blue.shade700,
      'overdue' => Colors.red.shade700,
      'cancelled' => Colors.grey.shade600,
      _ => Colors.orange.shade800, // unpaid
    };

/// Selects [studentId] as the viewed child (parents) when a notification points at one.
void selectChildFromLink(BuildContext context, String? studentId) {
  if (studentId == null) return;
  final s = context.read<Session>();
  if ((s.me?.isParent ?? false) && s.children.any((c) => c.id == studentId) && s.selectedChild?.id != studentId) {
    WidgetsBinding.instance.addPostFrameCallback((_) => s.selectChild(studentId));
  }
}

/// "الأقساط": invoices, balance and receipts of the child / the student (`GET /fees/students/:id/balance`).
class FeesScreen extends StatefulWidget {
  const FeesScreen({super.key, this.studentId});
  final String? studentId;
  @override
  State<FeesScreen> createState() => _FeesScreenState();
}

class _FeesScreenState extends State<FeesScreen> {
  @override
  void initState() {
    super.initState();
    selectChildFromLink(context, widget.studentId);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.fees)),
      body: StudentScope(
        builder: (context, sid) => RemoteView(
          cacheKey: 'fees.$sid',
          load: () => context.services.api.get('/fees/students/$sid/balance'),
          isEmpty: (d) => asList(asMap(d)['invoices']).isEmpty,
          emptyText: l.noInvoices,
          emptyIcon: Icons.receipt_long_outlined,
          builder: (context, data, reload) => FeesView(data: asMap(data), today: DateTime.now()),
        ),
      ),
    );
  }
}

/// Totals card, invoices with status chips and the payment history.
class FeesView extends StatelessWidget {
  const FeesView({super.key, required this.data, required this.today});
  final Map<String, dynamic> data;
  final DateTime today;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final cur = str(data['currency']);
    final totals = asMap(data['totals']);
    String money(Object? v, [String? c]) => formatMoney(v, c ?? cur, l.localeName);
    final invoices = sortInvoices(asList(data['invoices']).where((i) => i['status'] != 'cancelled'), today);
    final payments = asList(data['payments']);
    final overdue = toDouble(totals['overdue']) ?? 0;
    final next = parseApiDate(str(totals['next_due_on']));
    return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
      Card(
        key: const Key('fees-balance'),
        color: overdue > 0 ? Colors.red.shade50 : t.colorScheme.primaryContainer,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.feesBalance, style: t.textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(money(totals['balance']), style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            Wrap(spacing: 16, runSpacing: 4, children: [
              Text('${l.feesBilled}: ${money(totals['billed'])}'),
              Text('${l.feesPaid}: ${money(totals['paid'])}'),
              if ((toDouble(totals['discount']) ?? 0) > 0) Text('${l.feesDiscount}: ${money(totals['discount'])}'),
              if (overdue > 0) Text('${l.feesOverdue}: ${money(overdue)}', style: TextStyle(color: Colors.red.shade700, fontWeight: FontWeight.bold)),
              if (next != null) Text(l.nextDue(formatDate(next, l.localeName))),
            ]),
          ]),
        ),
      ),
      SectionTitle(l.invoices),
      for (final i in invoices)
        Builder(builder: (context) {
          final st = i.effectiveStatus(today);
          return Card(
            child: ListTile(
              title: Text(i.description),
              subtitle: Text([
                i.number,
                if (i.dueOn != null) l.dueOn(formatDate(i.dueOn!, l.localeName)),
                '${l.feesTotal}: ${money(i.total, i.currency)}',
                if (i.paid > 0 && i.balance > 0) '${l.feesRemaining}: ${money(i.balance, i.currency)}',
              ].join('\n')),
              isThreeLine: true,
              trailing: StatusChip(key: ValueKey('invoice-${i.number}-$st'), label: l.invoiceStatus(st), color: invoiceStatusColor(st)),
            ),
          );
        }),
      if (payments.isNotEmpty) ...[
        SectionTitle(l.paymentHistory),
        for (final p in payments)
          Card(
            child: ListTile(
              leading: Icon(p['kind'] == 'refund' ? Icons.undo : Icons.receipt_outlined, color: p['kind'] == 'refund' ? Colors.orange.shade800 : Colors.green.shade700),
              title: Text('${p['kind'] == 'refund' ? '−' : ''}${money(p['amount'], str(p['currency']).isEmpty ? null : str(p['currency']))}'),
              subtitle: Text([
                l.receiptNo(str(p['receipt_no'])),
                str(p['invoice_description']),
                displayTimestamp(p['paid_at'], l.localeName),
                if (p['method'] != null) l.paymentMethod(str(p['method'])),
              ].where((e) => e.isNotEmpty).join(' • ')),
            ),
          ),
      ],
    ]);
  }
}
