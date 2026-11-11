import 'package:dio/dio.dart';
import 'package:edu_mobile/core/api_error.dart';
import 'package:edu_mobile/core/error_text.dart';
import 'package:edu_mobile/l10n/app_localizations_ar.dart';
import 'package:edu_mobile/l10n/app_localizations_en.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  setUpAll(() => initializeDateFormatting('en'));

  group('ApiError.fromBody', () {
    test('parses code, message and object details', () {
      final e = ApiError.fromBody({
        'error': {
          'code': 'lead_time_not_met',
          'message': 'Advance requests must be submitted at least 1 day(s) before',
          'details': {'earliest_date': '2026-11-12', 'lead_days': 1, 'emergency_allowed': true},
        }
      }, status: 400)!;
      expect(e.code, 'lead_time_not_met');
      expect(e.status, 400);
      expect(e.kind, ApiErrorKind.client);
      expect(e.detailsMap['earliest_date'], '2026-11-12');
    });

    test('parses list details of choose_institution', () {
      final e = ApiError.fromBody({
        'error': {
          'code': 'choose_institution',
          'details': [
            {'code': 'demo-school', 'name': 'مدرسة'},
            {'code': 'demo-university', 'name': 'جامعة'},
          ]
        }
      }, status: 409)!;
      expect(e.detailsList.map((d) => d['code']), ['demo-school', 'demo-university']);
      expect(e.detailsMap, isEmpty);
    });

    test('returns null for non-error bodies', () {
      expect(ApiError.fromBody({'ok': true}), isNull);
      expect(ApiError.fromBody('oops'), isNull);
    });
  });

  group('ApiError.from(DioException)', () {
    final req = RequestOptions(path: '/x');
    test('connection errors are network errors', () {
      final e = ApiError.from(DioException(requestOptions: req, type: DioExceptionType.connectionError));
      expect(e.isNetwork, isTrue);
      expect(e.code, 'network');
    });
    test('timeouts', () {
      expect(ApiError.from(DioException(requestOptions: req, type: DioExceptionType.receiveTimeout)).kind, ApiErrorKind.timeout);
    });
    test('bad response with API body', () {
      final e = ApiError.from(DioException(
        requestOptions: req,
        type: DioExceptionType.badResponse,
        response: Response(requestOptions: req, statusCode: 409, data: {
          'error': {'code': 'already_decided', 'message': 'Request is already approved'}
        }),
      ));
      expect(e.code, 'already_decided');
      expect(e.status, 409);
    });
    test('413 without body becomes file_too_large', () {
      final e = ApiError.from(DioException(requestOptions: req, type: DioExceptionType.badResponse, response: Response(requestOptions: req, statusCode: 413, data: 'Too large')));
      expect(e.code, 'file_too_large');
    });
    test('500 without body is a server error', () {
      final e = ApiError.from(DioException(requestOptions: req, type: DioExceptionType.badResponse, response: Response(requestOptions: req, statusCode: 502)));
      expect(e.kind, ApiErrorKind.server);
    });
  });

  group('errorText', () {
    final en = AppLocalizationsEn();
    final ar = AppLocalizationsAr();
    test('translates known codes', () {
      expect(errorText(en, ApiError(code: 'document_required')), en.errDocumentRequired);
      expect(errorText(ar, ApiError(code: 'duplicate_request')), ar.errDuplicateRequest);
      expect(errorText(ar, ApiError(code: 'already_decided')), ar.errAlreadyDecided);
      expect(errorText(en, ApiError(code: 'not_assigned_to_section')), en.errNotAssignedToSection);
      expect(errorText(en, ApiError(code: 'login_locked')), en.errLoginLocked);
      expect(errorText(en, ApiError(code: 'choose_institution')), en.errChooseInstitution);
    });
    test('lead time message contains the earliest date and the emergency hint', () {
      final msg = errorText(en, ApiError(code: 'lead_time_not_met', details: {'earliest_date': '2026-11-12', 'emergency_allowed': true}));
      expect(msg, contains('2026'));
      expect(msg, contains(en.errLeadTimeEmergencyHint));
    });
    test('unknown codes fall back by HTTP status', () {
      expect(errorText(en, ApiError(code: 'brand_new', status: 403, kind: ApiErrorKind.client)), en.errForbidden);
      expect(errorText(en, ApiError(code: 'whatever')), en.errGeneric);
      expect(errorText(en, ApiError(code: 'network', kind: ApiErrorKind.network)), en.errNetwork);
    });
  });
}
