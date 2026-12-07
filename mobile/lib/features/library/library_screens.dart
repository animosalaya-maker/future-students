import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../widgets/common.dart';
import 'library_model.dart';

Color loanStateColor(LoanState s) => switch (s) {
      LoanState.overdue => Colors.red.shade700,
      LoanState.dueSoon => Colors.orange.shade800,
      LoanState.returned => Colors.grey.shade600,
      LoanState.ok => Colors.green.shade700,
    };

/// Opens an e-book through its short-lived signed link (`GET /library/books/:id/read`).
Future<void> openEbook(BuildContext context, String bookId) async {
  try {
    final api = context.services.api;
    final r = asMap(await api.get('/library/books/$bookId/read'));
    final u = Uri.parse(str(r['url']));
    await launchUrl(u.hasScheme ? u : Uri.parse(api.baseUrl).resolveUri(u), mode: LaunchMode.externalApplication);
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

Future<void> reserveBook(BuildContext context, String bookId, Future<void> Function() reload) async {
  final l = context.l;
  try {
    final r = asMap(await context.services.api.post('/library/books/$bookId/reserve'));
    if (!context.mounted) return;
    showOk(context, r['status'] == 'ready' ? l.reservationReady : l.reservationWaiting(toInt(r['position']) ?? 1));
    await reload();
  } catch (e) {
    if (context.mounted) showError(context, e);
  }
}

/// "المكتبة": catalog (search) and "my library" (loans, reservations).
class LibraryScreen extends StatelessWidget {
  const LibraryScreen({super.key, this.initialTab = 0});
  final int initialTab;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return DefaultTabController(
      length: 2,
      initialIndex: initialTab.clamp(0, 1),
      child: Scaffold(
        appBar: AppBar(
          title: Text(l.library),
          bottom: TabBar(tabs: [Tab(text: l.catalog), Tab(text: l.myLibrary)]),
        ),
        body: const TabBarView(children: [_Catalog(), MyLibraryView()]),
      ),
    );
  }
}

class _Catalog extends StatefulWidget {
  const _Catalog();
  @override
  State<_Catalog> createState() => _CatalogState();
}

class _CatalogState extends State<_Catalog> {
  final _q = TextEditingController();
  String _query = '';
  bool _digital = false;
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    _q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
        child: TextField(
          controller: _q,
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: l.searchBooks, border: const OutlineInputBorder(), isDense: true),
          onChanged: (v) {
            _debounce?.cancel();
            _debounce = Timer(const Duration(milliseconds: 400), () => setState(() => _query = v.trim()));
          },
          onSubmitted: (v) => setState(() => _query = v.trim()),
        ),
      ),
      Align(
        alignment: AlignmentDirectional.centerStart,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: FilterChip(label: Text(l.ebooksOnly), selected: _digital, onSelected: (v) => setState(() => _digital = v)),
        ),
      ),
      Expanded(
        child: RemoteView(
          key: ValueKey('$_query|$_digital'),
          cacheKey: _query.isEmpty && !_digital ? 'library.books' : null,
          load: () => context.services.api.get('/library/books', query: {'q': _query, if (_digital) 'digital': 'true'}),
          emptyText: l.noBooks,
          emptyIcon: Icons.local_library_outlined,
          builder: (context, data, reload) => ListView(padding: const EdgeInsets.only(bottom: 32), children: [
            for (final b in asList(data)) BookTile(book: b, reload: reload),
          ]),
        ),
      ),
    ]);
  }
}

class BookTile extends StatelessWidget {
  const BookTile({super.key, required this.book, required this.reload});
  final Map<String, dynamic> book;
  final Future<void> Function() reload;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final action = bookAction(book);
    final available = toInt(book['available_copies']) ?? 0;
    final digital = book['has_digital'] == true;
    final id = str(book['id']);
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(str(book['title']), style: Theme.of(context).textTheme.titleMedium),
          Text([str(book['author']), str(book['category'])].where((e) => e.isNotEmpty).join(' • ')),
          const SizedBox(height: 4),
          Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
            if ((toInt(book['copies_total']) ?? 0) > 0)
              StatusChip(
                label: available > 0 ? l.copiesAvailable(available) : l.allCopiesOut,
                color: available > 0 ? Colors.green.shade700 : Colors.orange.shade800,
              ),
            if (digital) StatusChip(label: l.ebook, color: Colors.indigo.shade600, icon: Icons.menu_book),
            if (action == BookAction.borrowed) StatusChip(label: l.borrowedByMe, color: Colors.blue.shade700),
            if (action == BookAction.reserved) StatusChip(label: l.reservedByMe, color: Colors.purple.shade600),
            if (action == BookAction.ready) StatusChip(label: l.readyForPickup, color: Colors.green.shade700),
          ]),
          Row(mainAxisAlignment: MainAxisAlignment.end, children: [
            if (digital) TextButton.icon(onPressed: () => openEbook(context, id), icon: const Icon(Icons.open_in_new, size: 18), label: Text(l.readOnline)),
            if (action == BookAction.reserve)
              TextButton.icon(onPressed: () => reserveBook(context, id, reload), icon: const Icon(Icons.bookmark_add_outlined, size: 18), label: Text(l.reserveBook)),
          ]),
        ]),
      ),
    );
  }
}

