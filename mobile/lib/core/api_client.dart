import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'api_error.dart';
import 'config.dart';
import 'token_store.dart';

/// A file ready to be uploaded with `POST /api/files` (multipart field `files`).
class UploadFile {
  UploadFile({required this.name, required this.bytes, this.mimeType});
  final String name;
  final Uint8List bytes;
  final String? mimeType;
}

/// Thin wrapper over Dio:
/// * adds the bearer token,
/// * on a 401 refreshes the session once (refresh tokens rotate, so concurrent requests share
///   a single in-flight refresh) and retries,
/// * converts every failure into an [ApiError].
class ApiClient {
  ApiClient({
    required this.tokens,
    String? baseUrl,
    HttpClientAdapter? adapter,
  }) : baseUrl = (baseUrl ?? AppConfig.apiBaseUrl).replaceAll(RegExp(r'/+$'), '') {
    final options = BaseOptions(
      baseUrl: '${this.baseUrl}/api',
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 30),
      sendTimeout: const Duration(seconds: 120),
      contentType: Headers.jsonContentType,
      responseType: ResponseType.json,
    );
    dio = Dio(options);
    _refreshDio = Dio(options);
    if (adapter != null) {
      dio.httpClientAdapter = adapter;
      _refreshDio.httpClientAdapter = adapter;
    }
    dio.interceptors.add(InterceptorsWrapper(onRequest: _onRequest, onError: _onError));
  }

  final String baseUrl;
  final TokenStore tokens;
  late final Dio dio;
  late final Dio _refreshDio;

  /// Called when the session cannot be refreshed any more (refresh token expired / revoked).
  void Function()? onSessionExpired;

  Tokens? _cached;
  bool _loaded = false;
  Future<Tokens?>? _refreshing;

  Future<Tokens?> currentTokens() async {
    if (!_loaded) {
      _cached = await tokens.read();
      _loaded = true;
    }
    return _cached;
  }

  Future<void> saveSession(Map<String, dynamic> session) async {
    final t = Tokens(session['access_token'] as String, session['refresh_token'] as String);
    _cached = t;
    _loaded = true;
    await tokens.write(t);
  }

  Future<void> clearSession() async {
    _cached = null;
    _loaded = true;
    await tokens.clear();
  }

  static bool _isAuthEndpoint(String path) =>
      path.startsWith('/auth/') && !path.startsWith('/auth/logout') && !path.startsWith('/auth/change-password');

  Future<void> _onRequest(RequestOptions o, RequestInterceptorHandler h) async {
    // login / otp / refresh / register are anonymous; everything else carries the access token
    if (!_isAuthEndpoint(o.path)) {
      final t = await currentTokens();
      if (t != null) {
        o.headers['Authorization'] = 'Bearer ${t.access}';
        o.extra['access_used'] = t.access;
      }
    }
    h.next(o);
  }

  Future<void> _onError(DioException e, ErrorInterceptorHandler h) async {
    final o = e.requestOptions;
    final is401 = e.response?.statusCode == 401;
    if (!is401 || _isAuthEndpoint(o.path) || o.extra['retried'] == true) {
      return h.next(e);
    }
    try {
      final used = o.extra['access_used'] as String?;
      var t = await currentTokens();
      if (t == null) return h.next(e);
      // Another request may already have refreshed while this one was in flight.
      if (used == null || used == t.access) {
        t = await refresh();
      }
      if (t == null) return h.next(e);
      o.headers['Authorization'] = 'Bearer ${t.access}';
      o.extra['access_used'] = t.access;
      o.extra['retried'] = true;
      final response = await dio.fetch<dynamic>(o);
      return h.resolve(response);
    } on DioException catch (err) {
      return h.next(err);
    } catch (_) {
      return h.next(e);
    }
  }

  /// Rotates the refresh token. Concurrent callers share one network call.
  Future<Tokens?> refresh() {
    return _refreshing ??= _doRefresh().whenComplete(() => _refreshing = null);
  }

  Future<Tokens?> _doRefresh() async {
    final t = await currentTokens();
    if (t == null) return null;
    try {
      final r = await _refreshDio.post<dynamic>('/auth/refresh', data: {'refresh_token': t.refresh});
      await saveSession(Map<String, dynamic>.from(r.data as Map));
      return _cached;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if (status == 401 || status == 403) {
        // refresh token expired, revoked or reused → the user must sign in again
        await clearSession();
        onSessionExpired?.call();
        return null;
      }
      rethrow; // network problem: keep the tokens, the user stays signed in
    }
  }

  // ------------------------------------------------------------------ HTTP helpers

  Future<T> _wrap<T>(Future<Response<dynamic>> Function() call) async {
    try {
      final r = await call();
      return r.data as T;
    } catch (e) {
      throw ApiError.from(e);
    }
  }

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) =>
      _wrap(() => dio.get<dynamic>(path, queryParameters: _clean(query)));

  Future<dynamic> post(String path, {Object? data, Map<String, dynamic>? query}) =>
      _wrap(() => dio.post<dynamic>(path, data: data ?? <String, dynamic>{}, queryParameters: _clean(query)));

  Future<dynamic> put(String path, {Object? data}) => _wrap(() => dio.put<dynamic>(path, data: data));

  Future<dynamic> patch(String path, {Object? data}) => _wrap(() => dio.patch<dynamic>(path, data: data));

  Future<dynamic> delete(String path) => _wrap(() => dio.delete<dynamic>(path));

  /// Uploads files and returns their ids. `sensitive` marks medical / private documents.
  Future<List<String>> upload(List<UploadFile> files, {bool sensitive = false, void Function(double)? onProgress}) async {
    if (files.isEmpty) return const [];
    final form = FormData();
    for (final f in files) {
      form.files.add(MapEntry(
        'files',
        MultipartFile.fromBytes(f.bytes, filename: f.name, contentType: f.mimeType != null ? DioMediaType.parse(f.mimeType!) : null),
      ));
    }
    final data = await _wrap<dynamic>(() => dio.post<dynamic>(
          '/files',
          data: form,
          queryParameters: sensitive ? {'sensitive': 'true'} : null,
          options: Options(contentType: 'multipart/form-data'),
          onSendProgress: onProgress == null ? null : (s, t) => t > 0 ? onProgress(s / t) : null,
        ));
    return (data as List).map((e) => (e as Map)['id'].toString()).toList();
  }

  /// Uploads proof documents for a pending sign-up (`POST /auth/signup/proof`, multipart `files`
  /// + `kind`, header `X-Signup-Token`). Anonymous: a 401 here means the upload token expired
  /// (`signup_expired`) and never triggers a session refresh. Returns the saved documents.
  Future<List<Map<String, dynamic>>> uploadSignupProof(List<UploadFile> files,
      {required String token, required String kind, void Function(double)? onProgress}) async {
    final form = FormData()..fields.add(MapEntry('kind', kind));
    for (final f in files) {
      form.files.add(MapEntry(
        'files',
        MultipartFile.fromBytes(f.bytes, filename: f.name, contentType: f.mimeType != null ? DioMediaType.parse(f.mimeType!) : null),
      ));
    }
    final data = await _wrap<dynamic>(() => dio.post<dynamic>(
          '/auth/signup/proof',
          data: form,
          options: Options(contentType: 'multipart/form-data', headers: {'X-Signup-Token': token}),
          onSendProgress: onProgress == null ? null : (s, t) => t > 0 ? onProgress(s / t) : null,
        ));
    return data is List ? data.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : const [];
  }

  /// Resolves a signed download URL; relative URLs are made absolute against the API host.
  Future<Uri> fileLink(String fileId) async {
    final r = Map<String, dynamic>.from(await get('/files/$fileId/link') as Map);
    final url = r['url'].toString();
    final u = Uri.parse(url);
    return u.hasScheme ? u : Uri.parse(baseUrl).resolveUri(u);
  }

  static Map<String, dynamic>? _clean(Map<String, dynamic>? q) {
    if (q == null) return null;
    final out = <String, dynamic>{};
    q.forEach((k, v) {
      if (v != null && v.toString().isNotEmpty) out[k] = v;
    });
    return out;
  }
}
