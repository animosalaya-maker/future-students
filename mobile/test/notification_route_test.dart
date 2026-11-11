import 'package:edu_mobile/features/notifications/notifications_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('notifications open the related item', () {
    expect(routeForNotification({'type': 'absence_request_decided', 'absence_request_id': 'r1'}), '/absence/r1');
    expect(routeForNotification({'type': 'assignment_created', 'assignment_id': 'a1'}), '/homework/a1');
    expect(routeForNotification({'type': 'message', 'message_id': 'm1', 'from': 'u1'}), '/messages/u1');
    expect(routeForNotification({'type': 'timetable_changed'}), '/timetable');
    expect(routeForNotification({'type': 'account_approved'}), isNull);
  });
}
