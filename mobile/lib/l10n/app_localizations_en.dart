// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'Future Students';

  @override
  String get loginWithGoogle => 'Sign in with Google';

  @override
  String get orDivider => 'or';

  @override
  String get errGoogleUnavailable =>
      'Google sign-in is not available on this device';

  @override
  String get errNoAccount =>
      'No account is linked to this Google user. Ask your institution to create one.';

  @override
  String get ok => 'OK';

  @override
  String get cancel => 'Cancel';

  @override
  String get save => 'Save';

  @override
  String get submit => 'Submit';

  @override
  String get retry => 'Try again';

  @override
  String get close => 'Close';

  @override
  String get send => 'Send';

  @override
  String get remove => 'Remove';

  @override
  String get confirm => 'Confirm';

  @override
  String get yes => 'Yes';

  @override
  String get no => 'No';

  @override
  String get optional => 'optional';

  @override
  String get fieldRequired => 'This field is required';

  @override
  String get loading => 'Loading…';

  @override
  String get emptyList => 'Nothing here yet';

  @override
  String get offlineCached => 'You are offline — showing the last saved data';

  @override
  String lastUpdated(String time) {
    return 'Last updated $time';
  }

  @override
  String get openFile => 'Open';

  @override
  String get attachments => 'Attachments';

  @override
  String get addAttachment => 'Add attachment';

  @override
  String get takePhoto => 'Camera';

  @override
  String get fromGallery => 'Gallery';

  @override
  String get pdfFile => 'PDF file';

  @override
  String get date => 'Date';

  @override
  String get today => 'Today';

  @override
  String get details => 'Details';

  @override
  String get status => 'Status';

  @override
  String get note => 'Note';

  @override
  String get score => 'Score';

  @override
  String get feedback => 'Feedback';

  @override
  String get title => 'Title';

  @override
  String get description => 'Description';

  @override
  String get instructions => 'Instructions';

  @override
  String get teacherLabel => 'Teacher';

  @override
  String get roomLabel => 'Room';

  @override
  String get subjectLabel => 'Subject';

  @override
  String get classLabel => 'Class';

  @override
  String get studentLabel => 'Student';

  @override
  String get institutionLabel => 'Institution';

  @override
  String periodNo(int no) {
    return 'Period $no';
  }

  @override
  String outOf(String score, String max) {
    return '$score / $max';
  }

  @override
  String percentValue(String value) {
    return '$value%';
  }

  @override
  String get webDashboardHint =>
      'For full management use the web dashboard on a computer.';

  @override
  String get loginTitle => 'Sign in';

  @override
  String get identifierLabel => 'Email or phone';

  @override
  String get identifierHint => 'name@example.com or +963912345678';

  @override
  String get passwordLabel => 'Password';

  @override
  String get loginButton => 'Sign in';

  @override
  String get loginWithSms => 'Sign in with an SMS code';

  @override
  String get loginWithPassword => 'Sign in with password';

  @override
  String get phoneLabel => 'Phone number';

  @override
  String get phoneHint => '+963912345678';

  @override
  String get phoneInvalid =>
      'Enter the number in international format, e.g. +963912345678';

  @override
  String get sendCode => 'Send code';

  @override
  String get codeLabel => '6-digit code';

  @override
  String get verifyCode => 'Verify and sign in';

  @override
  String codeSent(String phone) {
    return 'We sent a code to $phone';
  }

  @override
  String devCode(String code) {
    return 'Development code: $code';
  }

  @override
  String get changeNumber => 'Change number';

  @override
  String get chooseInstitution => 'Choose your school or university';

  @override
  String get chooseInstitutionHint =>
      'Your account exists in more than one institution.';

  @override
  String get noAccount => 'No account yet?';

  @override
  String get registerLink => 'Create an account';

  @override
  String get registerTitle => 'Create an account';

  @override
  String get registerInfo =>
      'Your school or university gives you its code. After you register, the administration has to approve your account before you can sign in.';

  @override
  String get institutionCode => 'Institution code';

  @override
  String get roleLabel => 'I am a';

  @override
  String get fullName => 'Full name';

  @override
  String get email => 'Email';

  @override
  String get phone => 'Phone';

  @override
  String get studentNo => 'Student number';

  @override
  String get confirmPassword => 'Confirm password';

  @override
  String get passwordsDontMatch => 'Passwords do not match';

  @override
  String get passwordRules => 'At least 8 characters with letters and numbers';

  @override
  String get emailOrPhoneRequired => 'Enter an email or a phone number';

  @override
  String get registerSubmit => 'Register';

  @override
  String get registrationPendingTitle => 'Registration received';

  @override
  String get registrationPendingBody =>
      'Your account is waiting for approval by the administration. You will be able to sign in once it is approved.';

  @override
  String get backToLogin => 'Back to sign in';

  @override
  String get changePassword => 'Change password';

  @override
  String get mustChangePassword =>
      'For your security, please choose a new password before continuing.';

  @override
  String get currentPassword => 'Current password';

  @override
  String get newPassword => 'New password';

  @override
  String get passwordChanged => 'Password changed';

  @override
  String get logout => 'Sign out';

  @override
  String get logoutConfirm => 'Sign out of this device?';

  @override
  String roleName(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'student': 'Student',
      'parent': 'Parent',
      'teacher': 'Teacher',
      'professor': 'Professor',
      'school_principal': 'Principal',
      'university_president': 'President',
      'vice_principal': 'Vice principal',
      'supervisor': 'Supervisor',
      'staff': 'Staff',
      'super_admin': 'Platform admin',
      'other': 'User',
    });
    return '$_temp0';
  }

  @override
  String get navHome => 'Home';

  @override
  String get navHomework => 'Homework';

  @override
  String get navTimetable => 'Timetable';

  @override
  String get navAbsence => 'Absences';

  @override
  String get navMessages => 'Messages';

  @override
  String get navMore => 'More';

  @override
  String get navClasses => 'Classes';

  @override
  String get navReviews => 'Requests';

  @override
  String get navOverview => 'Overview';

  @override
  String hello(String name) {
    return 'Hello, $name';
  }

  @override
  String get todaySchedule => 'Today\'s timetable';

  @override
  String get noPeriods => 'No classes on this day';

  @override
  String get notifications => 'Notifications';

  @override
  String get noNotifications => 'No notifications';

  @override
  String get loadMore => 'Load more';

  @override
  String get markAllRead => 'Mark all as read';

  @override
  String unreadCount(int count) {
    return '$count unread';
  }

  @override
  String get myChildren => 'My children';

  @override
  String get selectChild => 'Choose a child';

  @override
  String get noChildren =>
      'No children are linked to your account yet. Ask the school to verify the link.';

  @override
  String get homework => 'Homework';

  @override
  String get noHomework => 'No homework';

  @override
  String dueOn(String date) {
    return 'Due $date';
  }

  @override
  String get overdue => 'Overdue';

  @override
  String submissionStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'submitted': 'Submitted',
      'late': 'Submitted late',
      'graded': 'Graded',
      'none': 'Not submitted',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get mySubmission => 'My submission';

  @override
  String get yourAnswer => 'Your answer';

  @override
  String get answerHint => 'Write your answer here';

  @override
  String get addPhoto => 'Add photo';

  @override
  String get addPdf => 'Add PDF';

  @override
  String get submitHomework => 'Submit homework';

  @override
  String get resubmit => 'Submit again';

  @override
  String get uploading => 'Uploading files…';

  @override
  String get submitting => 'Submitting…';

  @override
  String get homeworkSubmitted => 'Homework submitted';

  @override
  String get needAnswerOrFile => 'Write an answer or attach a file';

  @override
  String get maxScoreLabel => 'Max score';

  @override
  String get newHomework => 'New homework';

  @override
  String get classAndSubject => 'Class and subject';

  @override
  String get dueDateTime => 'Due date and time';

  @override
  String get publish => 'Publish';

  @override
  String get homeworkCreated =>
      'Homework published and sent to students and parents';

  @override
  String get submissions => 'Submissions';

  @override
  String submittedCount(int n, int total) {
    return '$n of $total submitted';
  }

  @override
  String get submittedSection => 'Submitted';

  @override
  String get notSubmittedSection => 'Not submitted';

  @override
  String get gradeAction => 'Grade';

  @override
  String get gradeSubmission => 'Grade submission';

  @override
  String scoreInvalid(String max) {
    return 'Enter a number between 0 and $max';
  }

  @override
  String get graded => 'Grade saved';

  @override
  String get noAssignedClasses => 'You are not assigned to any class yet';

  @override
  String get timetable => 'Timetable';

  @override
  String get grades => 'Grades';

  @override
  String get overall => 'Overall';

  @override
  String get noGrades => 'No grades yet';

  @override
  String get certificates => 'Certificates';

  @override
  String get attendance => 'Attendance';

  @override
  String attStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'present': 'Present',
      'absent': 'Absent',
      'late': 'Late',
      'excused': 'Excused',
      'unexcused': 'Unexcused',
      'excused_approved': 'Approved absence',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get noAttendance => 'No attendance records';

  @override
  String get takeAttendance => 'Take attendance';

  @override
  String get selectClass => 'Choose a class';

  @override
  String get wholeDay => 'Whole day';

  @override
  String get allPresent => 'All present';

  @override
  String get saveAttendance => 'Save attendance';

  @override
  String get attendanceSaved => 'Attendance saved';

  @override
  String get lockedApproved => 'Approved absence — cannot be changed';

  @override
  String get pendingRequestBadge => 'Absence request pending';

  @override
  String get attendanceHint =>
      'Everyone starts as present. Tap a student to mark an exception.';

  @override
  String get absenceRequests => 'Absence requests';

  @override
  String get newAbsenceRequest => 'New absence request';

  @override
  String get emergencyAbsence => 'Emergency absence today';

  @override
  String get emergencyTitle => 'Emergency absence (today)';

  @override
  String get emergencyExplanation =>
      'Use this only for an unexpected absence today. It is recorded as an emergency, not as an advance request, and the school decides on it.';

  @override
  String advanceExplanation(int days, String date) {
    return 'Advance requests must be sent at least $days day(s) before the absence. The earliest date you can choose is $date.';
  }

  @override
  String get absenceDate => 'Absence date';

  @override
  String get chooseDate => 'Choose a date';

  @override
  String get reasonLabel => 'Reason';

  @override
  String reasonName(String reason) {
    String _temp0 = intl.Intl.selectLogic(reason, {
      'illness': 'Illness',
      'doctor_visit': 'Doctor visit',
      'family': 'Family matter',
      'travel': 'Travel',
      'official_appointment': 'Official appointment',
      'personal': 'Personal matter',
      'other': 'Other reason',
    });
    return '$_temp0';
  }

  @override
  String get explanationLabel => 'Detailed explanation';

  @override
  String get explanationHint => 'Explain the reason for the absence';

  @override
  String get documentRequiredHint =>
      'A supporting document (e.g. medical report) is required for this reason.';

  @override
  String get documentOptionalHint =>
      'You may attach a photo or a medical report (only the school staff responsible can see it).';

  @override
  String get scopeLabel => 'Absence for';

  @override
  String get fullDay => 'The whole day';

  @override
  String get specificLecture => 'One lecture';

  @override
  String get chooseLecture => 'Choose the lecture';

  @override
  String get noLecturesOnDate => 'No lectures on this date';

  @override
  String lectureLabel(String subject, String time) {
    return '$subject • $time';
  }

  @override
  String get saveDraft => 'Save as draft';

  @override
  String get submitRequest => 'Send request';

  @override
  String get requestSubmitted =>
      'Request sent. You will be notified of the decision.';

  @override
  String get draftSaved => 'Draft saved';

  @override
  String get keptOnDevice =>
      'Could not send. Your request is kept on this device — try again when you are online.';

  @override
  String get restoredDraft => 'We restored the request you had not sent yet.';

  @override
  String get discardDraft => 'Discard';

  @override
  String absStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'draft': 'Draft',
      'submitting': 'Submitting…',
      'pending': 'Pending',
      'approved': 'Approved',
      'rejected': 'Rejected',
      'cancelled': 'Cancelled',
      'needs_admin_review': 'Needs admin review',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get emergencyBadge => 'Emergency';

  @override
  String get decisionNote => 'Decision note';

  @override
  String get history => 'History';

  @override
  String eventAction(String action) {
    String _temp0 = intl.Intl.selectLogic(action, {
      'draft_saved': 'Draft saved',
      'submitted': 'Submitted',
      'approved': 'Approved',
      'rejected': 'Rejected',
      'cancelled': 'Cancelled',
      'reopened': 'Reopened for review',
      'other': '$action',
    });
    return '$_temp0';
  }

  @override
  String get cancelRequest => 'Cancel request';

  @override
  String get cancelRequestConfirm => 'Cancel this absence request?';

  @override
  String get requestCancelled => 'Request cancelled';

  @override
  String get sendDraft => 'Send this draft';

  @override
  String get noRequests => 'No absence requests';

  @override
  String get studentsCannotSubmit =>
      'In your institution absence requests are sent by parents.';

  @override
  String get pendingReviews => 'Requests to review';

  @override
  String get approve => 'Approve';

  @override
  String get reject => 'Reject';

  @override
  String get approveConfirm =>
      'Approve this absence? It will be recorded as an approved absence.';

  @override
  String get rejectReason => 'Reason for rejection';

  @override
  String get noteOptional => 'Note (optional)';

  @override
  String get decisionSaved => 'Decision saved';

  @override
  String submittedBy(String name) {
    return 'Sent by $name';
  }

  @override
  String decidedBy(String name) {
    return 'Decided by $name';
  }

  @override
  String get filterOpen => 'Open';

  @override
  String get filterAll => 'All';

  @override
  String get exams => 'Exams';

  @override
  String get noExams => 'No exams';

  @override
  String examWindow(String start, String end) {
    return '$start → $end';
  }

  @override
  String durationMinutes(int min) {
    return '$min minutes';
  }

  @override
  String attemptsUsed(int used, int max) {
    return 'Attempts: $used / $max';
  }

  @override
  String get startExam => 'Start exam';

  @override
  String get startExamConfirm =>
      'The timer starts as soon as you begin. Start now?';

  @override
  String timeLeft(String time) {
    return 'Time left $time';
  }

  @override
  String autosaved(String time) {
    return 'Saved $time';
  }

  @override
  String get autosaveFailed => 'Not saved — will retry';

  @override
  String get submitExam => 'Submit exam';

  @override
  String get submitExamConfirm =>
      'Submit your answers? You cannot change them afterwards.';

  @override
  String get examSubmitted => 'Exam submitted';

  @override
  String get examTimeUp => 'Time is up. Your answers were submitted.';

  @override
  String get trueLabel => 'True';

  @override
  String get falseLabel => 'False';

  @override
  String get uploadAnswerFile => 'Upload a file';

  @override
  String get examNotOpen => 'This exam is not open right now';

  @override
  String yourScore(String score, String total) {
    return 'Your score: $score / $total';
  }

  @override
  String get awaitingResults =>
      'Submitted — results will be published by the teacher';

  @override
  String questionN(int n, int total) {
    return 'Question $n of $total';
  }

  @override
  String pointsN(String points) {
    return '$points pts';
  }

  @override
  String get announcements => 'Announcements';

  @override
  String get noAnnouncements => 'No announcements';

  @override
  String get newAnnouncement => 'New announcement';

  @override
  String get bodyLabel => 'Text';

  @override
  String get audience => 'Send to';

  @override
  String get wholeInstitution => 'Whole institution';

  @override
  String get announcementPublished => 'Announcement published';

  @override
  String get messages => 'Messages';

  @override
  String get noConversations => 'No conversations';

  @override
  String get newMessage => 'New message';

  @override
  String get typeMessage => 'Write a message…';

  @override
  String get reportMessage => 'Report message';

  @override
  String get reportReason => 'Why are you reporting this message?';

  @override
  String get reported => 'Thank you. The administration will review it.';

  @override
  String get chooseContact => 'Choose a person';

  @override
  String get settings => 'Settings';

  @override
  String get profile => 'Profile';

  @override
  String get language => 'Language';

  @override
  String get notificationSettings => 'Notifications';

  @override
  String get notificationSettingsHint =>
      'Some important notifications (decisions, absences, timetable changes) are always sent.';

  @override
  String notifType(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'assignment_created': 'New homework',
      'assignment_updated': 'Homework changed',
      'assignment_due_soon': 'Homework due soon',
      'assignment_graded': 'Homework graded',
      'submission_received': 'Submission received',
      'timetable_changed': 'Timetable changes',
      'announcement': 'Announcements',
      'absence_recorded': 'Absence recorded',
      'absence_request_submitted': 'New absence requests',
      'absence_request_decided': 'Absence request decisions',
      'absence_request_reopened': 'Absence request reopened',
      'absence_request_cancelled': 'Absence request cancelled',
      'absence_approved_info': 'Approved absences',
      'exam_scheduled': 'Exams scheduled',
      'exam_results': 'Exam results',
      'exam_needs_grading': 'Exams to grade',
      'grade_published': 'New grades',
      'message': 'Messages',
      'admin_message': 'Messages from administration',
      'message_reported': 'Reported messages',
      'registration_pending': 'Registrations to approve',
      'account_approved': 'Account approved',
      'parent_link_verified': 'Child link verified',
      'certificate_issued': 'Certificates',
      'institution_application': 'New institution applications',
      'institution_approved': 'Institution approved',
      'other': '$type',
    });
    return '$_temp0';
  }

  @override
  String get pushUnavailable =>
      'Push notifications are not configured on this build; the app checks for new notifications while it is open.';

  @override
  String get overview => 'Overview';

  @override
  String get statStudents => 'Students';

  @override
  String get statTeachers => 'Teachers';

  @override
  String get statParents => 'Parents';

  @override
  String get statSections => 'Classes';

  @override
  String get statPendingAccounts => 'Accounts to approve';

  @override
  String get statPendingAbsences => 'Absence requests';

  @override
  String get statUpcomingExams => 'Upcoming exams';

  @override
  String get statAssignments7d => 'Homework (7 days)';

  @override
  String get statReports => 'Reported messages';

  @override
  String get attendanceToday => 'Attendance today';

  @override
  String attendanceRate(String rate) {
    return 'Attendance rate $rate%';
  }

  @override
  String get errInvalidCredentials => 'Wrong email/phone or password';

  @override
  String get errLoginLocked =>
      'Too many failed attempts. Try again in 15 minutes.';

  @override
  String get errChooseInstitution => 'Choose your institution to continue';

  @override
  String get errAccountPending =>
      'Your account is waiting for approval by the administration';

  @override
  String get errAccountInactive =>
      'This account is not active. Contact the administration.';

  @override
  String get errInstitutionSuspended =>
      'This institution\'s access is suspended';

  @override
  String get errInvalidCode => 'The code is wrong or expired';

  @override
  String get errOtpRateLimited => 'Too many codes requested. Wait 10 minutes.';

  @override
  String get errRegistrationClosed =>
      'This institution does not accept self registration';

  @override
  String get errDuplicateAccount =>
      'An account with this email or phone already exists';

  @override
  String get errWeakPassword =>
      'Password must be at least 8 characters with letters and numbers';

  @override
  String get errWrongPassword => 'The current password is wrong';

  @override
  String errLeadTimeNotMet(String date) {
    return 'Advance requests must be sent earlier. The earliest possible date is $date.';
  }

  @override
  String get errLeadTimeEmergencyHint =>
      'For an absence today use “Emergency absence today”.';

  @override
  String get errDocumentRequired =>
      'Please attach a supporting document for this reason';

  @override
  String get errDuplicateRequest =>
      'There is already an absence request for this date';

  @override
  String get errAlreadyDecided =>
      'This request was already decided by someone else';

  @override
  String get errNotAssignedToSection => 'You are not assigned to this class';

  @override
  String get errEmergencyNotAllowed =>
      'Your institution does not accept emergency requests';

  @override
  String get errEmergencyTodayOnly => 'Emergency requests are only for today';

  @override
  String get errDateInPast => 'The date is in the past';

  @override
  String get errStudentsCannotSubmit =>
      'Only parents can send absence requests in this institution';

  @override
  String get errNotYourChild =>
      'You are not a verified guardian of this student';

  @override
  String get errRejectionNoteRequired => 'Write the reason for rejecting';

  @override
  String get errCannotCancel => 'This request can no longer be cancelled';

  @override
  String get errPeriodNotOnDate =>
      'This lecture does not take place on the selected date';

  @override
  String get errAdminReviewRequired =>
      'Only the administration can decide this request now';

  @override
  String get errNotReviewer => 'You are not responsible for this request';

  @override
  String get errFileType =>
      'File type not allowed. Use images, PDF, Word or Excel.';

  @override
  String get errFileTooLarge => 'The file is too large (max 15 MB)';

  @override
  String get errFileAccessDenied => 'You are not allowed to open this file';

  @override
  String get errAlreadyGraded => 'This submission was already graded';

  @override
  String get errScoreAboveMax => 'The score is above the maximum';

  @override
  String get errDueInPast => 'The due date must be in the future';

  @override
  String get errExamNotStarted => 'The exam has not started yet';

  @override
  String get errExamEnded => 'The exam has ended';

  @override
  String get errNoAttemptsLeft => 'No attempts left';

  @override
  String get errAttemptClosed => 'This attempt is closed';

  @override
  String get errMessagingNotAllowed => 'You cannot message this person';

  @override
  String get errFutureDate => 'Attendance cannot be recorded for a future date';

  @override
  String get errStudentNotEnrolled => 'The student is not enrolled in a class';

  @override
  String get errValidation => 'Some fields are invalid. Check the form.';

  @override
  String get errForbidden => 'You do not have permission for this action';

  @override
  String get errNotFound => 'Not found — it may have been removed';

  @override
  String get errSessionExpired => 'Your session expired. Please sign in again.';

  @override
  String get errTooManyRequests =>
      'Too many requests. Wait a moment and try again.';

  @override
  String get errServer =>
      'Something went wrong on the server. Please try again later.';

  @override
  String get errNetwork => 'No connection. Check your internet and try again.';

  @override
  String get errTimeout => 'The server took too long to answer. Try again.';

  @override
  String get errStale => 'This item changed meanwhile. It has been reloaded.';

  @override
  String get errGeneric => 'Something went wrong';

  @override
  String get continueWithGoogle => 'Continue with Google';

  @override
  String get googleFirstTimeHint =>
      'New here? Continue with Google and tell us who you are.';

  @override
  String get otherSignInOptions => 'or sign in with email or phone';

  @override
  String get whoAreYouTitle => 'Who are you?';

  @override
  String whoAreYouHint(String name) {
    return 'Welcome, $name! Choose what describes you to finish your account.';
  }

  @override
  String googleAccountLine(String email) {
    return 'Google account: $email';
  }

  @override
  String roleCardTitle(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'I am a parent',
      'student': 'I am a student',
      'teacher': 'I am a teacher / lecturer',
      'staff': 'I am administrative staff',
      'principal': 'I run a school or university',
      'other': '$role',
    });
    return '$_temp0';
  }

  @override
  String roleCardHint(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'Follow your children\'s attendance, grades and homework',
      'student': 'Your timetable, homework, exams and grades',
      'teacher': 'Your classes, lectures, attendance and homework',
      'staff': 'Help run your school or university',
      'principal': 'Register your institution on the platform',
      'other': '',
    });
    return '$_temp0';
  }

  @override
  String signupFormTitle(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'Parent sign-up',
      'student': 'Student sign-up',
      'teacher': 'Teacher sign-up',
      'doctor': 'Lecturer sign-up',
      'staff': 'Staff sign-up',
      'principal': 'Register your school or university',
      'other': 'Create account',
    });
    return '$_temp0';
  }

  @override
  String get yourInstitution => 'Your school or university';

  @override
  String get institutionSearchLabel => 'Search by name or city';

  @override
  String get institutionSearchHint => 'Type at least 2 letters';

  @override
  String get institutionSearchEmpty =>
      'No results. Check the name, or ask your institution whether it accepts sign-ups in the app.';

  @override
  String institutionType(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'university': 'University',
      'other': 'School',
    });
    return '$_temp0';
  }

  @override
  String get changeInstitution => 'Change';

  @override
  String get chooseInstitutionRequired =>
      'Choose your school or university from the search results';

  @override
  String get doctorAtUniversity =>
      'At a university your account is shown as \"Lecturer\".';

  @override
  String get yourDetails => 'Your details';

  @override
  String get fullNameInvalid => 'Enter your full name (at least 3 letters)';

  @override
  String get studentNoHint => 'If you know it, it speeds up verification';

  @override
  String get childrenTitle => 'Your children';

  @override
  String get childrenExplain =>
      'Add each child\'s student number and date of birth. Your children appear in the app after the school verifies them.';

  @override
  String get addChild => 'Add a child';

  @override
  String childNumber(int n) {
    return 'Child $n';
  }

  @override
  String get removeChild => 'Remove';

  @override
  String get dateOfBirth => 'Date of birth';

  @override
  String get pickDate => 'Pick a date';

  @override
  String get relationLabel => 'Relation';

  @override
  String relationName(String relation) {
    String _temp0 = intl.Intl.selectLogic(relation, {
      'father': 'Father',
      'mother': 'Mother',
      'other': 'Guardian',
    });
    return '$_temp0';
  }

  @override
  String get noChildrenError => 'Add at least one child';

  @override
  String get tooManyChildren => 'You can add up to 10 children';

  @override
  String get childDobRequired => 'Choose the date of birth';

  @override
  String get childDobFuture => 'The date of birth must be in the past';

  @override
  String get childDuplicate => 'This student number is repeated';

  @override
  String get newInstitutionInfo =>
      'The platform team reviews your application and activates your institution. You then sign in as its head and add teachers and students.';

  @override
  String get newInstitutionName => 'School or university name';

  @override
  String get newInstitutionNameInvalid =>
      'Enter the institution name (at least 3 letters)';

  @override
  String get institutionTypeLabel => 'Type';

  @override
  String get country => 'Country';

  @override
  String get city => 'City';

  @override
  String get institutionPhone => 'Institution phone';

  @override
  String get address => 'Address';

  @override
  String get signupSubmit => 'Send request';

  @override
  String get pendingTitle => 'Your request is under review';

  @override
  String pendingByInstitution(String name) {
    return 'The administration of $name will review your request. You can sign in with Google as soon as it is approved.';
  }

  @override
  String get pendingGeneric =>
      'Your school or university administration (or the platform team, for a new institution) will review your request. You can sign in as soon as it is approved.';

  @override
  String pendingByPlatform(String name) {
    return 'The Future Students platform team will review the application for $name. Once approved you sign in as its head and start adding your team.';
  }

  @override
  String pendingAs(String role) {
    return 'Signing up as: $role';
  }

  @override
  String childFound(String no) {
    return 'No. $no: found — appears after the school verifies it';
  }

  @override
  String childNotFound(String no) {
    return 'No. $no: not found — check the number and date of birth, or contact the school';
  }

  @override
  String get checkAgain => 'Check again';

  @override
  String get stillPending => 'Your request is still under review';

  @override
  String get errSignupExpired =>
      'The sign-up timed out. Continue with Google again.';

  @override
  String get errInstitutionNotFound =>
      'This institution was not found or is not active';

  @override
  String get errNewInstitutionRequired =>
      'Enter your school or university details';

  @override
  String get errSignupRequired =>
      'No account yet. Choose who you are to create one.';

  @override
  String get studentNoTakenNote =>
      'The student number you entered already belongs to someone else, so it was not saved. Your school will assign your number.';

  @override
  String substituteName(String name) {
    return 'Substitute: $name';
  }

  @override
  String get substituteAssigned => 'Substitute teacher';

  @override
  String get freePeriod => 'Free period';

  @override
  String get teacherAbsentNoCover => 'Teacher absent — no substitute yet';

  @override
  String get coveredBySubstitute => 'Covered by a substitute';

  @override
  String get yourAbsenceNoCover =>
      'Your absence is recorded — awaiting a substitute';

  @override
  String get coverLesson => 'Cover lesson';

  @override
  String coveringFor(String name) {
    return 'Covering for $name';
  }

  @override
  String get myCovers => 'My cover lessons';

  @override
  String get noCovers => 'No upcoming cover lessons';

  @override
  String upcomingCovers(int count) {
    return 'You have $count upcoming cover lessons';
  }

  @override
  String get thisWeek => 'This week';

  @override
  String get previousWeek => 'Previous week';

  @override
  String get nextWeek => 'Next week';

  @override
  String get substitutions => 'Substitutions';

  @override
  String get substitutionsToday => 'Today\'s substitutions';

  @override
  String get noSubstitutions => 'No substitutions on this day';

  @override
  String openCoversCount(int count) {
    return '$count lessons without a substitute';
  }

  @override
  String get absentTeacher => 'Absent teacher';

  @override
  String substitutionStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'assigned': 'Covered',
      'free_period': 'Free period',
      'open': 'No substitute',
      'cancelled': 'Cancelled',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get teacherAbsenceNew => 'Register a teacher absence';

  @override
  String get selectTeacher => 'Choose the teacher';

  @override
  String get fromDate => 'From';

  @override
  String get toDate => 'To';

  @override
  String get chosenPeriods => 'Chosen periods';

  @override
  String get autoAssignHint =>
      'A free substitute is searched automatically for every lesson and the students are told.';

  @override
  String get registerAbsence => 'Register absence';

  @override
  String get registerAnother => 'Register another';

  @override
  String absenceResult(int lessons, int assigned, int open) {
    return '$lessons lessons, a substitute found for $assigned, $open still without one';
  }

  @override
  String get absenceNoLessons =>
      'This teacher has no lessons in the chosen dates';

  @override
  String get openCoversHint =>
      'Assign the remaining lessons or turn them into free periods in the web dashboard.';

  @override
  String get errChooseTeacher => 'Choose the teacher';

  @override
  String get errEndBeforeStart =>
      'The end date cannot be before the start date';

  @override
  String get errRangeTooLong => 'At most 120 days at once';

  @override
  String get errChoosePeriods => 'Choose at least one period';

  @override
  String get errTextTooLong => 'The text is too long';

  @override
  String get errAbsenceOverlaps =>
      'This teacher already has an absence in these dates';

  @override
  String get errTeacherNotAvailable => 'This teacher is not free at that time';

  @override
  String get gpa => 'GPA';

  @override
  String totalCredits(String credits) {
    return 'Total credits: $credits';
  }

  @override
  String creditsValue(String credits) {
    return 'Credits: $credits';
  }

  @override
  String gradePointsValue(String points) {
    return 'Grade points: $points';
  }

  @override
  String get fees => 'Fees';

  @override
  String get invoices => 'Invoices';

  @override
  String get noInvoices => 'No invoices';

  @override
  String get feesBalance => 'Balance due';

  @override
  String get feesBilled => 'Billed';

  @override
  String get feesPaid => 'Paid';

  @override
  String get feesDiscount => 'Discount';

  @override
  String get feesOverdue => 'Overdue';

  @override
  String get feesTotal => 'Amount';

  @override
  String get feesRemaining => 'Remaining';

  @override
  String nextDue(String date) {
    return 'Next due: $date';
  }

  @override
  String invoiceStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'unpaid': 'Unpaid',
      'partially_paid': 'Partially paid',
      'paid': 'Paid',
      'overdue': 'Overdue',
      'cancelled': 'Cancelled',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get paymentHistory => 'Payment history';

  @override
  String receiptNo(String no) {
    return 'Receipt $no';
  }

  @override
  String paymentMethod(String method) {
    String _temp0 = intl.Intl.selectLogic(method, {
      'cash': 'Cash',
      'bank': 'Bank transfer',
      'card': 'Card',
      'online': 'Online',
      'other': '$method',
    });
    return '$_temp0';
  }

  @override
  String get bus => 'Bus';

  @override
  String get noBus => 'Not registered for school transport';

  @override
  String get busStop => 'Stop';

  @override
  String get pickupTime => 'Pick-up';

  @override
  String get dropoffTime => 'Drop-off';

  @override
  String get driver => 'Driver';

  @override
  String get busEscort => 'Escort';

  @override
  String get callDriver => 'Call the driver';

  @override
  String get todayTrips => 'Today\'s trips';

  @override
  String get noTripsToday => 'No trip has started today yet';

  @override
  String get routeStops => 'Route stops';

  @override
  String tripDirection(String direction) {
    String _temp0 = intl.Intl.selectLogic(direction, {
      'to_school': 'To school',
      'from_school': 'From school',
      'other': '$direction',
    });
    return '$_temp0';
  }

  @override
  String tripStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'in_progress': 'On the way',
      'completed': 'Trip completed',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String riderStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'boarded': 'Boarded',
      'dropped_off': 'Dropped off',
      'absent': 'Absent',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String busDelay(int minutes, String message) {
    return 'Delay $minutes min $message';
  }

  @override
  String get library => 'Library';

  @override
  String get catalog => 'Catalog';

  @override
  String get myLibrary => 'My books';

  @override
  String get searchBooks => 'Search by title, author or ISBN';

  @override
  String get ebooksOnly => 'E-books only';

  @override
  String get noBooks => 'No books found';

  @override
  String copiesAvailable(int count) {
    return '$count available';
  }

  @override
  String get allCopiesOut => 'All copies on loan';

  @override
  String get ebook => 'E-book';

  @override
  String get borrowedByMe => 'Borrowed by you';

  @override
  String get reservedByMe => 'Reserved';

  @override
  String get readyForPickup => 'Ready for pick-up';

  @override
  String get readOnline => 'Read';

  @override
  String get reserveBook => 'Reserve';

  @override
  String get reservationReady => 'The book is held for you at the library';

  @override
  String reservationWaiting(int position) {
    return 'Reserved — you are number $position in the queue';
  }

  @override
  String get noLoans => 'No loans or reservations';

  @override
  String loansLimit(int active, int max) {
    return 'On loan: $active of $max';
  }

  @override
  String get myLoans => 'My loans';

  @override
  String get myReservations => 'My reservations';

  @override
  String queuePosition(int position) {
    return 'Queue position: $position';
  }

  @override
  String get cancelReservationQ => 'Cancel the reservation?';

  @override
  String loanOverdue(int days) {
    return 'Overdue $days d';
  }

  @override
  String get loanDueSoon => 'Due soon';

  @override
  String get loanReturned => 'Returned';

  @override
  String get loanActive => 'On loan';

  @override
  String get renew => 'Renew';

  @override
  String renewQ(String title) {
    return 'Renew \"$title\"?';
  }

  @override
  String get loanRenewed => 'Loan renewed';

  @override
  String get requestLeave => 'Request leave';

  @override
  String get myLeaves => 'My leave';

  @override
  String get leaveRequests => 'Leave requests';

  @override
  String get noLeaves => 'No leave requests';

  @override
  String get noPendingLeaves => 'No pending requests';

  @override
  String annualLeaveBalance(int year) {
    return 'Annual leave balance $year';
  }

  @override
  String get leaveAllowance => 'Allowance';

  @override
  String get leaveUsed => 'Used';

  @override
  String get leavePending => 'Pending';

  @override
  String leaveAvailable(int days) {
    return 'Available: $days days';
  }

  @override
  String daysCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count days',
      one: '1 day',
    );
    return '$_temp0';
  }

  @override
  String leaveKind(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'annual': 'Annual',
      'sick': 'Sick',
      'emergency': 'Emergency',
      'unpaid': 'Unpaid',
      'other': '$kind',
    });
    return '$_temp0';
  }

  @override
  String leaveStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'Pending',
      'approved': 'Approved',
      'rejected': 'Rejected',
      'cancelled': 'Cancelled',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get cancelLeaveQ => 'Cancel this leave request?';

  @override
  String get leaveSent => 'Leave request sent';

  @override
  String approveLeaveQ(String name) {
    return 'Approve $name\'s leave?';
  }

  @override
  String get rejectionNote => 'Reason for rejection';

  @override
  String get leaveApproved => 'Approved';

  @override
  String get leaveRejected => 'Rejected';

  @override
  String get errLeaveInPast => 'Planned leave cannot start in the past';

  @override
  String get errLeaveSpansYears =>
      'Split leave crossing the new year into two requests';

  @override
  String get errInsufficientLeave => 'Not enough annual leave left';

  @override
  String get errOverlappingLeave => 'You already have leave on these dates';

  @override
  String get errCannotDecideOwn => 'You cannot decide your own request';

  @override
  String get roomBooking => 'Book a room / lab';

  @override
  String get roomAvailability => 'Availability';

  @override
  String get myBookings => 'My bookings';

  @override
  String get allRooms => 'All';

  @override
  String roomKind(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'classroom': 'Classroom',
      'hall': 'Hall',
      'lab': 'Lab',
      'other': 'Other',
    });
    return '$_temp0';
  }

  @override
  String get noRooms => 'No rooms';

  @override
  String capacityValue(int count) {
    return 'Capacity $count';
  }

  @override
  String get freeAllDay => 'Free all day';

  @override
  String busySlots(int count) {
    return '$count busy slots';
  }

  @override
  String get lessonLabel => 'Lesson';

  @override
  String get bookThisRoom => 'Book';

  @override
  String get bookRoom => 'Confirm booking';

  @override
  String get startTime => 'Start';

  @override
  String get endTime => 'End';

  @override
  String get bookingPurpose => 'Purpose';

  @override
  String get bookingConfirmed => 'Booked';

  @override
  String get bookingPending => 'Booking sent; waiting for approval';

  @override
  String bookingStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'Pending',
      'approved': 'Confirmed',
      'rejected': 'Rejected',
      'cancelled': 'Cancelled',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get noBookings => 'No upcoming bookings';

  @override
  String get cancelBookingQ => 'Cancel this booking?';

  @override
  String get longPressToCancel => 'Long-press a booking to cancel it';

  @override
  String get errEndTimeBeforeStart => 'The end time must be after the start';

  @override
  String get errBookingConflict => 'The room is already booked at this time';

  @override
  String get errRoomInUseByTimetable =>
      'A timetable lesson uses the room at this time';

  @override
  String get errMaxLoans => 'You reached the maximum number of loans';

  @override
  String get errHasOverdueLoans => 'Return your overdue books first';

  @override
  String get errAlreadyBorrowed => 'You already have this book';

  @override
  String get errAlreadyReserved => 'You already reserved this book';

  @override
  String get errNoCopies => 'No copies available';

  @override
  String get errBookReserved => 'Other readers are waiting for this book';

  @override
  String get errMaxRenewals => 'A loan can be renewed twice';

  @override
  String get errLoanOverdue =>
      'Overdue books can only be renewed at the library';

  @override
  String get errDigitalOnly => 'This book is available online only';

  @override
  String get errNoDigitalCopy => 'This book has no digital copy';

  @override
  String get signupWithPhone => 'Sign up with your mobile number';

  @override
  String get signupWithPhoneHint =>
      'No Google needed: your mobile number and a password';

  @override
  String get whoAreYouPhoneHint =>
      'Choose what describes you, then fill in your details and mobile number.';

  @override
  String get useGoogleInstead => 'Or continue with Google';

  @override
  String get accountSection => 'Your account';

  @override
  String get accountSectionHint =>
      'Once your request is approved you sign in with this number and password.';

  @override
  String get mobileNumber => 'Mobile number';

  @override
  String get phoneHelper =>
      'e.g. +963912345678 or 0912345678 (Syria +963 is added automatically)';

  @override
  String get phoneRequired => 'Enter your mobile number';

  @override
  String get resendCode => 'Send the code again';

  @override
  String get codeNotSent => 'Send the code to your mobile first';

  @override
  String get codeInvalidFormat => 'Enter the 6-digit code';

  @override
  String get emailInvalid => 'The email address is not valid';

  @override
  String get proofSection => 'Prove who you are';

  @override
  String get proofSectionHint =>
      'These details help the administration check your request quickly. After sending it you can upload photos of your documents.';

  @override
  String get licenseNo => 'School / university licence number';

  @override
  String get employeeNo => 'Employee number';

  @override
  String get jobTitle => 'Job title';

  @override
  String get nationalId => 'National ID number';

  @override
  String get proofNote => 'Note for the administration';

  @override
  String get proofTooLong => 'This text is too long';

  @override
  String get proofUploadTitle => 'Documents that prove who you are';

  @override
  String get proofUploadIntro =>
      'Upload photos or PDFs of your documents. It is optional, but it makes the approval much faster.';

  @override
  String proofDeadline(String time) {
    return 'You can upload until $time';
  }

  @override
  String proofKindName(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'id_card': 'ID card',
      'certificate': 'Degree / certificate',
      'license': 'School or university licence',
      'appointment_letter': 'Appointment letter or contract',
      'student_card': 'Student card',
      'family_book': 'Family booklet',
      'other': 'Other document',
    });
    return '$_temp0';
  }

  @override
  String get proofAdd => 'Add';

  @override
  String proofUploadedTitle(int count) {
    return 'Uploaded documents ($count)';
  }

  @override
  String get proofUploadedOk => 'Document uploaded';

  @override
  String get proofDone => 'Continue';

  @override
  String get proofLater => 'Later';

  @override
  String get proofClosed =>
      'Documents can no longer be uploaded for this request. The administration may contact you for them.';

  @override
  String get proofLimitReached => 'You reached the limit (10 documents).';

  @override
  String get uploadProofButton => 'Upload proof documents';

  @override
  String pendingLoginWithPhone(String phone) {
    return 'Once approved, sign in with $phone and the password you chose.';
  }

  @override
  String pendingInstitutionReviews(String name) {
    return 'The administration of $name will review your request.';
  }

  @override
  String get errProofExpired =>
      'The time to upload documents is over (2 hours after signing up).';

  @override
  String get errProofFileType => 'Photos or PDF files only';

  @override
  String get errTooManyFiles =>
      'Too many files: 5 at a time and 10 per request.';

  @override
  String get errRequestNotPending =>
      'Your request was already decided; documents can no longer be added.';

  @override
  String get ownNavHome => 'My dashboard';

  @override
  String get ownNavApplications => 'Applications';

  @override
  String get ownNavTeachers => 'Teachers';

  @override
  String get ownNavInstitutions => 'Institutions';

  @override
  String ownStat(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'pending_applications': 'New institution applications',
      'schools': 'Schools',
      'universities': 'Universities',
      'teachers': 'Teachers',
      'students': 'Students',
      'parents': 'Parents',
      'active_today': 'Active today',
      'active_7d': 'Active in 7 days',
      'pending_users': 'Accounts awaiting approval',
      'suspended_institutions': 'Suspended institutions',
      'revenue_this_month': 'Revenue this month',
      'revenue_total': 'Total revenue',
      'active_subscriptions': 'Active subscriptions',
      'subscriptions_ending_30d': 'Subscriptions ending in 30 days',
      'open_errors': 'Open errors',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String ownPendingBanner(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count new institution applications are waiting for you',
      one: '1 new institution application is waiting for you',
    );
    return '$_temp0';
  }

  @override
  String get ownReviewNow => 'Review now';

  @override
  String get ownGrowth => 'New users, last 12 months';

  @override
  String get ownTopInstitutions => 'Most active institutions';

  @override
  String get ownRecentActivity => 'Recent activity';

  @override
  String ownInstitutionCounts(int students, int teachers, int active) {
    return '$students students • $teachers teachers • $active active this week';
  }

  @override
  String get ownNoApplications => 'No new applications';

  @override
  String get ownApplicant => 'Applicant';

  @override
  String get ownInstitutionData => 'Institution details';

  @override
  String get ownTypedProof => 'Written proof';

  @override
  String get ownNoTypedProof => 'The applicant wrote no proof';

  @override
  String get ownDocuments => 'Uploaded documents';

  @override
  String get ownNoDocuments =>
      'The applicant uploaded no documents. Verify them another way before approving.';

  @override
  String get ownLinksValid =>
      'Document links are valid for 5 minutes — tap “Refresh” if they expired.';

  @override
  String get ownRefresh => 'Refresh';

  @override
  String get ownApprove => 'Approve';

  @override
  String get ownReject => 'Reject';

  @override
  String get ownApproveTitle => 'Approve the application';

  @override
  String get ownApproveInfo =>
      'The institution and its principal\'s account will be activated, and they get a notification with the institution code.';

  @override
  String get ownCode => 'Institution code';

  @override
  String get ownCodeHint => 'Lowercase letters, digits and dashes (2–40)';

  @override
  String get ownCodeInvalid => 'Invalid code';

  @override
  String get ownCodeTaken => 'This code is used by another institution';

  @override
  String get ownApproveNote => 'Note (optional)';

  @override
  String ownApproved(String name, String code) {
    return '$name approved — code: $code';
  }

  @override
  String get ownRejectTitle => 'Reject the application';

  @override
  String get ownRejectReason => 'Reason';

  @override
  String get ownRejectTooShort => 'Write a reason of at least 3 characters';

  @override
  String ownRejected(String name) {
    return '$name was rejected';
  }

  @override
  String get ownAlreadyDecided => 'This application was already decided';

  @override
  String get ownNotFound => 'Application not found';

  @override
  String get ownAppliedAt => 'Applied on';

  @override
  String ownMethod(String method) {
    String _temp0 = intl.Intl.selectLogic(method, {
      'google': 'Google account',
      'phone': 'Phone number',
      'other': '$method',
    });
    return '$_temp0';
  }

  @override
  String get ownSignupMethod => 'Sign-up method';

  @override
  String get ownPhoneVerified => 'verified';

  @override
  String get ownPhoneUnverified => 'not verified';

  @override
  String get ownName => 'Name';

  @override
  String get ownPhone => 'Phone';

  @override
  String get ownEmail => 'Email';

  @override
  String get ownType => 'Type';

  @override
  String get ownPlace => 'City';

  @override
  String get ownAddress => 'Address';

  @override
  String ownInstStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'Awaiting approval',
      'rejected': 'Rejected',
      'active': 'Active',
      'suspended': 'Suspended',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String ownSubscription(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'trial': 'Trial',
      'active': 'Subscribed',
      'past_due': 'Payment overdue',
      'suspended': 'Subscription suspended',
      'expired': 'Subscription expired',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get ownDecisionNote => 'Decision note';

  @override
  String ownUserStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'active': 'Active',
      'pending': 'Awaiting approval',
      'suspended': 'Suspended',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get ownAll => 'All';

  @override
  String get ownSchoolsFilter => 'Schools';

  @override
  String get ownUniversitiesFilter => 'Universities';

  @override
  String get ownSearchTeachers =>
      'Search by name, email, phone, subject or institution';

  @override
  String get ownSearchInstitutions => 'Search by name or code';

  @override
  String ownShowing(int shown, int total) {
    return '$shown of $total';
  }

  @override
  String get ownNoTeachers => 'No teachers';

  @override
  String get ownNoInstitutions => 'No institutions';

  @override
  String ownTeacherSummary(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'total': 'Teachers',
      'professors': 'Professors',
      'active': 'Active',
      'pending': 'Awaiting approval',
      'active_7d': 'Active in 7 days',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String ownWork(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'weekly_periods': 'Weekly periods',
      'sections_count': 'Sections',
      'homework_30d': 'Homework, 30 days',
      'absences_90d': 'Absences, 90 days',
      'covers_90d': 'Covers, 90 days',
      'homework_total': 'Homework',
      'exams_total': 'Exams',
      'grades_entered': 'Grades entered',
      'attendance_records': 'Attendance records',
      'ungraded_submissions': 'Submissions to grade',
      'absence_requests_decided': 'Absence requests decided',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String get ownLastActive => 'Last active';

  @override
  String get ownLastLogin => 'Last sign-in';

  @override
  String get ownRegistered => 'Registered';

  @override
  String get ownNever => 'Never';

  @override
  String get ownSpecialization => 'Specialization';

  @override
  String get ownMaxWeek => 'Max periods per week';

  @override
  String get ownWorkDays => 'Work days';

  @override
  String get ownAllDays => 'Every day';

  @override
  String get ownProfile => 'Profile';

  @override
  String get ownTeaching => 'Subjects and sections';

  @override
  String ownTeachingLine(String ppw, String hw, String exams) {
    return '$ppw periods/week • homework $hw • exams $exams';
  }

  @override
  String get ownTimetable => 'Weekly timetable';

  @override
  String ownPeriodN(String n) {
    return 'Period $n';
  }

  @override
  String get ownBlocked => 'Unavailable';

  @override
  String get ownAbsences => 'Absences';

  @override
  String ownCovered(int covered, int lessons) {
    return '$covered of $lessons covered';
  }

  @override
  String get ownCovers => 'Covers';

  @override
  String ownInsteadOf(String name) {
    return 'Instead of $name';
  }

  @override
  String get ownLeaves => 'Leaves';

  @override
  String get ownActivity => 'Recent activity';

  @override
  String get ownNothing => 'None';

  @override
  String get ownInstitutionTeachers => 'Teachers of this institution';

  @override
  String get ownOpenApplication => 'Review the application';

  @override
  String get ownWebHint =>
      'Subscriptions, plans, the audit log and the rest are in the web dashboard.';
}
