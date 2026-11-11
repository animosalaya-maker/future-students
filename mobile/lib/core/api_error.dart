import 'package:dio/dio.dart';

/// Kinds of failure the UI needs to tell apart.
enum ApiErrorKind { network, timeout, server, client, unauthorized, unknown }

/// An error returned by the API (`{ "error": { "code", "message", "details" } }`) or a transport failure.
///
/// The UI switches on [code] (stable, English) and shows its own translated text.
class ApiError implements Exception {
  ApiError({required this.code, this.message, this.details, this.status, this.kind = ApiErrorKind.unknown});

  final String code;
  final String? message;
  final Object? details;
  final int? status;
  final ApiErrorKind kind;

  bool get isNetwork => kind == ApiErrorKind.network || kind == ApiErrorKind.timeout;

  /// `details` as a map, when the server sent an object (e.g. `lead_time_not_met` → `{earliest_date}`).
  Map<String, dynamic> get detailsMap => details is Map ? Map<String, dynamic>.from(details as Map) : const {};

  /// `details` as a list, when the server sent an array (e.g. `choose_institution` → `[{code,name}]`).
  List<Map<String, dynamic>> get detailsList => details is List
      ? (details as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
      : const [];

  /// Parses an API JSON body. Returns null when the body is not in the error format.
  static ApiError? fromBody(Object? body, {int? status}) {
    if (body is Map && body['error'] is Map) {
      final e = body['error'] as Map;
      final code = (e['code'] ?? '').toString();
      return ApiError(
        code: code.isEmpty ? 'unknown' : code,
        message: e['message']?.toString(),
        details: e['details'],
        status: status,
        kind: _kindForStatus(status),
      );
    }
    return null;
  }

  static ApiErrorKind _kindForStatus(int? status) {
    if (status == null) return ApiErrorKind.unknown;
    if (status == 401) return ApiErrorKind.unauthorized;
    if (status >= 500) return ApiErrorKind.server;
    if (status >= 400) return ApiErrorKind.client;
    return ApiErrorKind.unknown;
  }

  /// Converts anything thrown by Dio (or our own code) into an [ApiError].
  static ApiError from(Object error) {
    if (error is ApiError) return error;
    if (error is DioException) {
      if (error.error is ApiError) return error.error as ApiError;
      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
        case DioExceptionType.transformTimeout:
          return ApiError(code: 'timeout', kind: ApiErrorKind.timeout);
        case DioExceptionType.connectionError:
          return ApiError(code: 'network', kind: ApiErrorKind.network);
        case DioExceptionType.badResponse:
          final status = error.response?.statusCode;
          final parsed = fromBody(error.response?.data, status: status);
          if (parsed != null) return parsed;
          if (status == 413) return ApiError(code: 'file_too_large', status: status, kind: ApiErrorKind.client);
          return ApiError(code: 'http_$status', status: status, kind: _kindForStatus(status));
        case DioExceptionType.cancel:
          return ApiError(code: 'cancelled');
        case DioExceptionType.badCertificate:
          return ApiError(code: 'bad_certificate', kind: ApiErrorKind.network);
        case DioExceptionType.unknown:
          // SocketException etc. surface here on mobile
          return ApiError(code: 'network', message: error.message, kind: ApiErrorKind.network);
      }
    }
    return ApiError(code: 'unknown', message: error.toString());
  }

  @override
  String toString() => 'ApiError($status $code: $message)';
}
