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
}
