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
            final gpa = toDouble(g['gpa']);
            return ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 32), children: [
              if (gpa != null) GpaCard(gpa: gpa, subjects: asList(g['subjects'])),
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
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(s['percent'] == null ? '–' : l.percentValue(fmtNum(s['percent'])), style: t.textTheme.titleMedium),
                      if (s['letter'] != null) ...[const SizedBox(width: 8), LetterChip(str(s['letter']))],
                    ]),
                    children: [
                      if (s['credits'] != null || s['grade_points'] != null)
                        ListTile(
                          dense: true,
                          leading: const Icon(Icons.school_outlined, size: 20),
                          title: Text([
                            if (s['credits'] != null) l.creditsValue(fmtNum(s['credits'])),
                            if (s['grade_points'] != null) l.gradePointsValue(toDouble(s['grade_points'])!.toStringAsFixed(1)),
                          ].join(' • ')),
                        ),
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

Color letterColor(String letter) {
  final c = letter.isEmpty ? '' : letter[0].toUpperCase();
  return switch (c) {
    'A' => Colors.green.shade700,
    'B' => Colors.teal.shade700,
    'C' => Colors.orange.shade800,
    'D' => Colors.deepOrange.shade700,
    _ => Colors.red.shade700,
  };
}

/// A letter grade (A, B+, …) as a small coloured chip.
class LetterChip extends StatelessWidget {
  const LetterChip(this.letter, {super.key});
  final String letter;
  @override
  Widget build(BuildContext context) => StatusChip(label: letter, color: letterColor(letter));
}

/// University GPA on a 4.0 scale with the total credits it is weighted by.
class GpaCard extends StatelessWidget {
  const GpaCard({super.key, required this.gpa, this.subjects = const []});
  final double gpa;
  final List<Map<String, dynamic>> subjects;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    final credits = subjects.fold<double>(0, (a, s) => a + (toDouble(s['credits']) ?? 0));
    return Card(
      key: const Key('gpa-card'),
      color: t.colorScheme.secondaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(children: [
          const Icon(Icons.school, size: 36),
          const SizedBox(width: 16),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.gpa, style: t.textTheme.titleMedium),
              if (credits > 0) Text(l.totalCredits(fmtNum(credits)), style: t.textTheme.bodySmall),
              const SizedBox(height: 6),
              LinearProgressIndicator(value: (gpa / 4).clamp(0, 1).toDouble()),
            ]),
          ),
          const SizedBox(width: 16),
          Text(gpa.toStringAsFixed(2), style: t.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
          Text(' / 4.00', style: t.textTheme.bodyMedium),
        ]),
      ),
    );
  }
}
