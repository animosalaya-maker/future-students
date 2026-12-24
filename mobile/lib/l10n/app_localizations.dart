import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';
import 'app_localizations_tr.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
    Locale('tr'),
  ];

  /// No description provided for @appTitle.
  ///
  /// In en, this message translates to:
  /// **'Future Students'**
  String get appTitle;

  /// No description provided for @loginWithGoogle.
  ///
  /// In en, this message translates to:
  /// **'Sign in with Google'**
  String get loginWithGoogle;

  /// No description provided for @orDivider.
  ///
  /// In en, this message translates to:
  /// **'or'**
  String get orDivider;

  /// No description provided for @errGoogleUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Google sign-in is not available on this device'**
  String get errGoogleUnavailable;

  /// No description provided for @errNoAccount.
  ///
  /// In en, this message translates to:
  /// **'No account is linked to this Google user. Ask your institution to create one.'**
  String get errNoAccount;

  /// No description provided for @ok.
  ///
  /// In en, this message translates to:
  /// **'OK'**
  String get ok;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @submit.
  ///
  /// In en, this message translates to:
  /// **'Submit'**
  String get submit;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get retry;

  /// No description provided for @close.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// No description provided for @send.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get send;

  /// No description provided for @remove.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get remove;

  /// No description provided for @confirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get confirm;

  /// No description provided for @yes.
  ///
  /// In en, this message translates to:
  /// **'Yes'**
  String get yes;

  /// No description provided for @no.
  ///
  /// In en, this message translates to:
  /// **'No'**
  String get no;

  /// No description provided for @optional.
  ///
  /// In en, this message translates to:
  /// **'optional'**
  String get optional;

  /// No description provided for @fieldRequired.
  ///
  /// In en, this message translates to:
  /// **'This field is required'**
  String get fieldRequired;

  /// No description provided for @loading.
  ///
  /// In en, this message translates to:
  /// **'Loading…'**
  String get loading;

  /// No description provided for @emptyList.
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet'**
  String get emptyList;

  /// No description provided for @offlineCached.
  ///
  /// In en, this message translates to:
  /// **'You are offline — showing the last saved data'**
  String get offlineCached;

  /// No description provided for @lastUpdated.
  ///
  /// In en, this message translates to:
  /// **'Last updated {time}'**
  String lastUpdated(String time);

  /// No description provided for @openFile.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get openFile;

  /// No description provided for @attachments.
  ///
  /// In en, this message translates to:
  /// **'Attachments'**
  String get attachments;

  /// No description provided for @addAttachment.
  ///
  /// In en, this message translates to:
  /// **'Add attachment'**
  String get addAttachment;

  /// No description provided for @takePhoto.
  ///
  /// In en, this message translates to:
  /// **'Camera'**
  String get takePhoto;

  /// No description provided for @fromGallery.
  ///
  /// In en, this message translates to:
  /// **'Gallery'**
  String get fromGallery;

  /// No description provided for @pdfFile.
  ///
  /// In en, this message translates to:
  /// **'PDF file'**
  String get pdfFile;

  /// No description provided for @date.
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get date;

  /// No description provided for @today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get today;

  /// No description provided for @details.
  ///
  /// In en, this message translates to:
  /// **'Details'**
  String get details;

  /// No description provided for @status.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get status;

  /// No description provided for @note.
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get note;

  /// No description provided for @score.
  ///
  /// In en, this message translates to:
  /// **'Score'**
  String get score;

  /// No description provided for @feedback.
  ///
  /// In en, this message translates to:
  /// **'Feedback'**
  String get feedback;

  /// No description provided for @title.
  ///
  /// In en, this message translates to:
  /// **'Title'**
  String get title;

  /// No description provided for @description.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get description;

  /// No description provided for @instructions.
  ///
  /// In en, this message translates to:
  /// **'Instructions'**
  String get instructions;

  /// No description provided for @teacherLabel.
  ///
  /// In en, this message translates to:
  /// **'Teacher'**
  String get teacherLabel;

  /// No description provided for @roomLabel.
  ///
  /// In en, this message translates to:
  /// **'Room'**
  String get roomLabel;

  /// No description provided for @subjectLabel.
  ///
  /// In en, this message translates to:
  /// **'Subject'**
  String get subjectLabel;

  /// No description provided for @classLabel.
  ///
  /// In en, this message translates to:
  /// **'Class'**
  String get classLabel;

  /// No description provided for @studentLabel.
  ///
  /// In en, this message translates to:
  /// **'Student'**
  String get studentLabel;

  /// No description provided for @institutionLabel.
  ///
  /// In en, this message translates to:
  /// **'Institution'**
  String get institutionLabel;

  /// No description provided for @periodNo.
  ///
  /// In en, this message translates to:
  /// **'Period {no}'**
  String periodNo(int no);

  /// No description provided for @outOf.
  ///
  /// In en, this message translates to:
  /// **'{score} / {max}'**
  String outOf(String score, String max);

  /// No description provided for @percentValue.
  ///
  /// In en, this message translates to:
  /// **'{value}%'**
  String percentValue(String value);

  /// No description provided for @webDashboardHint.
  ///
  /// In en, this message translates to:
  /// **'For full management use the web dashboard on a computer.'**
  String get webDashboardHint;

  /// No description provided for @loginTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get loginTitle;

  /// No description provided for @identifierLabel.
  ///
  /// In en, this message translates to:
  /// **'Email or phone'**
  String get identifierLabel;

  /// No description provided for @identifierHint.
  ///
  /// In en, this message translates to:
  /// **'name@example.com or +963912345678'**
  String get identifierHint;

  /// No description provided for @passwordLabel.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get passwordLabel;

  /// No description provided for @loginButton.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get loginButton;

  /// No description provided for @loginWithSms.
  ///
  /// In en, this message translates to:
  /// **'Sign in with an SMS code'**
  String get loginWithSms;

  /// No description provided for @loginWithPassword.
  ///
  /// In en, this message translates to:
  /// **'Sign in with password'**
  String get loginWithPassword;

  /// No description provided for @phoneLabel.
  ///
  /// In en, this message translates to:
  /// **'Phone number'**
  String get phoneLabel;

  /// No description provided for @phoneHint.
  ///
  /// In en, this message translates to:
  /// **'+963912345678'**
  String get phoneHint;

  /// No description provided for @phoneInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter the number in international format, e.g. +963912345678'**
  String get phoneInvalid;

  /// No description provided for @sendCode.
  ///
  /// In en, this message translates to:
  /// **'Send code'**
  String get sendCode;

  /// No description provided for @codeLabel.
  ///
  /// In en, this message translates to:
  /// **'6-digit code'**
  String get codeLabel;

  /// No description provided for @verifyCode.
  ///
  /// In en, this message translates to:
  /// **'Verify and sign in'**
  String get verifyCode;

  /// No description provided for @codeSent.
  ///
  /// In en, this message translates to:
  /// **'We sent a code to {phone}'**
  String codeSent(String phone);

  /// No description provided for @devCode.
  ///
  /// In en, this message translates to:
  /// **'Development code: {code}'**
  String devCode(String code);

  /// No description provided for @changeNumber.
  ///
  /// In en, this message translates to:
  /// **'Change number'**
  String get changeNumber;

  /// No description provided for @chooseInstitution.
  ///
  /// In en, this message translates to:
  /// **'Choose your school or university'**
  String get chooseInstitution;

  /// No description provided for @chooseInstitutionHint.
  ///
  /// In en, this message translates to:
  /// **'Your account exists in more than one institution.'**
  String get chooseInstitutionHint;

  /// No description provided for @noAccount.
  ///
  /// In en, this message translates to:
  /// **'No account yet?'**
  String get noAccount;

  /// No description provided for @registerLink.
  ///
  /// In en, this message translates to:
  /// **'Create an account'**
  String get registerLink;

  /// No description provided for @registerTitle.
  ///
  /// In en, this message translates to:
  /// **'Create an account'**
  String get registerTitle;

  /// No description provided for @registerInfo.
  ///
  /// In en, this message translates to:
  /// **'Your school or university gives you its code. After you register, the administration has to approve your account before you can sign in.'**
  String get registerInfo;

  /// No description provided for @institutionCode.
  ///
  /// In en, this message translates to:
  /// **'Institution code'**
  String get institutionCode;

  /// No description provided for @roleLabel.
  ///
  /// In en, this message translates to:
  /// **'I am a'**
  String get roleLabel;

  /// No description provided for @fullName.
  ///
  /// In en, this message translates to:
  /// **'Full name'**
  String get fullName;

  /// No description provided for @email.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @phone.
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get phone;

  /// No description provided for @studentNo.
  ///
  /// In en, this message translates to:
  /// **'Student number'**
  String get studentNo;

  /// No description provided for @confirmPassword.
  ///
  /// In en, this message translates to:
  /// **'Confirm password'**
  String get confirmPassword;

  /// No description provided for @passwordsDontMatch.
  ///
  /// In en, this message translates to:
  /// **'Passwords do not match'**
  String get passwordsDontMatch;

  /// No description provided for @passwordRules.
  ///
  /// In en, this message translates to:
  /// **'At least 8 characters with letters and numbers'**
  String get passwordRules;

  /// No description provided for @emailOrPhoneRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter an email or a phone number'**
  String get emailOrPhoneRequired;

  /// No description provided for @registerSubmit.
  ///
  /// In en, this message translates to:
  /// **'Register'**
  String get registerSubmit;

  /// No description provided for @registrationPendingTitle.
  ///
  /// In en, this message translates to:
  /// **'Registration received'**
  String get registrationPendingTitle;

  /// No description provided for @registrationPendingBody.
  ///
  /// In en, this message translates to:
  /// **'Your account is waiting for approval by the administration. You will be able to sign in once it is approved.'**
  String get registrationPendingBody;

  /// No description provided for @backToLogin.
  ///
  /// In en, this message translates to:
  /// **'Back to sign in'**
  String get backToLogin;

  /// No description provided for @changePassword.
  ///
  /// In en, this message translates to:
  /// **'Change password'**
  String get changePassword;

  /// No description provided for @mustChangePassword.
  ///
  /// In en, this message translates to:
  /// **'For your security, please choose a new password before continuing.'**
  String get mustChangePassword;

  /// No description provided for @currentPassword.
  ///
  /// In en, this message translates to:
  /// **'Current password'**
  String get currentPassword;

  /// No description provided for @newPassword.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get newPassword;

  /// No description provided for @passwordChanged.
  ///
  /// In en, this message translates to:
  /// **'Password changed'**
  String get passwordChanged;

  /// No description provided for @logout.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get logout;

  /// No description provided for @logoutConfirm.
  ///
  /// In en, this message translates to:
  /// **'Sign out of this device?'**
  String get logoutConfirm;

  /// No description provided for @roleName.
  ///
  /// In en, this message translates to:
  /// **'{role, select, student{Student} parent{Parent} teacher{Teacher} professor{Professor} school_principal{Principal} university_president{President} vice_principal{Vice principal} supervisor{Supervisor} staff{Staff} super_admin{Platform admin} other{User}}'**
  String roleName(String role);

  /// No description provided for @navHome.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// No description provided for @navHomework.
  ///
  /// In en, this message translates to:
  /// **'Homework'**
  String get navHomework;

  /// No description provided for @navTimetable.
  ///
  /// In en, this message translates to:
  /// **'Timetable'**
  String get navTimetable;

  /// No description provided for @navAbsence.
  ///
  /// In en, this message translates to:
  /// **'Absences'**
  String get navAbsence;

  /// No description provided for @navMessages.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get navMessages;

  /// No description provided for @navMore.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get navMore;

  /// No description provided for @navClasses.
  ///
  /// In en, this message translates to:
  /// **'Classes'**
  String get navClasses;

  /// No description provided for @navReviews.
  ///
  /// In en, this message translates to:
  /// **'Requests'**
  String get navReviews;

  /// No description provided for @navOverview.
  ///
  /// In en, this message translates to:
  /// **'Overview'**
  String get navOverview;

  /// No description provided for @hello.
  ///
  /// In en, this message translates to:
  /// **'Hello, {name}'**
  String hello(String name);

  /// No description provided for @todaySchedule.
  ///
  /// In en, this message translates to:
  /// **'Today\'s timetable'**
  String get todaySchedule;

  /// No description provided for @noPeriods.
  ///
  /// In en, this message translates to:
  /// **'No classes on this day'**
  String get noPeriods;

  /// No description provided for @notifications.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notifications;

  /// No description provided for @noNotifications.
  ///
  /// In en, this message translates to:
  /// **'No notifications'**
  String get noNotifications;

  /// No description provided for @loadMore.
  ///
  /// In en, this message translates to:
  /// **'Load more'**
  String get loadMore;

  /// No description provided for @markAllRead.
  ///
  /// In en, this message translates to:
  /// **'Mark all as read'**
  String get markAllRead;

  /// No description provided for @unreadCount.
  ///
  /// In en, this message translates to:
  /// **'{count} unread'**
  String unreadCount(int count);

  /// No description provided for @myChildren.
  ///
  /// In en, this message translates to:
  /// **'My children'**
  String get myChildren;

  /// No description provided for @selectChild.
  ///
  /// In en, this message translates to:
  /// **'Choose a child'**
  String get selectChild;

  /// No description provided for @noChildren.
  ///
  /// In en, this message translates to:
  /// **'No children are linked to your account yet. Ask the school to verify the link.'**
  String get noChildren;

  /// No description provided for @homework.
  ///
  /// In en, this message translates to:
  /// **'Homework'**
  String get homework;

  /// No description provided for @noHomework.
  ///
  /// In en, this message translates to:
  /// **'No homework'**
  String get noHomework;

  /// No description provided for @dueOn.
  ///
  /// In en, this message translates to:
  /// **'Due {date}'**
  String dueOn(String date);

  /// No description provided for @overdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get overdue;

  /// No description provided for @submissionStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, submitted{Submitted} late{Submitted late} graded{Graded} none{Not submitted} other{{status}}}'**
  String submissionStatus(String status);

  /// No description provided for @mySubmission.
  ///
  /// In en, this message translates to:
  /// **'My submission'**
  String get mySubmission;

  /// No description provided for @yourAnswer.
  ///
  /// In en, this message translates to:
  /// **'Your answer'**
  String get yourAnswer;

  /// No description provided for @answerHint.
  ///
  /// In en, this message translates to:
  /// **'Write your answer here'**
  String get answerHint;

  /// No description provided for @addPhoto.
  ///
  /// In en, this message translates to:
  /// **'Add photo'**
  String get addPhoto;

  /// No description provided for @addPdf.
  ///
  /// In en, this message translates to:
  /// **'Add PDF'**
  String get addPdf;

  /// No description provided for @submitHomework.
  ///
  /// In en, this message translates to:
  /// **'Submit homework'**
  String get submitHomework;

  /// No description provided for @resubmit.
  ///
  /// In en, this message translates to:
  /// **'Submit again'**
  String get resubmit;

  /// No description provided for @uploading.
  ///
  /// In en, this message translates to:
  /// **'Uploading files…'**
  String get uploading;

  /// No description provided for @submitting.
  ///
  /// In en, this message translates to:
  /// **'Submitting…'**
  String get submitting;

  /// No description provided for @homeworkSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Homework submitted'**
  String get homeworkSubmitted;

  /// No description provided for @needAnswerOrFile.
  ///
  /// In en, this message translates to:
  /// **'Write an answer or attach a file'**
  String get needAnswerOrFile;

  /// No description provided for @maxScoreLabel.
  ///
  /// In en, this message translates to:
  /// **'Max score'**
  String get maxScoreLabel;

  /// No description provided for @newHomework.
  ///
  /// In en, this message translates to:
  /// **'New homework'**
  String get newHomework;

  /// No description provided for @classAndSubject.
  ///
  /// In en, this message translates to:
  /// **'Class and subject'**
  String get classAndSubject;

  /// No description provided for @dueDateTime.
  ///
  /// In en, this message translates to:
  /// **'Due date and time'**
  String get dueDateTime;

  /// No description provided for @publish.
  ///
  /// In en, this message translates to:
  /// **'Publish'**
  String get publish;

  /// No description provided for @homeworkCreated.
  ///
  /// In en, this message translates to:
  /// **'Homework published and sent to students and parents'**
  String get homeworkCreated;

  /// No description provided for @submissions.
  ///
  /// In en, this message translates to:
  /// **'Submissions'**
  String get submissions;

  /// No description provided for @submittedCount.
  ///
  /// In en, this message translates to:
  /// **'{n} of {total} submitted'**
  String submittedCount(int n, int total);

  /// No description provided for @submittedSection.
  ///
  /// In en, this message translates to:
  /// **'Submitted'**
  String get submittedSection;

  /// No description provided for @notSubmittedSection.
  ///
  /// In en, this message translates to:
  /// **'Not submitted'**
  String get notSubmittedSection;

  /// No description provided for @gradeAction.
  ///
  /// In en, this message translates to:
  /// **'Grade'**
  String get gradeAction;

  /// No description provided for @gradeSubmission.
  ///
  /// In en, this message translates to:
  /// **'Grade submission'**
  String get gradeSubmission;

  /// No description provided for @scoreInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter a number between 0 and {max}'**
  String scoreInvalid(String max);

  /// No description provided for @graded.
  ///
  /// In en, this message translates to:
  /// **'Grade saved'**
  String get graded;

  /// No description provided for @noAssignedClasses.
  ///
  /// In en, this message translates to:
  /// **'You are not assigned to any class yet'**
  String get noAssignedClasses;

  /// No description provided for @timetable.
  ///
  /// In en, this message translates to:
  /// **'Timetable'**
  String get timetable;

  /// No description provided for @grades.
  ///
  /// In en, this message translates to:
  /// **'Grades'**
  String get grades;

  /// No description provided for @overall.
  ///
  /// In en, this message translates to:
  /// **'Overall'**
  String get overall;

  /// No description provided for @noGrades.
  ///
  /// In en, this message translates to:
  /// **'No grades yet'**
  String get noGrades;

  /// No description provided for @certificates.
  ///
  /// In en, this message translates to:
  /// **'Certificates'**
  String get certificates;

  /// No description provided for @attendance.
  ///
  /// In en, this message translates to:
  /// **'Attendance'**
  String get attendance;

  /// No description provided for @attStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, present{Present} absent{Absent} late{Late} excused{Excused} unexcused{Unexcused} excused_approved{Approved absence} other{{status}}}'**
  String attStatus(String status);

  /// No description provided for @noAttendance.
  ///
  /// In en, this message translates to:
  /// **'No attendance records'**
  String get noAttendance;

  /// No description provided for @takeAttendance.
  ///
  /// In en, this message translates to:
  /// **'Take attendance'**
  String get takeAttendance;

  /// No description provided for @selectClass.
  ///
  /// In en, this message translates to:
  /// **'Choose a class'**
  String get selectClass;

  /// No description provided for @wholeDay.
  ///
  /// In en, this message translates to:
  /// **'Whole day'**
  String get wholeDay;

  /// No description provided for @allPresent.
  ///
  /// In en, this message translates to:
  /// **'All present'**
  String get allPresent;

  /// No description provided for @saveAttendance.
  ///
  /// In en, this message translates to:
  /// **'Save attendance'**
  String get saveAttendance;

  /// No description provided for @attendanceSaved.
  ///
  /// In en, this message translates to:
  /// **'Attendance saved'**
  String get attendanceSaved;

  /// No description provided for @lockedApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved absence — cannot be changed'**
  String get lockedApproved;

  /// No description provided for @pendingRequestBadge.
  ///
  /// In en, this message translates to:
  /// **'Absence request pending'**
  String get pendingRequestBadge;

  /// No description provided for @attendanceHint.
  ///
  /// In en, this message translates to:
  /// **'Everyone starts as present. Tap a student to mark an exception.'**
  String get attendanceHint;

  /// No description provided for @absenceRequests.
  ///
  /// In en, this message translates to:
  /// **'Absence requests'**
  String get absenceRequests;

  /// No description provided for @newAbsenceRequest.
  ///
  /// In en, this message translates to:
  /// **'New absence request'**
  String get newAbsenceRequest;

  /// No description provided for @emergencyAbsence.
  ///
  /// In en, this message translates to:
  /// **'Emergency absence today'**
  String get emergencyAbsence;

  /// No description provided for @emergencyTitle.
  ///
  /// In en, this message translates to:
  /// **'Emergency absence (today)'**
  String get emergencyTitle;

  /// No description provided for @emergencyExplanation.
  ///
  /// In en, this message translates to:
  /// **'Use this only for an unexpected absence today. It is recorded as an emergency, not as an advance request, and the school decides on it.'**
  String get emergencyExplanation;

  /// No description provided for @advanceExplanation.
  ///
  /// In en, this message translates to:
  /// **'Advance requests must be sent at least {days} day(s) before the absence. The earliest date you can choose is {date}.'**
  String advanceExplanation(int days, String date);

  /// No description provided for @absenceDate.
  ///
  /// In en, this message translates to:
  /// **'Absence date'**
  String get absenceDate;

  /// No description provided for @chooseDate.
  ///
  /// In en, this message translates to:
  /// **'Choose a date'**
  String get chooseDate;

  /// No description provided for @reasonLabel.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get reasonLabel;

  /// No description provided for @reasonName.
  ///
  /// In en, this message translates to:
  /// **'{reason, select, illness{Illness} doctor_visit{Doctor visit} family{Family matter} travel{Travel} official_appointment{Official appointment} personal{Personal matter} other{Other reason}}'**
  String reasonName(String reason);

  /// No description provided for @explanationLabel.
  ///
  /// In en, this message translates to:
  /// **'Detailed explanation'**
  String get explanationLabel;

  /// No description provided for @explanationHint.
  ///
  /// In en, this message translates to:
  /// **'Explain the reason for the absence'**
  String get explanationHint;

  /// No description provided for @documentRequiredHint.
  ///
  /// In en, this message translates to:
  /// **'A supporting document (e.g. medical report) is required for this reason.'**
  String get documentRequiredHint;

  /// No description provided for @documentOptionalHint.
  ///
  /// In en, this message translates to:
  /// **'You may attach a photo or a medical report (only the school staff responsible can see it).'**
  String get documentOptionalHint;

  /// No description provided for @scopeLabel.
  ///
  /// In en, this message translates to:
  /// **'Absence for'**
  String get scopeLabel;

  /// No description provided for @fullDay.
  ///
  /// In en, this message translates to:
  /// **'The whole day'**
  String get fullDay;

  /// No description provided for @specificLecture.
  ///
  /// In en, this message translates to:
  /// **'One lecture'**
  String get specificLecture;

  /// No description provided for @chooseLecture.
  ///
  /// In en, this message translates to:
  /// **'Choose the lecture'**
  String get chooseLecture;

  /// No description provided for @noLecturesOnDate.
  ///
  /// In en, this message translates to:
  /// **'No lectures on this date'**
  String get noLecturesOnDate;

  /// No description provided for @lectureLabel.
  ///
  /// In en, this message translates to:
  /// **'{subject} • {time}'**
  String lectureLabel(String subject, String time);

  /// No description provided for @saveDraft.
  ///
  /// In en, this message translates to:
  /// **'Save as draft'**
  String get saveDraft;

  /// No description provided for @submitRequest.
  ///
  /// In en, this message translates to:
  /// **'Send request'**
  String get submitRequest;

  /// No description provided for @requestSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Request sent. You will be notified of the decision.'**
  String get requestSubmitted;

  /// No description provided for @draftSaved.
  ///
  /// In en, this message translates to:
  /// **'Draft saved'**
  String get draftSaved;

  /// No description provided for @keptOnDevice.
  ///
  /// In en, this message translates to:
  /// **'Could not send. Your request is kept on this device — try again when you are online.'**
  String get keptOnDevice;

  /// No description provided for @restoredDraft.
  ///
  /// In en, this message translates to:
  /// **'We restored the request you had not sent yet.'**
  String get restoredDraft;

  /// No description provided for @discardDraft.
  ///
  /// In en, this message translates to:
  /// **'Discard'**
  String get discardDraft;

  /// No description provided for @absStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, draft{Draft} submitting{Submitting…} pending{Pending} approved{Approved} rejected{Rejected} cancelled{Cancelled} needs_admin_review{Needs admin review} other{{status}}}'**
  String absStatus(String status);

  /// No description provided for @emergencyBadge.
  ///
  /// In en, this message translates to:
  /// **'Emergency'**
  String get emergencyBadge;

  /// No description provided for @decisionNote.
  ///
  /// In en, this message translates to:
  /// **'Decision note'**
  String get decisionNote;

  /// No description provided for @history.
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get history;

  /// No description provided for @eventAction.
  ///
  /// In en, this message translates to:
  /// **'{action, select, draft_saved{Draft saved} submitted{Submitted} approved{Approved} rejected{Rejected} cancelled{Cancelled} reopened{Reopened for review} other{{action}}}'**
  String eventAction(String action);

  /// No description provided for @cancelRequest.
  ///
  /// In en, this message translates to:
  /// **'Cancel request'**
  String get cancelRequest;

  /// No description provided for @cancelRequestConfirm.
  ///
  /// In en, this message translates to:
  /// **'Cancel this absence request?'**
  String get cancelRequestConfirm;

  /// No description provided for @requestCancelled.
  ///
  /// In en, this message translates to:
  /// **'Request cancelled'**
  String get requestCancelled;

  /// No description provided for @sendDraft.
  ///
  /// In en, this message translates to:
  /// **'Send this draft'**
  String get sendDraft;

  /// No description provided for @noRequests.
  ///
  /// In en, this message translates to:
  /// **'No absence requests'**
  String get noRequests;

  /// No description provided for @studentsCannotSubmit.
  ///
  /// In en, this message translates to:
  /// **'In your institution absence requests are sent by parents.'**
  String get studentsCannotSubmit;

  /// No description provided for @pendingReviews.
  ///
  /// In en, this message translates to:
  /// **'Requests to review'**
  String get pendingReviews;

  /// No description provided for @approve.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get approve;

  /// No description provided for @reject.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get reject;

  /// No description provided for @approveConfirm.
  ///
  /// In en, this message translates to:
  /// **'Approve this absence? It will be recorded as an approved absence.'**
  String get approveConfirm;

  /// No description provided for @rejectReason.
  ///
  /// In en, this message translates to:
  /// **'Reason for rejection'**
  String get rejectReason;

  /// No description provided for @noteOptional.
  ///
  /// In en, this message translates to:
  /// **'Note (optional)'**
  String get noteOptional;

  /// No description provided for @decisionSaved.
  ///
  /// In en, this message translates to:
  /// **'Decision saved'**
  String get decisionSaved;

  /// No description provided for @submittedBy.
  ///
  /// In en, this message translates to:
  /// **'Sent by {name}'**
  String submittedBy(String name);

  /// No description provided for @decidedBy.
  ///
  /// In en, this message translates to:
  /// **'Decided by {name}'**
  String decidedBy(String name);

  /// No description provided for @filterOpen.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get filterOpen;

  /// No description provided for @filterAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get filterAll;

  /// No description provided for @exams.
  ///
  /// In en, this message translates to:
  /// **'Exams'**
  String get exams;

  /// No description provided for @noExams.
  ///
  /// In en, this message translates to:
  /// **'No exams'**
  String get noExams;

  /// No description provided for @examWindow.
  ///
  /// In en, this message translates to:
  /// **'{start} → {end}'**
  String examWindow(String start, String end);

  /// No description provided for @durationMinutes.
  ///
  /// In en, this message translates to:
  /// **'{min} minutes'**
  String durationMinutes(int min);

  /// No description provided for @attemptsUsed.
  ///
  /// In en, this message translates to:
  /// **'Attempts: {used} / {max}'**
  String attemptsUsed(int used, int max);

  /// No description provided for @startExam.
  ///
  /// In en, this message translates to:
  /// **'Start exam'**
  String get startExam;

  /// No description provided for @startExamConfirm.
  ///
  /// In en, this message translates to:
  /// **'The timer starts as soon as you begin. Start now?'**
  String get startExamConfirm;

  /// No description provided for @timeLeft.
  ///
  /// In en, this message translates to:
  /// **'Time left {time}'**
  String timeLeft(String time);

  /// No description provided for @autosaved.
  ///
  /// In en, this message translates to:
  /// **'Saved {time}'**
  String autosaved(String time);

  /// No description provided for @autosaveFailed.
  ///
  /// In en, this message translates to:
  /// **'Not saved — will retry'**
  String get autosaveFailed;

  /// No description provided for @submitExam.
  ///
  /// In en, this message translates to:
  /// **'Submit exam'**
  String get submitExam;

  /// No description provided for @submitExamConfirm.
  ///
  /// In en, this message translates to:
  /// **'Submit your answers? You cannot change them afterwards.'**
  String get submitExamConfirm;

  /// No description provided for @examSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Exam submitted'**
  String get examSubmitted;

  /// No description provided for @examTimeUp.
  ///
  /// In en, this message translates to:
  /// **'Time is up. Your answers were submitted.'**
  String get examTimeUp;

  /// No description provided for @trueLabel.
  ///
  /// In en, this message translates to:
  /// **'True'**
  String get trueLabel;

  /// No description provided for @falseLabel.
  ///
  /// In en, this message translates to:
  /// **'False'**
  String get falseLabel;

  /// No description provided for @uploadAnswerFile.
  ///
  /// In en, this message translates to:
  /// **'Upload a file'**
  String get uploadAnswerFile;

  /// No description provided for @examNotOpen.
  ///
  /// In en, this message translates to:
  /// **'This exam is not open right now'**
  String get examNotOpen;

  /// No description provided for @yourScore.
  ///
  /// In en, this message translates to:
  /// **'Your score: {score} / {total}'**
  String yourScore(String score, String total);

  /// No description provided for @awaitingResults.
  ///
  /// In en, this message translates to:
  /// **'Submitted — results will be published by the teacher'**
  String get awaitingResults;

  /// No description provided for @questionN.
  ///
  /// In en, this message translates to:
  /// **'Question {n} of {total}'**
  String questionN(int n, int total);

  /// No description provided for @pointsN.
  ///
  /// In en, this message translates to:
  /// **'{points} pts'**
  String pointsN(String points);

  /// No description provided for @announcements.
  ///
  /// In en, this message translates to:
  /// **'Announcements'**
  String get announcements;

  /// No description provided for @noAnnouncements.
  ///
  /// In en, this message translates to:
  /// **'No announcements'**
  String get noAnnouncements;

  /// No description provided for @newAnnouncement.
  ///
  /// In en, this message translates to:
  /// **'New announcement'**
  String get newAnnouncement;

  /// No description provided for @bodyLabel.
  ///
  /// In en, this message translates to:
  /// **'Text'**
  String get bodyLabel;

  /// No description provided for @audience.
  ///
  /// In en, this message translates to:
  /// **'Send to'**
  String get audience;

  /// No description provided for @wholeInstitution.
  ///
  /// In en, this message translates to:
  /// **'Whole institution'**
  String get wholeInstitution;

  /// No description provided for @announcementPublished.
  ///
  /// In en, this message translates to:
  /// **'Announcement published'**
  String get announcementPublished;

  /// No description provided for @messages.
  ///
  /// In en, this message translates to:
  /// **'Messages'**
  String get messages;

  /// No description provided for @noConversations.
  ///
  /// In en, this message translates to:
  /// **'No conversations'**
  String get noConversations;

  /// No description provided for @newMessage.
  ///
  /// In en, this message translates to:
  /// **'New message'**
  String get newMessage;

  /// No description provided for @typeMessage.
  ///
  /// In en, this message translates to:
  /// **'Write a message…'**
  String get typeMessage;

  /// No description provided for @reportMessage.
  ///
  /// In en, this message translates to:
  /// **'Report message'**
  String get reportMessage;

  /// No description provided for @reportReason.
  ///
  /// In en, this message translates to:
  /// **'Why are you reporting this message?'**
  String get reportReason;

  /// No description provided for @reported.
  ///
  /// In en, this message translates to:
  /// **'Thank you. The administration will review it.'**
  String get reported;

  /// No description provided for @chooseContact.
  ///
  /// In en, this message translates to:
  /// **'Choose a person'**
  String get chooseContact;

  /// No description provided for @settings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get settings;

  /// No description provided for @profile.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get profile;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @notificationSettings.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notificationSettings;

  /// No description provided for @notificationSettingsHint.
  ///
  /// In en, this message translates to:
  /// **'Some important notifications (decisions, absences, timetable changes) are always sent.'**
  String get notificationSettingsHint;

  /// No description provided for @notifType.
  ///
  /// In en, this message translates to:
  /// **'{type, select, assignment_created{New homework} assignment_updated{Homework changed} assignment_due_soon{Homework due soon} assignment_graded{Homework graded} submission_received{Submission received} timetable_changed{Timetable changes} announcement{Announcements} absence_recorded{Absence recorded} absence_request_submitted{New absence requests} absence_request_decided{Absence request decisions} absence_request_reopened{Absence request reopened} absence_request_cancelled{Absence request cancelled} absence_approved_info{Approved absences} exam_scheduled{Exams scheduled} exam_results{Exam results} exam_needs_grading{Exams to grade} grade_published{New grades} message{Messages} admin_message{Messages from administration} message_reported{Reported messages} registration_pending{Registrations to approve} account_approved{Account approved} parent_link_verified{Child link verified} certificate_issued{Certificates} institution_application{New institution applications} institution_approved{Institution approved} other{{type}}}'**
  String notifType(String type);

  /// No description provided for @pushUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Push notifications are not configured on this build; the app checks for new notifications while it is open.'**
  String get pushUnavailable;

  /// No description provided for @overview.
  ///
  /// In en, this message translates to:
  /// **'Overview'**
  String get overview;

  /// No description provided for @statStudents.
  ///
  /// In en, this message translates to:
  /// **'Students'**
  String get statStudents;

  /// No description provided for @statTeachers.
  ///
  /// In en, this message translates to:
  /// **'Teachers'**
  String get statTeachers;

  /// No description provided for @statParents.
  ///
  /// In en, this message translates to:
  /// **'Parents'**
  String get statParents;

  /// No description provided for @statSections.
  ///
  /// In en, this message translates to:
  /// **'Classes'**
  String get statSections;

  /// No description provided for @statPendingAccounts.
  ///
  /// In en, this message translates to:
  /// **'Accounts to approve'**
  String get statPendingAccounts;

  /// No description provided for @statPendingAbsences.
  ///
  /// In en, this message translates to:
  /// **'Absence requests'**
  String get statPendingAbsences;

  /// No description provided for @statUpcomingExams.
  ///
  /// In en, this message translates to:
  /// **'Upcoming exams'**
  String get statUpcomingExams;

  /// No description provided for @statAssignments7d.
  ///
  /// In en, this message translates to:
  /// **'Homework (7 days)'**
  String get statAssignments7d;

  /// No description provided for @statReports.
  ///
  /// In en, this message translates to:
  /// **'Reported messages'**
  String get statReports;

  /// No description provided for @attendanceToday.
  ///
  /// In en, this message translates to:
  /// **'Attendance today'**
  String get attendanceToday;

  /// No description provided for @attendanceRate.
  ///
  /// In en, this message translates to:
  /// **'Attendance rate {rate}%'**
  String attendanceRate(String rate);

  /// No description provided for @errInvalidCredentials.
  ///
  /// In en, this message translates to:
  /// **'Wrong email/phone or password'**
  String get errInvalidCredentials;

  /// No description provided for @errLoginLocked.
  ///
  /// In en, this message translates to:
  /// **'Too many failed attempts. Try again in 15 minutes.'**
  String get errLoginLocked;

  /// No description provided for @errChooseInstitution.
  ///
  /// In en, this message translates to:
  /// **'Choose your institution to continue'**
  String get errChooseInstitution;

  /// No description provided for @errAccountPending.
  ///
  /// In en, this message translates to:
  /// **'Your account is waiting for approval by the administration'**
  String get errAccountPending;

  /// No description provided for @errAccountInactive.
  ///
  /// In en, this message translates to:
  /// **'This account is not active. Contact the administration.'**
  String get errAccountInactive;

  /// No description provided for @errInstitutionSuspended.
  ///
  /// In en, this message translates to:
  /// **'This institution\'s access is suspended'**
  String get errInstitutionSuspended;

  /// No description provided for @errInvalidCode.
  ///
  /// In en, this message translates to:
  /// **'The code is wrong or expired'**
  String get errInvalidCode;

  /// No description provided for @errOtpRateLimited.
  ///
  /// In en, this message translates to:
  /// **'Too many codes requested. Wait 10 minutes.'**
  String get errOtpRateLimited;

  /// No description provided for @errRegistrationClosed.
  ///
  /// In en, this message translates to:
  /// **'This institution does not accept self registration'**
  String get errRegistrationClosed;

  /// No description provided for @errDuplicateAccount.
  ///
  /// In en, this message translates to:
  /// **'An account with this email or phone already exists'**
  String get errDuplicateAccount;

  /// No description provided for @errWeakPassword.
  ///
  /// In en, this message translates to:
  /// **'Password must be at least 8 characters with letters and numbers'**
  String get errWeakPassword;

  /// No description provided for @errWrongPassword.
  ///
  /// In en, this message translates to:
  /// **'The current password is wrong'**
  String get errWrongPassword;

  /// No description provided for @errLeadTimeNotMet.
  ///
  /// In en, this message translates to:
  /// **'Advance requests must be sent earlier. The earliest possible date is {date}.'**
  String errLeadTimeNotMet(String date);

  /// No description provided for @errLeadTimeEmergencyHint.
  ///
  /// In en, this message translates to:
  /// **'For an absence today use “Emergency absence today”.'**
  String get errLeadTimeEmergencyHint;

  /// No description provided for @errDocumentRequired.
  ///
  /// In en, this message translates to:
  /// **'Please attach a supporting document for this reason'**
  String get errDocumentRequired;

  /// No description provided for @errDuplicateRequest.
  ///
  /// In en, this message translates to:
  /// **'There is already an absence request for this date'**
  String get errDuplicateRequest;

  /// No description provided for @errAlreadyDecided.
  ///
  /// In en, this message translates to:
  /// **'This request was already decided by someone else'**
  String get errAlreadyDecided;

  /// No description provided for @errNotAssignedToSection.
  ///
  /// In en, this message translates to:
  /// **'You are not assigned to this class'**
  String get errNotAssignedToSection;

  /// No description provided for @errEmergencyNotAllowed.
  ///
  /// In en, this message translates to:
  /// **'Your institution does not accept emergency requests'**
  String get errEmergencyNotAllowed;

  /// No description provided for @errEmergencyTodayOnly.
  ///
  /// In en, this message translates to:
  /// **'Emergency requests are only for today'**
  String get errEmergencyTodayOnly;

  /// No description provided for @errDateInPast.
  ///
  /// In en, this message translates to:
  /// **'The date is in the past'**
  String get errDateInPast;

  /// No description provided for @errStudentsCannotSubmit.
  ///
  /// In en, this message translates to:
  /// **'Only parents can send absence requests in this institution'**
  String get errStudentsCannotSubmit;

  /// No description provided for @errNotYourChild.
  ///
  /// In en, this message translates to:
  /// **'You are not a verified guardian of this student'**
  String get errNotYourChild;

  /// No description provided for @errRejectionNoteRequired.
  ///
  /// In en, this message translates to:
  /// **'Write the reason for rejecting'**
  String get errRejectionNoteRequired;

  /// No description provided for @errCannotCancel.
  ///
  /// In en, this message translates to:
  /// **'This request can no longer be cancelled'**
  String get errCannotCancel;

  /// No description provided for @errPeriodNotOnDate.
  ///
  /// In en, this message translates to:
  /// **'This lecture does not take place on the selected date'**
  String get errPeriodNotOnDate;

  /// No description provided for @errAdminReviewRequired.
  ///
  /// In en, this message translates to:
  /// **'Only the administration can decide this request now'**
  String get errAdminReviewRequired;

  /// No description provided for @errNotReviewer.
  ///
  /// In en, this message translates to:
  /// **'You are not responsible for this request'**
  String get errNotReviewer;

  /// No description provided for @errFileType.
  ///
  /// In en, this message translates to:
  /// **'File type not allowed. Use images, PDF, Word or Excel.'**
  String get errFileType;

  /// No description provided for @errFileTooLarge.
  ///
  /// In en, this message translates to:
  /// **'The file is too large (max 15 MB)'**
  String get errFileTooLarge;

  /// No description provided for @errFileAccessDenied.
  ///
  /// In en, this message translates to:
  /// **'You are not allowed to open this file'**
  String get errFileAccessDenied;

  /// No description provided for @errAlreadyGraded.
  ///
  /// In en, this message translates to:
  /// **'This submission was already graded'**
  String get errAlreadyGraded;

  /// No description provided for @errScoreAboveMax.
  ///
  /// In en, this message translates to:
  /// **'The score is above the maximum'**
  String get errScoreAboveMax;

  /// No description provided for @errDueInPast.
  ///
  /// In en, this message translates to:
  /// **'The due date must be in the future'**
  String get errDueInPast;

  /// No description provided for @errExamNotStarted.
  ///
  /// In en, this message translates to:
  /// **'The exam has not started yet'**
  String get errExamNotStarted;

  /// No description provided for @errExamEnded.
  ///
  /// In en, this message translates to:
  /// **'The exam has ended'**
  String get errExamEnded;

  /// No description provided for @errNoAttemptsLeft.
  ///
  /// In en, this message translates to:
  /// **'No attempts left'**
  String get errNoAttemptsLeft;

  /// No description provided for @errAttemptClosed.
  ///
  /// In en, this message translates to:
  /// **'This attempt is closed'**
  String get errAttemptClosed;

  /// No description provided for @errMessagingNotAllowed.
  ///
  /// In en, this message translates to:
  /// **'You cannot message this person'**
  String get errMessagingNotAllowed;

  /// No description provided for @errFutureDate.
  ///
  /// In en, this message translates to:
  /// **'Attendance cannot be recorded for a future date'**
  String get errFutureDate;

  /// No description provided for @errStudentNotEnrolled.
  ///
  /// In en, this message translates to:
  /// **'The student is not enrolled in a class'**
  String get errStudentNotEnrolled;

  /// No description provided for @errValidation.
  ///
  /// In en, this message translates to:
  /// **'Some fields are invalid. Check the form.'**
  String get errValidation;

  /// No description provided for @errForbidden.
  ///
  /// In en, this message translates to:
  /// **'You do not have permission for this action'**
  String get errForbidden;

  /// No description provided for @errNotFound.
  ///
  /// In en, this message translates to:
  /// **'Not found — it may have been removed'**
  String get errNotFound;

  /// No description provided for @errSessionExpired.
  ///
  /// In en, this message translates to:
  /// **'Your session expired. Please sign in again.'**
  String get errSessionExpired;

  /// No description provided for @errTooManyRequests.
  ///
  /// In en, this message translates to:
  /// **'Too many requests. Wait a moment and try again.'**
  String get errTooManyRequests;

  /// No description provided for @errServer.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong on the server. Please try again later.'**
  String get errServer;

  /// No description provided for @errNetwork.
  ///
  /// In en, this message translates to:
  /// **'No connection. Check your internet and try again.'**
  String get errNetwork;

  /// No description provided for @errTimeout.
  ///
  /// In en, this message translates to:
  /// **'The server took too long to answer. Try again.'**
  String get errTimeout;

  /// No description provided for @errStale.
  ///
  /// In en, this message translates to:
  /// **'This item changed meanwhile. It has been reloaded.'**
  String get errStale;

  /// No description provided for @errGeneric.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong'**
  String get errGeneric;

  /// No description provided for @continueWithGoogle.
  ///
  /// In en, this message translates to:
  /// **'Continue with Google'**
  String get continueWithGoogle;

  /// No description provided for @googleFirstTimeHint.
  ///
  /// In en, this message translates to:
  /// **'New here? Continue with Google and tell us who you are.'**
  String get googleFirstTimeHint;

  /// No description provided for @otherSignInOptions.
  ///
  /// In en, this message translates to:
  /// **'or sign in with email or phone'**
  String get otherSignInOptions;

  /// No description provided for @whoAreYouTitle.
  ///
  /// In en, this message translates to:
  /// **'Who are you?'**
  String get whoAreYouTitle;

  /// No description provided for @whoAreYouHint.
  ///
  /// In en, this message translates to:
  /// **'Welcome, {name}! Choose what describes you to finish your account.'**
  String whoAreYouHint(String name);

  /// No description provided for @googleAccountLine.
  ///
  /// In en, this message translates to:
  /// **'Google account: {email}'**
  String googleAccountLine(String email);

  /// No description provided for @roleCardTitle.
  ///
  /// In en, this message translates to:
  /// **'{role, select, parent{I am a parent} student{I am a student} teacher{I am a teacher / lecturer} staff{I am administrative staff} principal{I run a school or university} other{{role}}}'**
  String roleCardTitle(String role);

  /// No description provided for @roleCardHint.
  ///
  /// In en, this message translates to:
  /// **'{role, select, parent{Follow your children\'s attendance, grades and homework} student{Your timetable, homework, exams and grades} teacher{Your classes, lectures, attendance and homework} staff{Help run your school or university} principal{Register your institution on the platform} other{}}'**
  String roleCardHint(String role);

  /// No description provided for @signupFormTitle.
  ///
  /// In en, this message translates to:
  /// **'{role, select, parent{Parent sign-up} student{Student sign-up} teacher{Teacher sign-up} doctor{Lecturer sign-up} staff{Staff sign-up} principal{Register your school or university} other{Create account}}'**
  String signupFormTitle(String role);

  /// No description provided for @yourInstitution.
  ///
  /// In en, this message translates to:
  /// **'Your school or university'**
  String get yourInstitution;

  /// No description provided for @institutionSearchLabel.
  ///
  /// In en, this message translates to:
  /// **'Search by name or city'**
  String get institutionSearchLabel;

  /// No description provided for @institutionSearchHint.
  ///
  /// In en, this message translates to:
  /// **'Type at least 2 letters'**
  String get institutionSearchHint;

  /// No description provided for @institutionSearchEmpty.
  ///
  /// In en, this message translates to:
  /// **'No results. Check the name, or ask your institution whether it accepts sign-ups in the app.'**
  String get institutionSearchEmpty;

  /// No description provided for @institutionType.
  ///
  /// In en, this message translates to:
  /// **'{type, select, university{University} other{School}}'**
  String institutionType(String type);

  /// No description provided for @changeInstitution.
  ///
  /// In en, this message translates to:
  /// **'Change'**
  String get changeInstitution;

  /// No description provided for @chooseInstitutionRequired.
  ///
  /// In en, this message translates to:
  /// **'Choose your school or university from the search results'**
  String get chooseInstitutionRequired;

  /// No description provided for @doctorAtUniversity.
  ///
  /// In en, this message translates to:
  /// **'At a university your account is shown as \"Lecturer\".'**
  String get doctorAtUniversity;

  /// No description provided for @yourDetails.
  ///
  /// In en, this message translates to:
  /// **'Your details'**
  String get yourDetails;

  /// No description provided for @fullNameInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter your full name (at least 3 letters)'**
  String get fullNameInvalid;

  /// No description provided for @studentNoHint.
  ///
  /// In en, this message translates to:
  /// **'If you know it, it speeds up verification'**
  String get studentNoHint;

  /// No description provided for @childrenTitle.
  ///
  /// In en, this message translates to:
  /// **'Your children'**
  String get childrenTitle;

  /// No description provided for @childrenExplain.
  ///
  /// In en, this message translates to:
  /// **'Add each child\'s student number and date of birth. Your children appear in the app after the school verifies them.'**
  String get childrenExplain;

  /// No description provided for @addChild.
  ///
  /// In en, this message translates to:
  /// **'Add a child'**
  String get addChild;

  /// No description provided for @childNumber.
  ///
  /// In en, this message translates to:
  /// **'Child {n}'**
  String childNumber(int n);

  /// No description provided for @removeChild.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get removeChild;

  /// No description provided for @dateOfBirth.
  ///
  /// In en, this message translates to:
  /// **'Date of birth'**
  String get dateOfBirth;

  /// No description provided for @pickDate.
  ///
  /// In en, this message translates to:
  /// **'Pick a date'**
  String get pickDate;

  /// No description provided for @relationLabel.
  ///
  /// In en, this message translates to:
  /// **'Relation'**
  String get relationLabel;

  /// No description provided for @relationName.
  ///
  /// In en, this message translates to:
  /// **'{relation, select, father{Father} mother{Mother} other{Guardian}}'**
  String relationName(String relation);

  /// No description provided for @noChildrenError.
  ///
  /// In en, this message translates to:
  /// **'Add at least one child'**
  String get noChildrenError;

  /// No description provided for @tooManyChildren.
  ///
  /// In en, this message translates to:
  /// **'You can add up to 10 children'**
  String get tooManyChildren;

  /// No description provided for @childDobRequired.
  ///
  /// In en, this message translates to:
  /// **'Choose the date of birth'**
  String get childDobRequired;

  /// No description provided for @childDobFuture.
  ///
  /// In en, this message translates to:
  /// **'The date of birth must be in the past'**
  String get childDobFuture;

  /// No description provided for @childDuplicate.
  ///
  /// In en, this message translates to:
  /// **'This student number is repeated'**
  String get childDuplicate;

  /// No description provided for @newInstitutionInfo.
  ///
  /// In en, this message translates to:
  /// **'The platform team reviews your application and activates your institution. You then sign in as its head and add teachers and students.'**
  String get newInstitutionInfo;

  /// No description provided for @newInstitutionName.
  ///
  /// In en, this message translates to:
  /// **'School or university name'**
  String get newInstitutionName;

  /// No description provided for @newInstitutionNameInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter the institution name (at least 3 letters)'**
  String get newInstitutionNameInvalid;

  /// No description provided for @institutionTypeLabel.
  ///
  /// In en, this message translates to:
  /// **'Type'**
  String get institutionTypeLabel;

  /// No description provided for @country.
  ///
  /// In en, this message translates to:
  /// **'Country'**
  String get country;

  /// No description provided for @city.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get city;

  /// No description provided for @institutionPhone.
  ///
  /// In en, this message translates to:
  /// **'Institution phone'**
  String get institutionPhone;

  /// No description provided for @address.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get address;

  /// No description provided for @signupSubmit.
  ///
  /// In en, this message translates to:
  /// **'Send request'**
  String get signupSubmit;

  /// No description provided for @pendingTitle.
  ///
  /// In en, this message translates to:
  /// **'Your request is under review'**
  String get pendingTitle;

  /// No description provided for @pendingByInstitution.
  ///
  /// In en, this message translates to:
  /// **'The administration of {name} will review your request. You can sign in with Google as soon as it is approved.'**
  String pendingByInstitution(String name);

  /// No description provided for @pendingGeneric.
  ///
  /// In en, this message translates to:
  /// **'Your school or university administration (or the platform team, for a new institution) will review your request. You can sign in as soon as it is approved.'**
  String get pendingGeneric;

  /// No description provided for @pendingByPlatform.
  ///
  /// In en, this message translates to:
  /// **'The Future Students platform team will review the application for {name}. Once approved you sign in as its head and start adding your team.'**
  String pendingByPlatform(String name);

  /// No description provided for @pendingAs.
  ///
  /// In en, this message translates to:
  /// **'Signing up as: {role}'**
  String pendingAs(String role);

  /// No description provided for @childFound.
  ///
  /// In en, this message translates to:
  /// **'No. {no}: found — appears after the school verifies it'**
  String childFound(String no);

  /// No description provided for @childNotFound.
  ///
  /// In en, this message translates to:
  /// **'No. {no}: not found — check the number and date of birth, or contact the school'**
  String childNotFound(String no);

  /// No description provided for @checkAgain.
  ///
  /// In en, this message translates to:
  /// **'Check again'**
  String get checkAgain;

  /// No description provided for @stillPending.
  ///
  /// In en, this message translates to:
  /// **'Your request is still under review'**
  String get stillPending;

  /// No description provided for @errSignupExpired.
  ///
  /// In en, this message translates to:
  /// **'The sign-up timed out. Continue with Google again.'**
  String get errSignupExpired;

  /// No description provided for @errInstitutionNotFound.
  ///
  /// In en, this message translates to:
  /// **'This institution was not found or is not active'**
  String get errInstitutionNotFound;

  /// No description provided for @errNewInstitutionRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter your school or university details'**
  String get errNewInstitutionRequired;

  /// No description provided for @errSignupRequired.
  ///
  /// In en, this message translates to:
  /// **'No account yet. Choose who you are to create one.'**
  String get errSignupRequired;

  /// No description provided for @studentNoTakenNote.
  ///
  /// In en, this message translates to:
  /// **'The student number you entered already belongs to someone else, so it was not saved. Your school will assign your number.'**
  String get studentNoTakenNote;

  /// No description provided for @substituteName.
  ///
  /// In en, this message translates to:
  /// **'Substitute: {name}'**
  String substituteName(String name);

  /// No description provided for @substituteAssigned.
  ///
  /// In en, this message translates to:
  /// **'Substitute teacher'**
  String get substituteAssigned;

  /// No description provided for @freePeriod.
  ///
  /// In en, this message translates to:
  /// **'Free period'**
  String get freePeriod;

  /// No description provided for @teacherAbsentNoCover.
  ///
  /// In en, this message translates to:
  /// **'Teacher absent — no substitute yet'**
  String get teacherAbsentNoCover;

  /// No description provided for @coveredBySubstitute.
  ///
  /// In en, this message translates to:
  /// **'Covered by a substitute'**
  String get coveredBySubstitute;

  /// No description provided for @yourAbsenceNoCover.
  ///
  /// In en, this message translates to:
  /// **'Your absence is recorded — awaiting a substitute'**
  String get yourAbsenceNoCover;

  /// No description provided for @coverLesson.
  ///
  /// In en, this message translates to:
  /// **'Cover lesson'**
  String get coverLesson;

  /// No description provided for @coveringFor.
  ///
  /// In en, this message translates to:
  /// **'Covering for {name}'**
  String coveringFor(String name);

  /// No description provided for @myCovers.
  ///
  /// In en, this message translates to:
  /// **'My cover lessons'**
  String get myCovers;

  /// No description provided for @noCovers.
  ///
  /// In en, this message translates to:
  /// **'No upcoming cover lessons'**
  String get noCovers;

  /// No description provided for @upcomingCovers.
  ///
  /// In en, this message translates to:
  /// **'You have {count} upcoming cover lessons'**
  String upcomingCovers(int count);

  /// No description provided for @thisWeek.
  ///
  /// In en, this message translates to:
  /// **'This week'**
  String get thisWeek;

  /// No description provided for @previousWeek.
  ///
  /// In en, this message translates to:
  /// **'Previous week'**
  String get previousWeek;

  /// No description provided for @nextWeek.
  ///
  /// In en, this message translates to:
  /// **'Next week'**
  String get nextWeek;

  /// No description provided for @substitutions.
  ///
  /// In en, this message translates to:
  /// **'Substitutions'**
  String get substitutions;

  /// No description provided for @substitutionsToday.
  ///
  /// In en, this message translates to:
  /// **'Today\'s substitutions'**
  String get substitutionsToday;

  /// No description provided for @noSubstitutions.
  ///
  /// In en, this message translates to:
  /// **'No substitutions on this day'**
  String get noSubstitutions;

  /// No description provided for @openCoversCount.
  ///
  /// In en, this message translates to:
  /// **'{count} lessons without a substitute'**
  String openCoversCount(int count);

  /// No description provided for @absentTeacher.
  ///
  /// In en, this message translates to:
  /// **'Absent teacher'**
  String get absentTeacher;

  /// No description provided for @substitutionStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, assigned{Covered} free_period{Free period} open{No substitute} cancelled{Cancelled} other{{status}}}'**
  String substitutionStatus(String status);

  /// No description provided for @teacherAbsenceNew.
  ///
  /// In en, this message translates to:
  /// **'Register a teacher absence'**
  String get teacherAbsenceNew;

  /// No description provided for @selectTeacher.
  ///
  /// In en, this message translates to:
  /// **'Choose the teacher'**
  String get selectTeacher;

  /// No description provided for @fromDate.
  ///
  /// In en, this message translates to:
  /// **'From'**
  String get fromDate;

  /// No description provided for @toDate.
  ///
  /// In en, this message translates to:
  /// **'To'**
  String get toDate;

  /// No description provided for @chosenPeriods.
  ///
  /// In en, this message translates to:
  /// **'Chosen periods'**
  String get chosenPeriods;

  /// No description provided for @autoAssignHint.
  ///
  /// In en, this message translates to:
  /// **'A free substitute is searched automatically for every lesson and the students are told.'**
  String get autoAssignHint;

  /// No description provided for @registerAbsence.
  ///
  /// In en, this message translates to:
  /// **'Register absence'**
  String get registerAbsence;

  /// No description provided for @registerAnother.
  ///
  /// In en, this message translates to:
  /// **'Register another'**
  String get registerAnother;

  /// No description provided for @absenceResult.
  ///
  /// In en, this message translates to:
  /// **'{lessons} lessons, a substitute found for {assigned}, {open} still without one'**
  String absenceResult(int lessons, int assigned, int open);

  /// No description provided for @absenceNoLessons.
  ///
  /// In en, this message translates to:
  /// **'This teacher has no lessons in the chosen dates'**
  String get absenceNoLessons;

  /// No description provided for @openCoversHint.
  ///
  /// In en, this message translates to:
  /// **'Assign the remaining lessons or turn them into free periods in the web dashboard.'**
  String get openCoversHint;

  /// No description provided for @errChooseTeacher.
  ///
  /// In en, this message translates to:
  /// **'Choose the teacher'**
  String get errChooseTeacher;

  /// No description provided for @errEndBeforeStart.
  ///
  /// In en, this message translates to:
  /// **'The end date cannot be before the start date'**
  String get errEndBeforeStart;

  /// No description provided for @errRangeTooLong.
  ///
  /// In en, this message translates to:
  /// **'At most 120 days at once'**
  String get errRangeTooLong;

  /// No description provided for @errChoosePeriods.
  ///
  /// In en, this message translates to:
  /// **'Choose at least one period'**
  String get errChoosePeriods;

  /// No description provided for @errTextTooLong.
  ///
  /// In en, this message translates to:
  /// **'The text is too long'**
  String get errTextTooLong;

  /// No description provided for @errAbsenceOverlaps.
  ///
  /// In en, this message translates to:
  /// **'This teacher already has an absence in these dates'**
  String get errAbsenceOverlaps;

  /// No description provided for @errTeacherNotAvailable.
  ///
  /// In en, this message translates to:
  /// **'This teacher is not free at that time'**
  String get errTeacherNotAvailable;

  /// No description provided for @gpa.
  ///
  /// In en, this message translates to:
  /// **'GPA'**
  String get gpa;

  /// No description provided for @totalCredits.
  ///
  /// In en, this message translates to:
  /// **'Total credits: {credits}'**
  String totalCredits(String credits);

  /// No description provided for @creditsValue.
  ///
  /// In en, this message translates to:
  /// **'Credits: {credits}'**
  String creditsValue(String credits);

  /// No description provided for @gradePointsValue.
  ///
  /// In en, this message translates to:
  /// **'Grade points: {points}'**
  String gradePointsValue(String points);

  /// No description provided for @fees.
  ///
  /// In en, this message translates to:
  /// **'Fees'**
  String get fees;

  /// No description provided for @invoices.
  ///
  /// In en, this message translates to:
  /// **'Invoices'**
  String get invoices;

  /// No description provided for @noInvoices.
  ///
  /// In en, this message translates to:
  /// **'No invoices'**
  String get noInvoices;

  /// No description provided for @feesBalance.
  ///
  /// In en, this message translates to:
  /// **'Balance due'**
  String get feesBalance;

  /// No description provided for @feesBilled.
  ///
  /// In en, this message translates to:
  /// **'Billed'**
  String get feesBilled;

  /// No description provided for @feesPaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get feesPaid;

  /// No description provided for @feesDiscount.
  ///
  /// In en, this message translates to:
  /// **'Discount'**
  String get feesDiscount;

  /// No description provided for @feesOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get feesOverdue;

  /// No description provided for @feesTotal.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get feesTotal;

  /// No description provided for @feesRemaining.
  ///
  /// In en, this message translates to:
  /// **'Remaining'**
  String get feesRemaining;

  /// No description provided for @nextDue.
  ///
  /// In en, this message translates to:
  /// **'Next due: {date}'**
  String nextDue(String date);

  /// No description provided for @invoiceStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, unpaid{Unpaid} partially_paid{Partially paid} paid{Paid} overdue{Overdue} cancelled{Cancelled} other{{status}}}'**
  String invoiceStatus(String status);

  /// No description provided for @paymentHistory.
  ///
  /// In en, this message translates to:
  /// **'Payment history'**
  String get paymentHistory;

  /// No description provided for @receiptNo.
  ///
  /// In en, this message translates to:
  /// **'Receipt {no}'**
  String receiptNo(String no);

  /// No description provided for @paymentMethod.
  ///
  /// In en, this message translates to:
  /// **'{method, select, cash{Cash} bank{Bank transfer} card{Card} online{Online} other{{method}}}'**
  String paymentMethod(String method);

  /// No description provided for @bus.
  ///
  /// In en, this message translates to:
  /// **'Bus'**
  String get bus;

  /// No description provided for @noBus.
  ///
  /// In en, this message translates to:
  /// **'Not registered for school transport'**
  String get noBus;

  /// No description provided for @busStop.
  ///
  /// In en, this message translates to:
  /// **'Stop'**
  String get busStop;

  /// No description provided for @pickupTime.
  ///
  /// In en, this message translates to:
  /// **'Pick-up'**
  String get pickupTime;

  /// No description provided for @dropoffTime.
  ///
  /// In en, this message translates to:
  /// **'Drop-off'**
  String get dropoffTime;

  /// No description provided for @driver.
  ///
  /// In en, this message translates to:
  /// **'Driver'**
  String get driver;

  /// No description provided for @busEscort.
  ///
  /// In en, this message translates to:
  /// **'Escort'**
  String get busEscort;

  /// No description provided for @callDriver.
  ///
  /// In en, this message translates to:
  /// **'Call the driver'**
  String get callDriver;

  /// No description provided for @todayTrips.
  ///
  /// In en, this message translates to:
  /// **'Today\'s trips'**
  String get todayTrips;

  /// No description provided for @noTripsToday.
  ///
  /// In en, this message translates to:
  /// **'No trip has started today yet'**
  String get noTripsToday;

  /// No description provided for @routeStops.
  ///
  /// In en, this message translates to:
  /// **'Route stops'**
  String get routeStops;

  /// No description provided for @tripDirection.
  ///
  /// In en, this message translates to:
  /// **'{direction, select, to_school{To school} from_school{From school} other{{direction}}}'**
  String tripDirection(String direction);

  /// No description provided for @tripStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, in_progress{On the way} completed{Trip completed} other{{status}}}'**
  String tripStatus(String status);

  /// No description provided for @riderStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, boarded{Boarded} dropped_off{Dropped off} absent{Absent} other{{status}}}'**
  String riderStatus(String status);

  /// No description provided for @busDelay.
  ///
  /// In en, this message translates to:
  /// **'Delay {minutes} min {message}'**
  String busDelay(int minutes, String message);

  /// No description provided for @library.
  ///
  /// In en, this message translates to:
  /// **'Library'**
  String get library;

  /// No description provided for @catalog.
  ///
  /// In en, this message translates to:
  /// **'Catalog'**
  String get catalog;

  /// No description provided for @myLibrary.
  ///
  /// In en, this message translates to:
  /// **'My books'**
  String get myLibrary;

  /// No description provided for @searchBooks.
  ///
  /// In en, this message translates to:
  /// **'Search by title, author or ISBN'**
  String get searchBooks;

  /// No description provided for @ebooksOnly.
  ///
  /// In en, this message translates to:
  /// **'E-books only'**
  String get ebooksOnly;

  /// No description provided for @noBooks.
  ///
  /// In en, this message translates to:
  /// **'No books found'**
  String get noBooks;

  /// No description provided for @copiesAvailable.
  ///
  /// In en, this message translates to:
  /// **'{count} available'**
  String copiesAvailable(int count);

  /// No description provided for @allCopiesOut.
  ///
  /// In en, this message translates to:
  /// **'All copies on loan'**
  String get allCopiesOut;

  /// No description provided for @ebook.
  ///
  /// In en, this message translates to:
  /// **'E-book'**
  String get ebook;

  /// No description provided for @borrowedByMe.
  ///
  /// In en, this message translates to:
  /// **'Borrowed by you'**
  String get borrowedByMe;

  /// No description provided for @reservedByMe.
  ///
  /// In en, this message translates to:
  /// **'Reserved'**
  String get reservedByMe;

  /// No description provided for @readyForPickup.
  ///
  /// In en, this message translates to:
  /// **'Ready for pick-up'**
  String get readyForPickup;

  /// No description provided for @readOnline.
  ///
  /// In en, this message translates to:
  /// **'Read'**
  String get readOnline;

  /// No description provided for @reserveBook.
  ///
  /// In en, this message translates to:
  /// **'Reserve'**
  String get reserveBook;

  /// No description provided for @reservationReady.
  ///
  /// In en, this message translates to:
  /// **'The book is held for you at the library'**
  String get reservationReady;

  /// No description provided for @reservationWaiting.
  ///
  /// In en, this message translates to:
  /// **'Reserved — you are number {position} in the queue'**
  String reservationWaiting(int position);

  /// No description provided for @noLoans.
  ///
  /// In en, this message translates to:
  /// **'No loans or reservations'**
  String get noLoans;

  /// No description provided for @loansLimit.
  ///
  /// In en, this message translates to:
  /// **'On loan: {active} of {max}'**
  String loansLimit(int active, int max);

  /// No description provided for @myLoans.
  ///
  /// In en, this message translates to:
  /// **'My loans'**
  String get myLoans;

  /// No description provided for @myReservations.
  ///
  /// In en, this message translates to:
  /// **'My reservations'**
  String get myReservations;

  /// No description provided for @queuePosition.
  ///
  /// In en, this message translates to:
  /// **'Queue position: {position}'**
  String queuePosition(int position);

  /// No description provided for @cancelReservationQ.
  ///
  /// In en, this message translates to:
  /// **'Cancel the reservation?'**
  String get cancelReservationQ;

  /// No description provided for @loanOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue {days} d'**
  String loanOverdue(int days);

  /// No description provided for @loanDueSoon.
  ///
  /// In en, this message translates to:
  /// **'Due soon'**
  String get loanDueSoon;

  /// No description provided for @loanReturned.
  ///
  /// In en, this message translates to:
  /// **'Returned'**
  String get loanReturned;

  /// No description provided for @loanActive.
  ///
  /// In en, this message translates to:
  /// **'On loan'**
  String get loanActive;

  /// No description provided for @renew.
  ///
  /// In en, this message translates to:
  /// **'Renew'**
  String get renew;

  /// No description provided for @renewQ.
  ///
  /// In en, this message translates to:
  /// **'Renew \"{title}\"?'**
  String renewQ(String title);

  /// No description provided for @loanRenewed.
  ///
  /// In en, this message translates to:
  /// **'Loan renewed'**
  String get loanRenewed;

  /// No description provided for @requestLeave.
  ///
  /// In en, this message translates to:
  /// **'Request leave'**
  String get requestLeave;

  /// No description provided for @myLeaves.
  ///
  /// In en, this message translates to:
  /// **'My leave'**
  String get myLeaves;

  /// No description provided for @leaveRequests.
  ///
  /// In en, this message translates to:
  /// **'Leave requests'**
  String get leaveRequests;

  /// No description provided for @noLeaves.
  ///
  /// In en, this message translates to:
  /// **'No leave requests'**
  String get noLeaves;

  /// No description provided for @noPendingLeaves.
  ///
  /// In en, this message translates to:
  /// **'No pending requests'**
  String get noPendingLeaves;

  /// No description provided for @annualLeaveBalance.
  ///
  /// In en, this message translates to:
  /// **'Annual leave balance {year}'**
  String annualLeaveBalance(int year);

  /// No description provided for @leaveAllowance.
  ///
  /// In en, this message translates to:
  /// **'Allowance'**
  String get leaveAllowance;

  /// No description provided for @leaveUsed.
  ///
  /// In en, this message translates to:
  /// **'Used'**
  String get leaveUsed;

  /// No description provided for @leavePending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get leavePending;

  /// No description provided for @leaveAvailable.
  ///
  /// In en, this message translates to:
  /// **'Available: {days} days'**
  String leaveAvailable(int days);

  /// No description provided for @daysCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 day} other{{count} days}}'**
  String daysCount(int count);

  /// No description provided for @leaveKind.
  ///
  /// In en, this message translates to:
  /// **'{kind, select, annual{Annual} sick{Sick} emergency{Emergency} unpaid{Unpaid} other{{kind}}}'**
  String leaveKind(String kind);

  /// No description provided for @leaveStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, pending{Pending} approved{Approved} rejected{Rejected} cancelled{Cancelled} other{{status}}}'**
  String leaveStatus(String status);

  /// No description provided for @cancelLeaveQ.
  ///
  /// In en, this message translates to:
  /// **'Cancel this leave request?'**
  String get cancelLeaveQ;

  /// No description provided for @leaveSent.
  ///
  /// In en, this message translates to:
  /// **'Leave request sent'**
  String get leaveSent;

  /// No description provided for @approveLeaveQ.
  ///
  /// In en, this message translates to:
  /// **'Approve {name}\'s leave?'**
  String approveLeaveQ(String name);

  /// No description provided for @rejectionNote.
  ///
  /// In en, this message translates to:
  /// **'Reason for rejection'**
  String get rejectionNote;

  /// No description provided for @leaveApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get leaveApproved;

  /// No description provided for @leaveRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get leaveRejected;

  /// No description provided for @errLeaveInPast.
  ///
  /// In en, this message translates to:
  /// **'Planned leave cannot start in the past'**
  String get errLeaveInPast;

  /// No description provided for @errLeaveSpansYears.
  ///
  /// In en, this message translates to:
  /// **'Split leave crossing the new year into two requests'**
  String get errLeaveSpansYears;

  /// No description provided for @errInsufficientLeave.
  ///
  /// In en, this message translates to:
  /// **'Not enough annual leave left'**
  String get errInsufficientLeave;

  /// No description provided for @errOverlappingLeave.
  ///
  /// In en, this message translates to:
  /// **'You already have leave on these dates'**
  String get errOverlappingLeave;

  /// No description provided for @errCannotDecideOwn.
  ///
  /// In en, this message translates to:
  /// **'You cannot decide your own request'**
  String get errCannotDecideOwn;

  /// No description provided for @roomBooking.
  ///
  /// In en, this message translates to:
  /// **'Book a room / lab'**
  String get roomBooking;

  /// No description provided for @roomAvailability.
  ///
  /// In en, this message translates to:
  /// **'Availability'**
  String get roomAvailability;

  /// No description provided for @myBookings.
  ///
  /// In en, this message translates to:
  /// **'My bookings'**
  String get myBookings;

  /// No description provided for @allRooms.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get allRooms;

  /// No description provided for @roomKind.
  ///
  /// In en, this message translates to:
  /// **'{kind, select, classroom{Classroom} hall{Hall} lab{Lab} other{Other}}'**
  String roomKind(String kind);

  /// No description provided for @noRooms.
  ///
  /// In en, this message translates to:
  /// **'No rooms'**
  String get noRooms;

  /// No description provided for @capacityValue.
  ///
  /// In en, this message translates to:
  /// **'Capacity {count}'**
  String capacityValue(int count);

  /// No description provided for @freeAllDay.
  ///
  /// In en, this message translates to:
  /// **'Free all day'**
  String get freeAllDay;

  /// No description provided for @busySlots.
  ///
  /// In en, this message translates to:
  /// **'{count} busy slots'**
  String busySlots(int count);

  /// No description provided for @lessonLabel.
  ///
  /// In en, this message translates to:
  /// **'Lesson'**
  String get lessonLabel;

  /// No description provided for @bookThisRoom.
  ///
  /// In en, this message translates to:
  /// **'Book'**
  String get bookThisRoom;

  /// No description provided for @bookRoom.
  ///
  /// In en, this message translates to:
  /// **'Confirm booking'**
  String get bookRoom;

  /// No description provided for @startTime.
  ///
  /// In en, this message translates to:
  /// **'Start'**
  String get startTime;

  /// No description provided for @endTime.
  ///
  /// In en, this message translates to:
  /// **'End'**
  String get endTime;

  /// No description provided for @bookingPurpose.
  ///
  /// In en, this message translates to:
  /// **'Purpose'**
  String get bookingPurpose;

  /// No description provided for @bookingConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Booked'**
  String get bookingConfirmed;

  /// No description provided for @bookingPending.
  ///
  /// In en, this message translates to:
  /// **'Booking sent; waiting for approval'**
  String get bookingPending;

  /// No description provided for @bookingStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, pending{Pending} approved{Confirmed} rejected{Rejected} cancelled{Cancelled} other{{status}}}'**
  String bookingStatus(String status);

  /// No description provided for @noBookings.
  ///
  /// In en, this message translates to:
  /// **'No upcoming bookings'**
  String get noBookings;

  /// No description provided for @cancelBookingQ.
  ///
  /// In en, this message translates to:
  /// **'Cancel this booking?'**
  String get cancelBookingQ;

  /// No description provided for @longPressToCancel.
  ///
  /// In en, this message translates to:
  /// **'Long-press a booking to cancel it'**
  String get longPressToCancel;

  /// No description provided for @errEndTimeBeforeStart.
  ///
  /// In en, this message translates to:
  /// **'The end time must be after the start'**
  String get errEndTimeBeforeStart;

  /// No description provided for @errBookingConflict.
  ///
  /// In en, this message translates to:
  /// **'The room is already booked at this time'**
  String get errBookingConflict;

  /// No description provided for @errRoomInUseByTimetable.
  ///
  /// In en, this message translates to:
  /// **'A timetable lesson uses the room at this time'**
  String get errRoomInUseByTimetable;

  /// No description provided for @errMaxLoans.
  ///
  /// In en, this message translates to:
  /// **'You reached the maximum number of loans'**
  String get errMaxLoans;

  /// No description provided for @errHasOverdueLoans.
  ///
  /// In en, this message translates to:
  /// **'Return your overdue books first'**
  String get errHasOverdueLoans;

  /// No description provided for @errAlreadyBorrowed.
  ///
  /// In en, this message translates to:
  /// **'You already have this book'**
  String get errAlreadyBorrowed;

  /// No description provided for @errAlreadyReserved.
  ///
  /// In en, this message translates to:
  /// **'You already reserved this book'**
  String get errAlreadyReserved;

  /// No description provided for @errNoCopies.
  ///
  /// In en, this message translates to:
  /// **'No copies available'**
  String get errNoCopies;

  /// No description provided for @errBookReserved.
  ///
  /// In en, this message translates to:
  /// **'Other readers are waiting for this book'**
  String get errBookReserved;

  /// No description provided for @errMaxRenewals.
  ///
  /// In en, this message translates to:
  /// **'A loan can be renewed twice'**
  String get errMaxRenewals;

  /// No description provided for @errLoanOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue books can only be renewed at the library'**
  String get errLoanOverdue;

  /// No description provided for @errDigitalOnly.
  ///
  /// In en, this message translates to:
  /// **'This book is available online only'**
  String get errDigitalOnly;

  /// No description provided for @errNoDigitalCopy.
  ///
  /// In en, this message translates to:
  /// **'This book has no digital copy'**
  String get errNoDigitalCopy;

  /// No description provided for @signupWithPhone.
  ///
  /// In en, this message translates to:
  /// **'Sign up with your mobile number'**
  String get signupWithPhone;

  /// No description provided for @signupWithPhoneHint.
  ///
  /// In en, this message translates to:
  /// **'No Google needed: your mobile number and a password'**
  String get signupWithPhoneHint;

  /// No description provided for @whoAreYouPhoneHint.
  ///
  /// In en, this message translates to:
  /// **'Choose what describes you, then fill in your details and mobile number.'**
  String get whoAreYouPhoneHint;

  /// No description provided for @useGoogleInstead.
  ///
  /// In en, this message translates to:
  /// **'Or continue with Google'**
  String get useGoogleInstead;

  /// No description provided for @accountSection.
  ///
  /// In en, this message translates to:
  /// **'Your account'**
  String get accountSection;

  /// No description provided for @accountSectionHint.
  ///
  /// In en, this message translates to:
  /// **'Once your request is approved you sign in with this number and password.'**
  String get accountSectionHint;

  /// No description provided for @mobileNumber.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get mobileNumber;

  /// No description provided for @phoneHelper.
  ///
  /// In en, this message translates to:
  /// **'e.g. +963912345678 or 0912345678 (Syria +963 is added automatically)'**
  String get phoneHelper;

  /// No description provided for @phoneRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter your mobile number'**
  String get phoneRequired;

  /// No description provided for @resendCode.
  ///
  /// In en, this message translates to:
  /// **'Send the code again'**
  String get resendCode;

  /// No description provided for @codeNotSent.
  ///
  /// In en, this message translates to:
  /// **'Send the code to your mobile first'**
  String get codeNotSent;

  /// No description provided for @codeInvalidFormat.
  ///
  /// In en, this message translates to:
  /// **'Enter the 6-digit code'**
  String get codeInvalidFormat;

  /// No description provided for @emailInvalid.
  ///
  /// In en, this message translates to:
  /// **'The email address is not valid'**
  String get emailInvalid;

  /// No description provided for @proofSection.
  ///
  /// In en, this message translates to:
  /// **'Prove who you are'**
  String get proofSection;

  /// No description provided for @proofSectionHint.
  ///
  /// In en, this message translates to:
  /// **'These details help the administration check your request quickly. After sending it you can upload photos of your documents.'**
  String get proofSectionHint;

  /// No description provided for @licenseNo.
  ///
  /// In en, this message translates to:
  /// **'School / university licence number'**
  String get licenseNo;

  /// No description provided for @employeeNo.
  ///
  /// In en, this message translates to:
  /// **'Employee number'**
  String get employeeNo;

  /// No description provided for @jobTitle.
  ///
  /// In en, this message translates to:
  /// **'Job title'**
  String get jobTitle;

  /// No description provided for @nationalId.
  ///
  /// In en, this message translates to:
  /// **'National ID number'**
  String get nationalId;

  /// No description provided for @proofNote.
  ///
  /// In en, this message translates to:
  /// **'Note for the administration'**
  String get proofNote;

  /// No description provided for @proofTooLong.
  ///
  /// In en, this message translates to:
  /// **'This text is too long'**
  String get proofTooLong;

  /// No description provided for @proofUploadTitle.
  ///
  /// In en, this message translates to:
  /// **'Documents that prove who you are'**
  String get proofUploadTitle;

  /// No description provided for @proofUploadIntro.
  ///
  /// In en, this message translates to:
  /// **'Upload photos or PDFs of your documents. It is optional, but it makes the approval much faster.'**
  String get proofUploadIntro;

  /// No description provided for @proofDeadline.
  ///
  /// In en, this message translates to:
  /// **'You can upload until {time}'**
  String proofDeadline(String time);

  /// No description provided for @proofKindName.
  ///
  /// In en, this message translates to:
  /// **'{kind, select, id_card{ID card} certificate{Degree / certificate} license{School or university licence} appointment_letter{Appointment letter or contract} student_card{Student card} family_book{Family booklet} other{Other document}}'**
  String proofKindName(String kind);

  /// No description provided for @proofAdd.
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get proofAdd;

  /// No description provided for @proofUploadedTitle.
  ///
  /// In en, this message translates to:
  /// **'Uploaded documents ({count})'**
  String proofUploadedTitle(int count);

  /// No description provided for @proofUploadedOk.
  ///
  /// In en, this message translates to:
  /// **'Document uploaded'**
  String get proofUploadedOk;

  /// No description provided for @proofDone.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get proofDone;

  /// No description provided for @proofLater.
  ///
  /// In en, this message translates to:
  /// **'Later'**
  String get proofLater;

  /// No description provided for @proofClosed.
  ///
  /// In en, this message translates to:
  /// **'Documents can no longer be uploaded for this request. The administration may contact you for them.'**
  String get proofClosed;

  /// No description provided for @proofLimitReached.
  ///
  /// In en, this message translates to:
  /// **'You reached the limit (10 documents).'**
  String get proofLimitReached;

  /// No description provided for @uploadProofButton.
  ///
  /// In en, this message translates to:
  /// **'Upload proof documents'**
  String get uploadProofButton;

  /// No description provided for @pendingLoginWithPhone.
  ///
  /// In en, this message translates to:
  /// **'Once approved, sign in with {phone} and the password you chose.'**
  String pendingLoginWithPhone(String phone);

  /// No description provided for @pendingInstitutionReviews.
  ///
  /// In en, this message translates to:
  /// **'The administration of {name} will review your request.'**
  String pendingInstitutionReviews(String name);

  /// No description provided for @errProofExpired.
  ///
  /// In en, this message translates to:
  /// **'The time to upload documents is over (2 hours after signing up).'**
  String get errProofExpired;

  /// No description provided for @errProofFileType.
  ///
  /// In en, this message translates to:
  /// **'Photos or PDF files only'**
  String get errProofFileType;

  /// No description provided for @errTooManyFiles.
  ///
  /// In en, this message translates to:
  /// **'Too many files: 5 at a time and 10 per request.'**
  String get errTooManyFiles;

  /// No description provided for @errRequestNotPending.
  ///
  /// In en, this message translates to:
  /// **'Your request was already decided; documents can no longer be added.'**
  String get errRequestNotPending;

  /// No description provided for @ownNavHome.
  ///
  /// In en, this message translates to:
  /// **'My dashboard'**
  String get ownNavHome;

  /// No description provided for @ownNavApplications.
  ///
  /// In en, this message translates to:
  /// **'Applications'**
  String get ownNavApplications;

  /// No description provided for @ownNavTeachers.
  ///
  /// In en, this message translates to:
  /// **'Teachers'**
  String get ownNavTeachers;

  /// No description provided for @ownNavInstitutions.
  ///
  /// In en, this message translates to:
  /// **'Institutions'**
  String get ownNavInstitutions;

  /// No description provided for @ownStat.
  ///
  /// In en, this message translates to:
  /// **'{key, select, pending_applications{New institution applications} schools{Schools} universities{Universities} teachers{Teachers} students{Students} parents{Parents} active_today{Active today} active_7d{Active in 7 days} pending_users{Accounts awaiting approval} suspended_institutions{Suspended institutions} revenue_this_month{Revenue this month} revenue_total{Total revenue} active_subscriptions{Active subscriptions} subscriptions_ending_30d{Subscriptions ending in 30 days} open_errors{Open errors} other{{key}}}'**
  String ownStat(String key);

  /// No description provided for @ownPendingBanner.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 new institution application is waiting for you} other{{count} new institution applications are waiting for you}}'**
  String ownPendingBanner(int count);

  /// No description provided for @ownReviewNow.
  ///
  /// In en, this message translates to:
  /// **'Review now'**
  String get ownReviewNow;

  /// No description provided for @ownGrowth.
  ///
  /// In en, this message translates to:
  /// **'New users, last 12 months'**
  String get ownGrowth;

  /// No description provided for @ownTopInstitutions.
  ///
  /// In en, this message translates to:
  /// **'Most active institutions'**
  String get ownTopInstitutions;

  /// No description provided for @ownRecentActivity.
  ///
  /// In en, this message translates to:
  /// **'Recent activity'**
  String get ownRecentActivity;

  /// No description provided for @ownInstitutionCounts.
  ///
  /// In en, this message translates to:
  /// **'{students} students • {teachers} teachers • {active} active this week'**
  String ownInstitutionCounts(int students, int teachers, int active);

  /// No description provided for @ownNoApplications.
  ///
  /// In en, this message translates to:
  /// **'No new applications'**
  String get ownNoApplications;

  /// No description provided for @ownApplicant.
  ///
  /// In en, this message translates to:
  /// **'Applicant'**
  String get ownApplicant;

  /// No description provided for @ownInstitutionData.
  ///
  /// In en, this message translates to:
  /// **'Institution details'**
  String get ownInstitutionData;

  /// No description provided for @ownTypedProof.
  ///
  /// In en, this message translates to:
  /// **'Written proof'**
  String get ownTypedProof;

  /// No description provided for @ownNoTypedProof.
  ///
  /// In en, this message translates to:
  /// **'The applicant wrote no proof'**
  String get ownNoTypedProof;

  /// No description provided for @ownDocuments.
  ///
  /// In en, this message translates to:
  /// **'Uploaded documents'**
  String get ownDocuments;

  /// No description provided for @ownNoDocuments.
  ///
  /// In en, this message translates to:
  /// **'The applicant uploaded no documents. Verify them another way before approving.'**
  String get ownNoDocuments;

  /// No description provided for @ownLinksValid.
  ///
  /// In en, this message translates to:
  /// **'Document links are valid for 5 minutes — tap “Refresh” if they expired.'**
  String get ownLinksValid;

  /// No description provided for @ownRefresh.
  ///
  /// In en, this message translates to:
  /// **'Refresh'**
  String get ownRefresh;

  /// No description provided for @ownApprove.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get ownApprove;

  /// No description provided for @ownReject.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get ownReject;

  /// No description provided for @ownApproveTitle.
  ///
  /// In en, this message translates to:
  /// **'Approve the application'**
  String get ownApproveTitle;

  /// No description provided for @ownApproveInfo.
  ///
  /// In en, this message translates to:
  /// **'The institution and its principal\'s account will be activated, and they get a notification with the institution code.'**
  String get ownApproveInfo;

  /// No description provided for @ownCode.
  ///
  /// In en, this message translates to:
  /// **'Institution code'**
  String get ownCode;

  /// No description provided for @ownCodeHint.
  ///
  /// In en, this message translates to:
  /// **'Lowercase letters, digits and dashes (2–40)'**
  String get ownCodeHint;

  /// No description provided for @ownCodeInvalid.
  ///
  /// In en, this message translates to:
  /// **'Invalid code'**
  String get ownCodeInvalid;

  /// No description provided for @ownCodeTaken.
  ///
  /// In en, this message translates to:
  /// **'This code is used by another institution'**
  String get ownCodeTaken;

  /// No description provided for @ownApproveNote.
  ///
  /// In en, this message translates to:
  /// **'Note (optional)'**
  String get ownApproveNote;

  /// No description provided for @ownApproved.
  ///
  /// In en, this message translates to:
  /// **'{name} approved — code: {code}'**
  String ownApproved(String name, String code);

  /// No description provided for @ownRejectTitle.
  ///
  /// In en, this message translates to:
  /// **'Reject the application'**
  String get ownRejectTitle;

  /// No description provided for @ownRejectReason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get ownRejectReason;

  /// No description provided for @ownRejectTooShort.
  ///
  /// In en, this message translates to:
  /// **'Write a reason of at least 3 characters'**
  String get ownRejectTooShort;

  /// No description provided for @ownRejected.
  ///
  /// In en, this message translates to:
  /// **'{name} was rejected'**
  String ownRejected(String name);

  /// No description provided for @ownAlreadyDecided.
  ///
  /// In en, this message translates to:
  /// **'This application was already decided'**
  String get ownAlreadyDecided;

  /// No description provided for @ownNotFound.
  ///
  /// In en, this message translates to:
  /// **'Application not found'**
  String get ownNotFound;

  /// No description provided for @ownAppliedAt.
  ///
  /// In en, this message translates to:
  /// **'Applied on'**
  String get ownAppliedAt;

  /// No description provided for @ownMethod.
  ///
  /// In en, this message translates to:
  /// **'{method, select, google{Google account} phone{Phone number} other{{method}}}'**
  String ownMethod(String method);

  /// No description provided for @ownSignupMethod.
  ///
  /// In en, this message translates to:
  /// **'Sign-up method'**
  String get ownSignupMethod;

  /// No description provided for @ownPhoneVerified.
  ///
  /// In en, this message translates to:
  /// **'verified'**
  String get ownPhoneVerified;

  /// No description provided for @ownPhoneUnverified.
  ///
  /// In en, this message translates to:
  /// **'not verified'**
  String get ownPhoneUnverified;

  /// No description provided for @ownName.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get ownName;

  /// No description provided for @ownPhone.
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get ownPhone;

  /// No description provided for @ownEmail.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get ownEmail;

  /// No description provided for @ownType.
  ///
  /// In en, this message translates to:
  /// **'Type'**
  String get ownType;

  /// No description provided for @ownPlace.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get ownPlace;

  /// No description provided for @ownAddress.
  ///
  /// In en, this message translates to:
  /// **'Address'**
  String get ownAddress;

  /// No description provided for @ownInstStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, pending{Awaiting approval} rejected{Rejected} active{Active} suspended{Suspended} other{{status}}}'**
  String ownInstStatus(String status);

  /// No description provided for @ownSubscription.
  ///
  /// In en, this message translates to:
  /// **'{status, select, trial{Trial} active{Subscribed} past_due{Payment overdue} suspended{Subscription suspended} expired{Subscription expired} other{{status}}}'**
  String ownSubscription(String status);

  /// No description provided for @ownDecisionNote.
  ///
  /// In en, this message translates to:
  /// **'Decision note'**
  String get ownDecisionNote;

  /// No description provided for @ownUserStatus.
  ///
  /// In en, this message translates to:
  /// **'{status, select, active{Active} pending{Awaiting approval} suspended{Suspended} other{{status}}}'**
  String ownUserStatus(String status);

  /// No description provided for @ownAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get ownAll;

  /// No description provided for @ownSchoolsFilter.
  ///
  /// In en, this message translates to:
  /// **'Schools'**
  String get ownSchoolsFilter;

  /// No description provided for @ownUniversitiesFilter.
  ///
  /// In en, this message translates to:
  /// **'Universities'**
  String get ownUniversitiesFilter;

  /// No description provided for @ownSearchTeachers.
  ///
  /// In en, this message translates to:
  /// **'Search by name, email, phone, subject or institution'**
  String get ownSearchTeachers;

  /// No description provided for @ownSearchInstitutions.
  ///
  /// In en, this message translates to:
  /// **'Search by name or code'**
  String get ownSearchInstitutions;

  /// No description provided for @ownShowing.
  ///
  /// In en, this message translates to:
  /// **'{shown} of {total}'**
  String ownShowing(int shown, int total);

  /// No description provided for @ownNoTeachers.
  ///
  /// In en, this message translates to:
  /// **'No teachers'**
  String get ownNoTeachers;

  /// No description provided for @ownNoInstitutions.
  ///
  /// In en, this message translates to:
  /// **'No institutions'**
  String get ownNoInstitutions;

  /// No description provided for @ownTeacherSummary.
  ///
  /// In en, this message translates to:
  /// **'{key, select, total{Teachers} professors{Professors} active{Active} pending{Awaiting approval} active_7d{Active in 7 days} other{{key}}}'**
  String ownTeacherSummary(String key);

  /// No description provided for @ownWork.
  ///
  /// In en, this message translates to:
  /// **'{key, select, weekly_periods{Weekly periods} sections_count{Sections} homework_30d{Homework, 30 days} absences_90d{Absences, 90 days} covers_90d{Covers, 90 days} homework_total{Homework} exams_total{Exams} grades_entered{Grades entered} attendance_records{Attendance records} ungraded_submissions{Submissions to grade} absence_requests_decided{Absence requests decided} other{{key}}}'**
  String ownWork(String key);

  /// No description provided for @ownLastActive.
  ///
  /// In en, this message translates to:
  /// **'Last active'**
  String get ownLastActive;

  /// No description provided for @ownLastLogin.
  ///
  /// In en, this message translates to:
  /// **'Last sign-in'**
  String get ownLastLogin;

  /// No description provided for @ownRegistered.
  ///
  /// In en, this message translates to:
  /// **'Registered'**
  String get ownRegistered;

  /// No description provided for @ownNever.
  ///
  /// In en, this message translates to:
  /// **'Never'**
  String get ownNever;

  /// No description provided for @ownSpecialization.
  ///
  /// In en, this message translates to:
  /// **'Specialization'**
  String get ownSpecialization;

  /// No description provided for @ownMaxWeek.
  ///
  /// In en, this message translates to:
  /// **'Max periods per week'**
  String get ownMaxWeek;

  /// No description provided for @ownWorkDays.
  ///
  /// In en, this message translates to:
  /// **'Work days'**
  String get ownWorkDays;

  /// No description provided for @ownAllDays.
  ///
  /// In en, this message translates to:
  /// **'Every day'**
  String get ownAllDays;

  /// No description provided for @ownProfile.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get ownProfile;

  /// No description provided for @ownTeaching.
  ///
  /// In en, this message translates to:
  /// **'Subjects and sections'**
  String get ownTeaching;

  /// No description provided for @ownTeachingLine.
  ///
  /// In en, this message translates to:
  /// **'{ppw} periods/week • homework {hw} • exams {exams}'**
  String ownTeachingLine(String ppw, String hw, String exams);

  /// No description provided for @ownTimetable.
  ///
  /// In en, this message translates to:
  /// **'Weekly timetable'**
  String get ownTimetable;

  /// No description provided for @ownPeriodN.
  ///
  /// In en, this message translates to:
  /// **'Period {n}'**
  String ownPeriodN(String n);

  /// No description provided for @ownBlocked.
  ///
  /// In en, this message translates to:
  /// **'Unavailable'**
  String get ownBlocked;

  /// No description provided for @ownAbsences.
  ///
  /// In en, this message translates to:
  /// **'Absences'**
  String get ownAbsences;

  /// No description provided for @ownCovered.
  ///
  /// In en, this message translates to:
  /// **'{covered} of {lessons} covered'**
  String ownCovered(int covered, int lessons);

  /// No description provided for @ownCovers.
  ///
  /// In en, this message translates to:
  /// **'Covers'**
  String get ownCovers;

  /// No description provided for @ownInsteadOf.
  ///
  /// In en, this message translates to:
  /// **'Instead of {name}'**
  String ownInsteadOf(String name);

  /// No description provided for @ownLeaves.
  ///
  /// In en, this message translates to:
  /// **'Leaves'**
  String get ownLeaves;

  /// No description provided for @ownActivity.
  ///
  /// In en, this message translates to:
  /// **'Recent activity'**
  String get ownActivity;

  /// No description provided for @ownNothing.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get ownNothing;

  /// No description provided for @ownInstitutionTeachers.
  ///
  /// In en, this message translates to:
  /// **'Teachers of this institution'**
  String get ownInstitutionTeachers;

  /// No description provided for @ownOpenApplication.
  ///
  /// In en, this message translates to:
  /// **'Review the application'**
  String get ownOpenApplication;

  /// No description provided for @ownWebHint.
  ///
  /// In en, this message translates to:
  /// **'Subscriptions, plans, the audit log and the rest are in the web dashboard.'**
  String get ownWebHint;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en', 'tr'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
    case 'tr':
      return AppLocalizationsTr();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
