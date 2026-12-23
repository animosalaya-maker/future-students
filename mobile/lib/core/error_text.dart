import '../l10n/app_localizations.dart';
import 'api_error.dart';
import 'dates.dart';

/// Maps an API error `code` to a translated, user-facing message.
String errorText(AppLocalizations l, Object error) {
  final e = ApiError.from(error);
  switch (e.code) {
    case 'network':
    case 'bad_certificate':
      return l.errNetwork;
    case 'timeout':
      return l.errTimeout;
    case 'invalid_credentials':
      return l.errInvalidCredentials;
    case 'no_account':
      return l.errNoAccount;
    case 'google_not_configured':
    case 'invalid_google_token':
    case 'google_unavailable':
      return l.errGoogleUnavailable;
    case 'login_locked':
      return l.errLoginLocked;
    case 'choose_institution':
      return l.errChooseInstitution;
    case 'account_pending_approval':
      return l.errAccountPending;
    case 'account_inactive':
      return l.errAccountInactive;
    case 'institution_suspended':
      return l.errInstitutionSuspended;
    case 'invalid_code':
      return l.errInvalidCode;
    case 'otp_rate_limited':
      return l.errOtpRateLimited;
    case 'registration_closed':
      return l.errRegistrationClosed;
    case 'google_signup_required':
      return l.errSignupRequired;
    case 'signup_expired':
      return l.errSignupExpired;
    case 'institution_not_found':
      return l.errInstitutionNotFound;
    case 'institution_code_required':
      return l.chooseInstitutionRequired;
    case 'new_institution_required':
      return l.errNewInstitutionRequired;
    case 'duplicate_account':
      return l.errDuplicateAccount;
    case 'weak_password':
      return l.errWeakPassword;
    case 'wrong_password':
      return l.errWrongPassword;
    case 'lead_time_not_met':
      final raw = e.detailsMap['earliest_date']?.toString();
      final d = raw == null ? null : parseApiDate(raw);
      final msg = l.errLeadTimeNotMet(d == null ? (raw ?? '') : formatDate(d, l.localeName));
      return e.detailsMap['emergency_allowed'] == true ? '$msg\n${l.errLeadTimeEmergencyHint}' : msg;
    case 'ends_before_start':
      return l.errEndBeforeStart;
    case 'range_too_long':
      return l.errRangeTooLong;
    case 'absence_overlaps':
      return l.errAbsenceOverlaps;
    case 'teacher_not_available':
      return l.errTeacherNotAvailable;
    case 'insufficient_leave_balance':
      return l.errInsufficientLeave;
    case 'leave_spans_years':
      return l.errLeaveSpansYears;
    case 'overlapping_leave':
      return l.errOverlappingLeave;
    case 'cannot_decide_own_leave':
      return l.errCannotDecideOwn;
    case 'booking_conflict':
    case 'room_in_use_by_timetable':
      final slots = [
        for (final c in [...?(e.detailsMap['conflicts'] as List?), ...?(e.detailsMap['lessons'] as List?)])
          if (c is Map) '${c['starts_at']}–${c['ends_at']}',
      ];
      final msg = e.code == 'booking_conflict' ? l.errBookingConflict : l.errRoomInUseByTimetable;
      return slots.isEmpty ? msg : '$msg (${slots.join(', ')})';
    case 'max_loans_reached':
      return l.errMaxLoans;
    case 'has_overdue_loans':
      return l.errHasOverdueLoans;
    case 'already_borrowed':
      return l.errAlreadyBorrowed;
    case 'already_reserved':
      return l.errAlreadyReserved;
    case 'no_copies_available':
      return l.errNoCopies;
    case 'book_reserved':
      return l.errBookReserved;
    case 'max_renewals':
      return l.errMaxRenewals;
    case 'loan_overdue':
      return l.errLoanOverdue;
    case 'digital_only':
      return l.errDigitalOnly;
    case 'no_digital_copy':
      return l.errNoDigitalCopy;
    case 'document_required':
      return l.errDocumentRequired;
    case 'duplicate_request':
      return l.errDuplicateRequest;
    case 'already_decided':
      return l.errAlreadyDecided;
    case 'stale_version':
      return l.errStale;
    case 'not_assigned_to_section':
    case 'teachers_can_only_post_to_their_classes':
    case 'not_a_teacher':
      return l.errNotAssignedToSection;
    case 'emergency_not_allowed':
      return l.errEmergencyNotAllowed;
    case 'emergency_today_only':
      return l.errEmergencyTodayOnly;
    case 'date_in_past':
      return l.errDateInPast;
    case 'students_cannot_submit':
      return l.errStudentsCannotSubmit;
    case 'not_your_child':
    case 'cannot_view_student':
      return l.errNotYourChild;
    case 'rejection_note_required':
      return l.errRejectionNoteRequired;
    case 'cannot_cancel':
      return l.errCannotCancel;
    case 'period_not_on_date':
    case 'period_not_in_student_timetable':
      return l.errPeriodNotOnDate;
    case 'admin_review_required':
      return l.errAdminReviewRequired;
    case 'not_a_reviewer':
      return l.errNotReviewer;
    case 'file_type_not_allowed':
    case 'invalid_file':
    case 'invalid_files':
    case 'no_files':
    case 'empty_file':
      return l.errFileType;
    case 'file_too_large':
      return l.errFileTooLarge;
    case 'too_many_files':
      return l.errTooManyFiles;
    case 'request_not_pending':
      return l.errRequestNotPending;
    case 'file_access_denied':
    case 'invalid_or_expired_link':
      return l.errFileAccessDenied;
    case 'already_graded':
      return l.errAlreadyGraded;
    case 'score_above_max':
    case 'score_above_points':
      return l.errScoreAboveMax;
    case 'due_in_past':
      return l.errDueInPast;
    case 'exam_not_started':
      return l.errExamNotStarted;
    case 'exam_ended':
    case 'exam_not_open':
      return l.errExamEnded;
    case 'no_attempts_left':
      return l.errNoAttemptsLeft;
    case 'attempt_closed':
    case 'already_submitted':
      return l.errAttemptClosed;
    case 'messaging_not_allowed':
      return l.errMessagingNotAllowed;
    case 'future_date':
      return l.errFutureDate;
    case 'student_not_enrolled':
    case 'student_not_in_section':
    case 'not_in_section':
      return l.errStudentNotEnrolled;
    case 'validation_error':
    case 'invalid_input':
    case 'invalid_json':
      return l.errValidation;
    case 'forbidden':
    case 'missing_permission':
    case 'not_owner':
    case 'students_only':
      return l.errForbidden;
    case 'not_found':
      return l.errNotFound;
    case 'missing_token':
    case 'invalid_token':
    case 'session_expired':
    case 'invalid_refresh_token':
    case 'refresh_token_reused':
      return l.errSessionExpired;
    case 'too_many_requests':
      return l.errTooManyRequests;
    case 'internal_error':
      return l.errServer;
  }
  switch (e.kind) {
    case ApiErrorKind.network:
      return l.errNetwork;
    case ApiErrorKind.timeout:
      return l.errTimeout;
    case ApiErrorKind.server:
      return l.errServer;
    case ApiErrorKind.unauthorized:
      return l.errSessionExpired;
    case ApiErrorKind.client:
      if (e.status == 403) return l.errForbidden;
      if (e.status == 404) return l.errNotFound;
      if (e.status == 429) return l.errTooManyRequests;
      return l.errGeneric;
    case ApiErrorKind.unknown:
      return l.errGeneric;
  }
}