/// My loans (due dates, overdue highlighted) and reservations (`GET /library/my`).
class MyLibraryView extends StatelessWidget {
  const MyLibraryView({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return RemoteView(
      cacheKey: 'library.my',
      load: () => context.services.api.get('/library/my'),
      isEmpty: (d) => asList(asMap(d)['loans']).isEmpty && asList(asMap(d)['reservations']).isEmpty,
      emptyText: l.noLoans,
      emptyIcon: Icons.local_library_outlined,
      builder: (context, data, reload) {
        final d = asMap(data);
        final today = DateTime.now();
        final loans = asList(d['loans']);
        return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
          Card(child: ListTile(leading: const Icon(Icons.info_outline), title: Text(l.loansLimit(toInt(d['active_loans']) ?? 0, toInt(d['max_loans']) ?? 0)))),
          if (loans.isNotEmpty) SectionTitle(l.myLoans),
          for (final loan in loans) LoanTile(loan: loan, today: today, reload: reload),
          if (asList(d['reservations']).isNotEmpty) SectionTitle(l.myReservations),
          for (final r in asList(d['reservations']))
            Card(
              child: ListTile(
                leading: Icon(r['status'] == 'ready' ? Icons.check_circle : Icons.hourglass_top, color: r['status'] == 'ready' ? Colors.green.shade700 : null),
                title: Text(str(r['title'])),
                subtitle: Text(r['status'] == 'ready' ? l.readyForPickup : l.queuePosition(toInt(r['position']) ?? 1)),
                trailing: IconButton(
                  tooltip: l.cancel,
                  icon: const Icon(Icons.close),
                  onPressed: () async {
                    if (!await confirm(context, l.cancelReservationQ, destructive: true)) return;
                    if (!context.mounted) return;
                    try {
                      await context.services.api.delete('/library/reservations/${r['id']}');
                      await reload();
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    }
                  },
                ),
              ),
            ),
        ]);
      },
    );
  }
}

class LoanTile extends StatelessWidget {
  const LoanTile({super.key, required this.loan, required this.today, this.reload});
  final Map<String, dynamic> loan;
  final DateTime today;
  final Future<void> Function()? reload;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final st = loanState(loan, today);
    final color = loanStateColor(st);
    final due = displayApiDate(loan['due_on'], l.localeName);
    final label = switch (st) {
      LoanState.overdue => l.loanOverdue(toInt(loan['days_overdue']) ?? 1),
      LoanState.dueSoon => l.loanDueSoon,
      LoanState.returned => l.loanReturned,
      LoanState.ok => l.loanActive,
    };
    return Card(
      key: ValueKey('loan-${loan['id']}-${st.name}'),
      shape: st == LoanState.overdue ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: color, width: 1.5)) : null,
      color: st == LoanState.overdue ? color.withValues(alpha: 0.06) : null,
      child: ListTile(
        leading: Icon(Icons.menu_book, color: color),
        title: Text(str(loan['title'])),
        subtitle: Text(st == LoanState.returned ? displayTimestamp(loan['returned_at'], l.localeName) : l.dueOn(due)),
        trailing: StatusChip(label: label, color: color),
        // renewing happens on tap (overdue books can only be renewed at the library)
        onTap: reload == null || st == LoanState.returned || st == LoanState.overdue
            ? null
            : () async {
                if (!await confirm(context, l.renewQ(str(loan['title'])), okLabel: l.renew)) return;
                if (!context.mounted) return;
                try {
                  await context.services.api.post('/library/loans/${loan['id']}/renew');
                  if (context.mounted) showOk(context, l.loanRenewed);
                  await reload!();
                } catch (e) {
                  if (context.mounted) showError(context, e);
                }
              },
      ),
    );
  }
}
