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
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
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
  /// **'{type, select, assignment_created{New homework} assignment_updated{Homework changed} assignment_due_soon{Homework due soon} assignment_graded{Homework graded} submission_received{Submission received} timetable_changed{Timetable changes} announcement{Announcements} absence_recorded{Absence recorded} absence_request_submitted{New absence requests} absence_request_decided{Absence request decisions} absence_request_reopened{Absence request reopened} absence_request_cancelled{Absence request cancelled} absence_approved_info{Approved absences} exam_scheduled{Exams scheduled} exam_results{Exam results} exam_needs_grading{Exams to grade} grade_published{New grades} message{Messages} admin_message{Messages from administration} message_reported{Reported messages} registration_pending{Registrations to approve} account_approved{Account approved} parent_link_verified{Child link verified} certificate_issued{Certificates} other{{type}}}'**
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
