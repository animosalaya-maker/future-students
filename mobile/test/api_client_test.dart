import 'package:edu_mobile/core/api_client.dart';
import 'package:edu_mobile/core/api_error.dart';
import 'package:edu_mobile/core/token_store.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fake_adapter.dart';

void main() {
  test('concurrent 401s share a single refresh and retry with the rotated token', () async {
    var refreshes = 0;
    final store = MemoryTokenStore(const Tokens('old-access', 'refresh-1'));
    late FakeAdapter adapter;
    adapter = FakeAdapter((o) async {
      if (o.path == '/auth/refresh') {
        refreshes++;
        expect((o.data as Map)['refresh_token'], 'refresh-1');
        await Future<void>.delayed(const Duration(milliseconds: 20));
        return (200, {'access_token': 'new-access', 'refresh_token': 'refresh-2', 'user': {}});
      }
      if (o.headers['Authorization'] == 'Bearer new-access') return (200, {'path': o.path});
      return (401, {'error': {'code': 'invalid_token'}});
    });
    final api = ApiClient(tokens: store, baseUrl: 'http://test', adapter: adapter);

    final results = await Future.wait([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(results.map((r) => (r as Map)['path']), ['/a', '/b', '/c']);
    expect(refreshes, 1);
    expect(store.tokens!.refresh, 'refresh-2', reason: 'rotated refresh token is saved');
  });

  test('failed refresh clears the session and reports expiry', () async {
    final store = MemoryTokenStore(const Tokens('a', 'r'));
    final adapter = FakeAdapter((o) async {
      if (o.path == '/auth/refresh') return (401, {'error': {'code': 'refresh_token_reused'}});
      return (401, {'error': {'code': 'invalid_token'}});
    });
    final api = ApiClient(tokens: store, baseUrl: 'http://test', adapter: adapter);
    var expired = false;
    api.onSessionExpired = () => expired = true;

    await expectLater(api.get('/me'), throwsA(isA<ApiError>().having((e) => e.status, 'status', 401)));
    expect(expired, isTrue);
    expect(store.tokens, isNull);
  });

  test('login errors are not turned into refresh attempts', () async {
    final adapter = FakeAdapter((o) async => (401, {'error': {'code': 'invalid_credentials'}}));
    final api = ApiClient(tokens: MemoryTokenStore(const Tokens('a', 'r')), baseUrl: 'http://test', adapter: adapter);
    await expectLater(api.post('/auth/login', data: {}), throwsA(isA<ApiError>().having((e) => e.code, 'code', 'invalid_credentials')));
    expect(adapter.requests.where((r) => r.path == '/auth/refresh'), isEmpty);
    expect(adapter.requests.single.headers.containsKey('Authorization'), isFalse);
  });
}
