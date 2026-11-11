import 'package:flutter/material.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../widgets/common.dart';

/// Grades of the student (`GET /grades/student/:id`) grouped by subject.
class GradesScreen extends StatelessWidget {
  const GradesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.grades)),
      body: StudentScope(
        builder: (context, sid) => RemoteView(
          cacheKey: 'grades.$sid',
          load: () => context.services.api.get('/grades/student/$sid'),
          isEmpty: (d) => asList(asMap(d)['subjects']).isEmpty && asList(asMap(d)['certificates']).isEmpty,
          emptyText: l.noGrades,
          emptyIcon: Icons.grade_outlined,
          builder: (context, data, reload) {
            final g = asMap(data);
            final t = Theme.of(context);
            final overall = toDouble(g['overall_percent']);
            return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
              if (overall != null)
                Card(
                  color: t.colorScheme.primaryContainer,
                  child: ListTile(
                    leading: const Icon(Icons.emoji_events_outlined),
                    title: Text(l.overall),
                    trailing: Text(l.percentValue(fmtNum(overall)), style: t.textTheme.headlineSmall),
                  ),
                ),
              for (final s in asList(g['subjects']))
                Card(
                  child: ExpansionTile(
                    title: Text(str(s['subject_name'])),
                    subtitle: LinearProgressIndicator(value: ((toDouble(s['percent']) ?? 0) / 100).clamp(0, 1).toDouble()),
                    trailing: Text(s['percent'] == null ? '–' : l.percentValue(fmtNum(s['percent'])), style: t.textTheme.titleMedium),
                    children: [
                      for (final it in asList(s['items']))
                        ListTile(
                          dense: true,
                          title: Text(str(it['title'])),
                          subtitle: Text([displayTimestamp(it['created_at'] ?? it['updated_at'], l.localeName), str(it['comment'])].where((e) => e.isNotEmpty).join(' • ')),
                          trailing: Text(l.outOf(fmtNum(it['score']), fmtNum(it['max_score']))),
                        ),
                    ],
                  ),
                ),
              if (asList(g['certificates']).isNotEmpty) ...[
                SectionTitle(l.certificates),
                for (final c in asList(g['certificates']))
                  Card(
                    child: ListTile(
                      leading: const Icon(Icons.workspace_premium_outlined),
                      title: Text(str(c['title'])),
                      subtitle: Text(displayTimestamp(c['issued_at'] ?? c['created_at'], l.localeName)),
                      trailing: c['file_id'] != null ? const Icon(Icons.open_in_new) : null,
                      onTap: c['file_id'] == null
                          ? null
                          : () async {
                              try {
                                await context.services.files.open(str(c['file_id']));
                              } catch (e) {
                                if (context.mounted) showError(context, e);
                              }
                            },
                    ),
                  ),
              ],
            ]);
          },
        ),
      ),
    );
  }
}
