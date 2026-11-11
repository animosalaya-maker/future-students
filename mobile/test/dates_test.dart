import 'package:edu_mobile/core/dates.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('earliest advance date is today + lead days (time of day ignored)', () {
    final now = DateTime(2026, 11, 11, 23, 59);
    expect(earliestAdvanceDate(now, 1), DateTime(2026, 11, 12));
    expect(earliestAdvanceDate(now, 0), DateTime(2026, 11, 11));
    expect(earliestAdvanceDate(now, 3), DateTime(2026, 11, 14));
    expect(earliestAdvanceDate(now, -2), DateTime(2026, 11, 11), reason: 'negative lead days are treated as 0');
  });

  test('lead time crosses month and year boundaries', () {
    expect(earliestAdvanceDate(DateTime(2026, 12, 30), 3), DateTime(2027, 1, 2));
    expect(earliestAdvanceDate(DateTime(2028, 2, 28), 1), DateTime(2028, 2, 29));
  });

  test('meetsLeadTime', () {
    final today = DateTime(2026, 11, 11, 8);
    expect(meetsLeadTime(DateTime(2026, 11, 11), today, 1), isFalse);
    expect(meetsLeadTime(DateTime(2026, 11, 12), today, 1), isTrue);
    expect(meetsLeadTime(DateTime(2026, 11, 12, 0, 1), today, 2), isFalse);
    expect(meetsLeadTime(DateTime(2026, 11, 11), today, 0), isTrue);
  });

  test('API date round trip', () {
    expect(apiDate(DateTime(2026, 3, 5)), '2026-03-05');
    expect(parseApiDate('2026-03-05'), DateTime(2026, 3, 5));
    expect(parseApiDate('2026-03-05T10:00:00Z'), DateTime(2026, 3, 5));
    expect(parseApiDate('bad'), isNull);
    expect(parseApiDate(null), isNull);
  });

  test('time and countdown formatting', () {
    expect(formatTimeOfDay('08:00:00'), '08:00');
    expect(formatCountdown(const Duration(minutes: 5, seconds: 3)), '05:03');
    expect(formatCountdown(const Duration(hours: 1, minutes: 2, seconds: 3)), '1:02:03');
    expect(formatCountdown(const Duration(seconds: -5)), '00:00');
  });
}
