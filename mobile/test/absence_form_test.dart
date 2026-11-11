import 'package:edu_mobile/core/files.dart';
import 'package:edu_mobile/features/absence/absence_draft.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final today = DateTime(2026, 11, 11, 9);

  List<AbsenceIssue> check(AbsenceDraft d, {int lead = 1, List<String> docs = const [], bool forDraft = false, DateTime? override}) =>
      d.validate(today: today, leadDays: lead, documentRequiredReasons: docs, forDraft: forDraft, earliestOverride: override);

  AbsenceDraft valid() => AbsenceDraft(studentId: 'kid-1', date: DateTime(2026, 11, 13), reason: 'illness');

  test('a complete advance request is valid', () {
    expect(check(valid()), isEmpty);
  });

  test('empty form reports student, date and reason', () {
    expect(check(AbsenceDraft()), containsAll([AbsenceIssue.noStudent, AbsenceIssue.noDate, AbsenceIssue.noReason]));
  });

  test('advance request must respect lead days', () {
    expect(check(valid()..date = DateTime(2026, 11, 11)), contains(AbsenceIssue.leadTime));
    expect(check(valid()..date = DateTime(2026, 11, 12)), isEmpty);
    expect(check(valid()..date = DateTime(2026, 11, 12), lead: 2), contains(AbsenceIssue.leadTime));
  });

  test('server earliest date overrides the local calculation', () {
    expect(check(valid()..date = DateTime(2026, 11, 12), override: DateTime(2026, 11, 13)), contains(AbsenceIssue.leadTime));
  });

  test('emergency requests are only for today and skip the lead time', () {
    final e = valid()
      ..kind = 'emergency'
      ..date = DateTime(2026, 11, 11);
    expect(check(e, lead: 3), isEmpty);
    expect(check(e..date = DateTime(2026, 11, 12)), contains(AbsenceIssue.emergencyNotToday));
  });

  test('lecture scope requires a period', () {
    final d = valid()..scope = 'lecture';
    expect(check(d), contains(AbsenceIssue.noPeriod));
    expect(check(d..periodId = 'p1'), isEmpty);
  });

  test('document required for configured reasons', () {
    expect(check(valid(), docs: ['illness']), contains(AbsenceIssue.documentRequired));
    expect(check(valid()..reason = 'travel', docs: ['illness']), isEmpty);
    final withFile = valid()..files = [LocalAttachment(name: 'report.pdf', path: '/tmp/report.pdf', mimeType: 'application/pdf')];
    expect(check(withFile, docs: ['illness']), isEmpty);
  });

  test('saving as draft does not enforce lead time or documents', () {
    final d = valid()..date = DateTime(2026, 11, 11);
    expect(check(d, docs: ['illness'], forDraft: true), isEmpty);
  });

  test('details over 3000 characters are rejected', () {
    expect(check(valid()..details = 'x' * 3001), contains(AbsenceIssue.detailsTooLong));
  });

  test('payload for a parent includes the child, lecture and files', () {
    final d = valid()
      ..scope = 'lecture'
      ..periodId = 'p1'
      ..details = '  fever  ';
    final p = d.toPayload(isParent: true, fileIds: ['f1'], asDraft: true);
    expect(p, {
      'student_user_id': 'kid-1',
      'kind': 'advance',
      'scope': 'lecture',
      'absence_date': '2026-11-13',
      'timetable_period_id': 'p1',
      'reason': 'illness',
      'details': 'fever',
      'file_ids': ['f1'],
      'save_as_draft': true,
    });
    expect(valid().toPayload(isParent: false, fileIds: const []).containsKey('student_user_id'), isFalse);
  });

  test('drafts survive serialisation (offline / restart)', () {
    final d = valid()
      ..files = [LocalAttachment(name: 'a.jpg', path: '/x/a.jpg', mimeType: 'image/jpeg', uploadedId: 'f9')]
      ..details = 'hi';
    final back = AbsenceDraft.fromJson(d.toJson());
    expect(back.date, DateTime(2026, 11, 13));
    expect(back.reason, 'illness');
    expect(back.files.single.uploadedId, 'f9');
    expect(back.details, 'hi');
  });
}
