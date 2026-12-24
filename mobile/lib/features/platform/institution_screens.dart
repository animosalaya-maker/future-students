import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/models.dart';
import '../../widgets/common.dart';
import 'owner_widgets.dart';
import 'platform_api.dart';

/// Every institution on the platform (`GET /platform/institutions`), pending applications first.
class InstitutionsTab extends StatefulWidget {
  const InstitutionsTab({super.key});
  @override
  State<InstitutionsTab> createState() => _InstitutionsTabState();
}

class _InstitutionsTabState extends State<InstitutionsTab> {
  final _view = GlobalKey<RemoteViewState>();
  final _search = TextEditingController();
  Timer? _debounce;
  String? _approval;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _reload() => _view.currentState?.reload();

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    Widget chip(String? value, String label) => Padding(
      padding: const EdgeInsetsDirectional.only(end: 6),
      child: ChoiceChip(
        key: Key('approval-${value ?? 'all'}'),
        label: Text(label),
        selected: _approval == value,
        onSelected: (_) {
          setState(() => _approval = value);
          _reload();
        },
      ),
    );
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
          child: TextField(
            key: const Key('institutions-search'),
            controller: _search,
            onChanged: (_) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 400), _reload);
            },
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: l.ownSearchInstitutions,
              border: const OutlineInputBorder(),
              isDense: true,
            ),
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            children: [
              chip(null, l.ownAll),
              chip('pending', l.ownInstStatus('pending')),
              chip('approved', l.ownInstStatus('active')),
              chip('rejected', l.ownInstStatus('rejected')),
            ],
          ),
        ),
        Expanded(
          child: RemoteView(
            key: _view,
            load: () async => (await platformApi(context).institutions(approvalStatus: _approval, q: _search.text.trim())).map((i) => i.raw).toList(),
            emptyText: l.ownNoInstitutions,
            emptyIcon: Icons.domain_disabled_outlined,
            builder: (context, data, reload) {
              final rows = asList(data).map(PlatformInstitution.new).toList();
              return ListView.separated(
                itemCount: rows.length,
                separatorBuilder: (_, _) => const Divider(height: 1),
                itemBuilder: (c, i) {
                  final x = rows[i];
                  return ListTile(
                    key: Key('institution-${x.id}'),
                    leading: Icon(x.isUniversity ? Icons.account_balance_outlined : Icons.school_outlined),
                    title: Text(x.name),
                    subtitle: Text([x.code, l.institutionType(x.type), if (x.place.isNotEmpty) x.place].join(' • ')),
                    trailing: InstitutionStatusChip(x),
                    onTap: () async {
                      final changed = await context.push<bool>(x.isPending ? '/platform/applications/${x.id}' : '/platform/institutions/${x.id}', extra: x);
                      if (changed == true) await reload();
                    },
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}

/// Basic details of one institution; pending ones link to their application.
class InstitutionDetailScreen extends StatelessWidget {
  const InstitutionDetailScreen({super.key, required this.id, this.initial});
  final String id;
  final PlatformInstitution? initial;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(initial?.name ?? l.ownNavInstitutions)),
      body: RemoteView(
        load: () async {
          if (initial != null) return initial!.raw;
          final i = await platformApi(context).institution(id);
          return i?.raw ?? <String, dynamic>{};
        },
        isEmpty: (d) => asMap(d).isEmpty,
        emptyText: l.ownNoInstitutions,
        builder: (context, data, reload) {
          final x = PlatformInstitution(asMap(data));
          return ListView(
            padding: const EdgeInsets.only(bottom: 24),
            children: [
              ListTile(
                contentPadding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                leading: Icon(x.isUniversity ? Icons.account_balance_outlined : Icons.school_outlined, size: 36),
                title: Text(x.name, style: Theme.of(context).textTheme.titleLarge),
                subtitle: Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      TypeChip(x.type),
                      InstitutionStatusChip(x),
                      if (x.subscriptionStatus != null && !x.isPending)
                        StatusChip(label: l.ownSubscription(x.subscriptionStatus!), color: Colors.blueGrey.shade600),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 8),
              FactList([
                (l.ownCode, LtrText(x.code)),
                (l.ownPlace, x.place),
                (l.ownAddress, x.address),
                (l.ownPhone, x.phone == null ? null : LtrText(x.phone!)),
                (l.ownEmail, x.email == null ? null : LtrText(x.email!)),
                (l.ownApplicant, x.principalName),
                (l.ownAppliedAt, x.createdAt == null ? null : dayText(l, x.createdAt)),
                (l.ownDecisionNote, x.approvalNote),
              ]),
              const SizedBox(height: 8),
              if (x.isPending)
                Card(
                  margin: const EdgeInsets.symmetric(horizontal: 12),
                  child: ListTile(
                    leading: Icon(Icons.fact_check_outlined, color: Colors.orange.shade800),
                    title: Text(l.ownOpenApplication),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/platform/applications/${x.id}', extra: x),
                  ),
                )
              else
                Card(
                  margin: const EdgeInsets.symmetric(horizontal: 12),
                  child: ListTile(
                    key: const Key('institution-teachers'),
                    leading: const Icon(Icons.co_present_outlined),
                    title: Text(l.ownInstitutionTeachers),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push(Uri(path: '/platform/teachers', queryParameters: {'institution_id': x.id, 'name': x.name}).toString()),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
