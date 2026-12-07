import '../../core/models.dart';

/// How one entry of `GET /timetables/my` is shown, after substitutions for that date.
enum PeriodKind {
  /// A normal lesson.
  normal,

  /// Student/parent view: the usual teacher is absent and [PeriodInfo.substituteName] takes the class.
  substitute,

  /// No teacher: the class has a free / study period.
  freePeriod,

  /// The teacher is absent and no substitute is assigned yet.
  openCover,

  /// Teacher view: this own lesson is covered by someone else (shown greyed).
  coveredByOther,

  /// Teacher view: a lesson this teacher covers for an absent colleague.
  coverDuty,
}

class PeriodInfo {
  const PeriodInfo(this.kind, {this.substituteName, this.originalTeacherName, this.note, this.subStatus});
  final PeriodKind kind;
  final String? substituteName;
  final String? originalTeacherName;
  final String? note;

  /// Raw substitution status for teacher-absent lessons (`assigned` / `free_period` / `open`).
  final String? subStatus;

  /// Greyed out and not tappable (the teacher does not teach this lesson).
  bool get muted => kind == PeriodKind.coveredByOther;
}

String? _nonEmpty(Object? v) {
  final s = v?.toString().trim();
  return s == null || s.isEmpty ? null : s;
}

/// Maps a period map from the API to what the timetable shows.
PeriodInfo describePeriod(Map<String, dynamic> p) {
  if (p['is_substitution'] == true) {
    return PeriodInfo(PeriodKind.coverDuty, originalTeacherName: _nonEmpty(p['original_teacher_name']));
  }
  final sub = p['substitution'] is Map ? asMap(p['substitution']) : null;
  final status = sub == null ? null : str(sub['status']);
  final name = sub == null ? null : _nonEmpty(sub['substitute_name']);
  final note = sub == null ? null : _nonEmpty(sub['note']);
  if (p['teacher_absent'] == true) {
    return PeriodInfo(PeriodKind.coveredByOther, substituteName: status == 'assigned' ? name : null, note: note, subStatus: status ?? 'open');
  }
  return switch (status) {
    'assigned' => PeriodInfo(PeriodKind.substitute, substituteName: name, note: note, subStatus: status),
    'free_period' => PeriodInfo(PeriodKind.freePeriod, note: note, subStatus: status),
    'open' => PeriodInfo(PeriodKind.openCover, note: note, subStatus: status),
    _ => const PeriodInfo(PeriodKind.normal),
  };
}

/// Sections a substitute may take attendance for on that date (`is_substitution` entries),
/// as `{id, display_name, is_cover}` maps, without the ones already in [known].
List<Map<String, dynamic>> coverSections(List<Map<String, dynamic>> periods, Iterable<String> known) {
  final seen = {...known};
  final out = <Map<String, dynamic>>[];
  for (final p in periods) {
    if (p['is_substitution'] != true) continue;
    final id = str(p['section_id']);
    if (id.isEmpty || !seen.add(id)) continue;
    out.add({'id': id, 'display_name': str(p['section_name']), 'is_cover': true});
  }
  return out;
}
