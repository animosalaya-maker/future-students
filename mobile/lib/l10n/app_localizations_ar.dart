// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get appTitle => 'طلاب المستقبل';

  @override
  String get loginWithGoogle => 'الدخول بحساب Google';

  @override
  String get orDivider => 'أو';

  @override
  String get errGoogleUnavailable =>
      'الدخول بحساب Google غير متاح على هذا الجهاز';

  @override
  String get errNoAccount =>
      'لا يوجد حساب مرتبط بحساب Google هذا. اطلب من مؤسستك إنشاء حساب.';

  @override
  String get ok => 'حسناً';

  @override
  String get cancel => 'إلغاء';

  @override
  String get save => 'حفظ';

  @override
  String get submit => 'إرسال';

  @override
  String get retry => 'إعادة المحاولة';

  @override
  String get close => 'إغلاق';

  @override
  String get send => 'إرسال';

  @override
  String get remove => 'إزالة';

  @override
  String get confirm => 'تأكيد';

  @override
  String get yes => 'نعم';

  @override
  String get no => 'لا';

  @override
  String get optional => 'اختياري';

  @override
  String get fieldRequired => 'هذا الحقل مطلوب';

  @override
  String get loading => 'جارٍ التحميل…';

  @override
  String get emptyList => 'لا يوجد شيء بعد';

  @override
  String get offlineCached => 'لا يوجد اتصال — تُعرض آخر بيانات محفوظة';

  @override
  String lastUpdated(String time) {
    return 'آخر تحديث $time';
  }

  @override
  String get openFile => 'فتح';

  @override
  String get attachments => 'المرفقات';

  @override
  String get addAttachment => 'إضافة مرفق';

  @override
  String get takePhoto => 'الكاميرا';

  @override
  String get fromGallery => 'المعرض';

  @override
  String get pdfFile => 'ملف PDF';

  @override
  String get date => 'التاريخ';

  @override
  String get today => 'اليوم';

  @override
  String get details => 'التفاصيل';

  @override
  String get status => 'الحالة';

  @override
  String get note => 'ملاحظة';

  @override
  String get score => 'الدرجة';

  @override
  String get feedback => 'ملاحظات المعلم';

  @override
  String get title => 'العنوان';

  @override
  String get description => 'الوصف';

  @override
  String get instructions => 'التعليمات';

  @override
  String get teacherLabel => 'المعلم';

  @override
  String get roomLabel => 'القاعة';

  @override
  String get subjectLabel => 'المادة';

  @override
  String get classLabel => 'الصف';

  @override
  String get studentLabel => 'الطالب';

  @override
  String get institutionLabel => 'المؤسسة';

  @override
  String periodNo(int no) {
    return 'الحصة $no';
  }

  @override
  String outOf(String score, String max) {
    return '$score / $max';
  }

  @override
  String percentValue(String value) {
    return '$value٪';
  }

  @override
  String get webDashboardHint =>
      'للإدارة الكاملة استخدم لوحة التحكم على الويب من الحاسوب.';

  @override
  String get loginTitle => 'تسجيل الدخول';

  @override
  String get identifierLabel => 'البريد الإلكتروني أو رقم الهاتف';

  @override
  String get identifierHint => 'name@example.com أو ‎+963912345678';

  @override
  String get passwordLabel => 'كلمة المرور';

  @override
  String get loginButton => 'دخول';

  @override
  String get loginWithSms => 'الدخول برمز عبر الرسائل القصيرة';

  @override
  String get loginWithPassword => 'الدخول بكلمة المرور';

  @override
  String get phoneLabel => 'رقم الهاتف';

  @override
  String get phoneHint => '‎+963912345678';

  @override
  String get phoneInvalid => 'أدخل الرقم بالصيغة الدولية، مثل ‎+963912345678';

  @override
  String get sendCode => 'إرسال الرمز';

  @override
  String get codeLabel => 'الرمز المكوّن من 6 أرقام';

  @override
  String get verifyCode => 'تحقق وادخل';

  @override
  String codeSent(String phone) {
    return 'أرسلنا رمزاً إلى $phone';
  }

  @override
  String devCode(String code) {
    return 'رمز التطوير: $code';
  }

  @override
  String get changeNumber => 'تغيير الرقم';

  @override
  String get chooseInstitution => 'اختر مدرستك أو جامعتك';

  @override
  String get chooseInstitutionHint => 'لديك حساب في أكثر من مؤسسة.';

  @override
  String get noAccount => 'ليس لديك حساب؟';

  @override
  String get registerLink => 'إنشاء حساب';

  @override
  String get registerTitle => 'إنشاء حساب';

  @override
  String get registerInfo =>
      'تحصل على رمز المؤسسة من مدرستك أو جامعتك. بعد التسجيل يجب أن توافق الإدارة على حسابك قبل أن تتمكن من الدخول.';

  @override
  String get institutionCode => 'رمز المؤسسة';

  @override
  String get roleLabel => 'أنا';

  @override
  String get fullName => 'الاسم الكامل';

  @override
  String get email => 'البريد الإلكتروني';

  @override
  String get phone => 'الهاتف';

  @override
  String get studentNo => 'رقم الطالب';

  @override
  String get confirmPassword => 'تأكيد كلمة المرور';

  @override
  String get passwordsDontMatch => 'كلمتا المرور غير متطابقتين';

  @override
  String get passwordRules => '8 أحرف على الأقل وتحتوي على حروف وأرقام';

  @override
  String get emailOrPhoneRequired => 'أدخل البريد الإلكتروني أو رقم الهاتف';

  @override
  String get registerSubmit => 'تسجيل';

  @override
  String get registrationPendingTitle => 'تم استلام طلب التسجيل';

  @override
  String get registrationPendingBody =>
      'حسابك بانتظار موافقة الإدارة. ستتمكن من الدخول بعد الموافقة عليه.';

  @override
  String get backToLogin => 'العودة لتسجيل الدخول';

  @override
  String get changePassword => 'تغيير كلمة المرور';

  @override
  String get mustChangePassword =>
      'حفاظاً على أمانك، اختر كلمة مرور جديدة قبل المتابعة.';

  @override
  String get currentPassword => 'كلمة المرور الحالية';

  @override
  String get newPassword => 'كلمة المرور الجديدة';

  @override
  String get passwordChanged => 'تم تغيير كلمة المرور';

  @override
  String get logout => 'تسجيل الخروج';

  @override
  String get logoutConfirm => 'تسجيل الخروج من هذا الجهاز؟';

  @override
  String roleName(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'student': 'طالب',
      'parent': 'ولي أمر',
      'teacher': 'معلم',
      'professor': 'دكتور',
      'school_principal': 'مدير المدرسة',
      'university_president': 'رئيس الجامعة',
      'vice_principal': 'الوكيل',
      'supervisor': 'مشرف',
      'staff': 'موظف',
      'super_admin': 'مدير المنصة',
      'other': 'مستخدم',
    });
    return '$_temp0';
  }

  @override
  String get navHome => 'الرئيسية';

  @override
  String get navHomework => 'الوظائف';

  @override
  String get navTimetable => 'الجدول';

  @override
  String get navAbsence => 'الغياب';

  @override
  String get navMessages => 'الرسائل';

  @override
  String get navMore => 'المزيد';

  @override
  String get navClasses => 'صفوفي';

  @override
  String get navReviews => 'الطلبات';

  @override
  String get navOverview => 'نظرة عامة';

  @override
  String hello(String name) {
    return 'مرحباً، $name';
  }

  @override
  String get todaySchedule => 'جدول اليوم';

  @override
  String get noPeriods => 'لا توجد حصص في هذا اليوم';

  @override
  String get notifications => 'الإشعارات';

  @override
  String get noNotifications => 'لا توجد إشعارات';

  @override
  String get loadMore => 'تحميل المزيد';

  @override
  String get markAllRead => 'تعليم الكل كمقروء';

  @override
  String unreadCount(int count) {
    return '$count غير مقروء';
  }

  @override
  String get myChildren => 'أبنائي';

  @override
  String get selectChild => 'اختر الابن';

  @override
  String get noChildren =>
      'لا يوجد أبناء مرتبطون بحسابك بعد. اطلب من المدرسة توثيق الربط.';

  @override
  String get homework => 'الوظائف';

  @override
  String get noHomework => 'لا توجد وظائف';

  @override
  String dueOn(String date) {
    return 'التسليم $date';
  }

  @override
  String get overdue => 'متأخرة';

  @override
  String submissionStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'submitted': 'تم التسليم',
      'late': 'سُلّمت متأخرة',
      'graded': 'تم التصحيح',
      'none': 'لم تُسلّم',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get mySubmission => 'تسليمي';

  @override
  String get yourAnswer => 'إجابتك';

  @override
  String get answerHint => 'اكتب إجابتك هنا';

  @override
  String get addPhoto => 'إضافة صورة';

  @override
  String get addPdf => 'إضافة PDF';

  @override
  String get submitHomework => 'تسليم الوظيفة';

  @override
  String get resubmit => 'إعادة التسليم';

  @override
  String get uploading => 'جارٍ رفع الملفات…';

  @override
  String get submitting => 'جارٍ الإرسال…';

  @override
  String get homeworkSubmitted => 'تم تسليم الوظيفة';

  @override
  String get needAnswerOrFile => 'اكتب إجابة أو أرفق ملفاً';

  @override
  String get maxScoreLabel => 'الدرجة العظمى';

  @override
  String get newHomework => 'وظيفة جديدة';

  @override
  String get classAndSubject => 'الصف والمادة';

  @override
  String get dueDateTime => 'موعد التسليم';

  @override
  String get publish => 'نشر';

  @override
  String get homeworkCreated => 'تم نشر الوظيفة وإرسالها للطلاب وأولياء الأمور';

  @override
  String get submissions => 'التسليمات';

  @override
  String submittedCount(int n, int total) {
    return 'سلّم $n من $total';
  }

  @override
  String get submittedSection => 'سلّموا';

  @override
  String get notSubmittedSection => 'لم يسلّموا';

  @override
  String get gradeAction => 'تصحيح';

  @override
  String get gradeSubmission => 'تصحيح التسليم';

  @override
  String scoreInvalid(String max) {
    return 'أدخل رقماً بين 0 و $max';
  }

  @override
  String get graded => 'تم حفظ الدرجة';

  @override
  String get noAssignedClasses => 'لم يتم إسنادك إلى أي صف بعد';

  @override
  String get timetable => 'الجدول الدراسي';

  @override
  String get grades => 'الدرجات';

  @override
  String get overall => 'المعدل العام';

  @override
  String get noGrades => 'لا توجد درجات بعد';

  @override
  String get certificates => 'الشهادات';

  @override
  String get attendance => 'الحضور';

  @override
  String attStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'present': 'حاضر',
      'absent': 'غائب',
      'late': 'متأخر',
      'excused': 'غياب بعذر',
      'unexcused': 'غياب بدون عذر',
      'excused_approved': 'غياب معتمد',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get noAttendance => 'لا توجد سجلات حضور';

  @override
  String get takeAttendance => 'تسجيل الحضور';

  @override
  String get selectClass => 'اختر الصف';

  @override
  String get wholeDay => 'اليوم كاملاً';

  @override
  String get allPresent => 'الكل حاضر';

  @override
  String get saveAttendance => 'حفظ الحضور';

  @override
  String get attendanceSaved => 'تم حفظ الحضور';

  @override
  String get lockedApproved => 'غياب معتمد — لا يمكن تغييره';

  @override
  String get pendingRequestBadge => 'طلب غياب قيد المراجعة';

  @override
  String get attendanceHint =>
      'الجميع حاضر افتراضياً. اضغط على الطالب لتسجيل الاستثناء.';

  @override
  String get absenceRequests => 'طلبات الغياب';

  @override
  String get newAbsenceRequest => 'طلب غياب جديد';

  @override
  String get emergencyAbsence => 'غياب طارئ اليوم';

  @override
  String get emergencyTitle => 'غياب طارئ (اليوم)';

  @override
  String get emergencyExplanation =>
      'استخدم هذا فقط لغياب مفاجئ اليوم. يُسجَّل كطلب طارئ وليس كطلب مسبق، وتقرر المدرسة بشأنه.';

  @override
  String advanceExplanation(int days, String date) {
    return 'يجب إرسال الطلب المسبق قبل الغياب بـ $days يوم على الأقل. أقرب تاريخ يمكنك اختياره هو $date.';
  }

  @override
  String get absenceDate => 'تاريخ الغياب';

  @override
  String get chooseDate => 'اختر التاريخ';

  @override
  String get reasonLabel => 'السبب';

  @override
  String reasonName(String reason) {
    String _temp0 = intl.Intl.selectLogic(reason, {
      'illness': 'مرض',
      'doctor_visit': 'مراجعة طبيب',
      'family': 'ظرف عائلي',
      'travel': 'سفر',
      'official_appointment': 'موعد رسمي',
      'personal': 'ظرف شخصي',
      'other': 'سبب آخر',
    });
    return '$_temp0';
  }

  @override
  String get explanationLabel => 'شرح مفصل';

  @override
  String get explanationHint => 'اشرح سبب الغياب';

  @override
  String get documentRequiredHint =>
      'يجب إرفاق مستند داعم (مثل تقرير طبي) لهذا السبب.';

  @override
  String get documentOptionalHint =>
      'يمكنك إرفاق صورة أو تقرير طبي (لا يطّلع عليه إلا المسؤولون في المدرسة).';

  @override
  String get scopeLabel => 'الغياب عن';

  @override
  String get fullDay => 'اليوم كاملاً';

  @override
  String get specificLecture => 'محاضرة محددة';

  @override
  String get chooseLecture => 'اختر المحاضرة';

  @override
  String get noLecturesOnDate => 'لا توجد محاضرات في هذا التاريخ';

  @override
  String lectureLabel(String subject, String time) {
    return '$subject • $time';
  }

  @override
  String get saveDraft => 'حفظ كمسودة';

  @override
  String get submitRequest => 'إرسال الطلب';

  @override
  String get requestSubmitted => 'تم إرسال الطلب. سيصلك إشعار بالقرار.';

  @override
  String get draftSaved => 'تم حفظ المسودة';

  @override
  String get keptOnDevice =>
      'تعذّر الإرسال. طلبك محفوظ على هذا الجهاز — أعد المحاولة عند توفر الاتصال.';

  @override
  String get restoredDraft => 'استعدنا الطلب الذي لم يُرسل بعد.';

  @override
  String get discardDraft => 'تجاهل';

  @override
  String absStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'draft': 'مسودة',
      'submitting': 'جارٍ الإرسال…',
      'pending': 'قيد المراجعة',
      'approved': 'مقبول',
      'rejected': 'مرفوض',
      'cancelled': 'ملغى',
      'needs_admin_review': 'بانتظار مراجعة الإدارة',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get emergencyBadge => 'طارئ';

  @override
  String get decisionNote => 'ملاحظة القرار';

  @override
  String get history => 'السجل';

  @override
  String eventAction(String action) {
    String _temp0 = intl.Intl.selectLogic(action, {
      'draft_saved': 'حُفظت المسودة',
      'submitted': 'أُرسل',
      'approved': 'قُبل',
      'rejected': 'رُفض',
      'cancelled': 'أُلغي',
      'reopened': 'أُعيد فتحه للمراجعة',
      'other': '$action',
    });
    return '$_temp0';
  }

  @override
  String get cancelRequest => 'إلغاء الطلب';

  @override
  String get cancelRequestConfirm => 'هل تريد إلغاء طلب الغياب هذا؟';

  @override
  String get requestCancelled => 'تم إلغاء الطلب';

  @override
  String get sendDraft => 'إرسال هذه المسودة';

  @override
  String get noRequests => 'لا توجد طلبات غياب';

  @override
  String get studentsCannotSubmit =>
      'في مؤسستك يرسل أولياء الأمور طلبات الغياب.';

  @override
  String get pendingReviews => 'طلبات بانتظار المراجعة';

  @override
  String get approve => 'قبول';

  @override
  String get reject => 'رفض';

  @override
  String get approveConfirm => 'قبول هذا الغياب؟ سيُسجَّل كغياب معتمد.';

  @override
  String get rejectReason => 'سبب الرفض';

  @override
  String get noteOptional => 'ملاحظة (اختياري)';

  @override
  String get decisionSaved => 'تم حفظ القرار';

  @override
  String submittedBy(String name) {
    return 'أرسله $name';
  }

  @override
  String decidedBy(String name) {
    return 'قرّره $name';
  }

  @override
  String get filterOpen => 'المفتوحة';

  @override
  String get filterAll => 'الكل';

  @override
  String get exams => 'الامتحانات';

  @override
  String get noExams => 'لا توجد امتحانات';

  @override
  String examWindow(String start, String end) {
    return '$start ← $end';
  }

  @override
  String durationMinutes(int min) {
    return '$min دقيقة';
  }

  @override
  String attemptsUsed(int used, int max) {
    return 'المحاولات: $used / $max';
  }

  @override
  String get startExam => 'بدء الامتحان';

  @override
  String get startExamConfirm => 'يبدأ المؤقت فور البدء. هل تريد البدء الآن؟';

  @override
  String timeLeft(String time) {
    return 'الوقت المتبقي $time';
  }

  @override
  String autosaved(String time) {
    return 'حُفظ $time';
  }

  @override
  String get autosaveFailed => 'لم يُحفظ — ستتم إعادة المحاولة';

  @override
  String get submitExam => 'تسليم الامتحان';

  @override
  String get submitExamConfirm => 'تسليم إجاباتك؟ لا يمكنك تعديلها بعد ذلك.';

  @override
  String get examSubmitted => 'تم تسليم الامتحان';

  @override
  String get examTimeUp => 'انتهى الوقت. تم تسليم إجاباتك.';

  @override
  String get trueLabel => 'صح';

  @override
  String get falseLabel => 'خطأ';

  @override
  String get uploadAnswerFile => 'رفع ملف';

  @override
  String get examNotOpen => 'هذا الامتحان غير متاح الآن';

  @override
  String yourScore(String score, String total) {
    return 'درجتك: $score / $total';
  }

  @override
  String get awaitingResults => 'تم التسليم — سينشر المعلم النتائج';

  @override
  String questionN(int n, int total) {
    return 'السؤال $n من $total';
  }

  @override
  String pointsN(String points) {
    return '$points درجة';
  }

  @override
  String get announcements => 'الإعلانات';

  @override
  String get noAnnouncements => 'لا توجد إعلانات';

  @override
  String get newAnnouncement => 'إعلان جديد';

  @override
  String get bodyLabel => 'النص';

  @override
  String get audience => 'إرسال إلى';

  @override
  String get wholeInstitution => 'المؤسسة كاملة';

  @override
  String get announcementPublished => 'تم نشر الإعلان';

  @override
  String get messages => 'الرسائل';

  @override
  String get noConversations => 'لا توجد محادثات';

  @override
  String get newMessage => 'رسالة جديدة';

  @override
  String get typeMessage => 'اكتب رسالة…';

  @override
  String get reportMessage => 'الإبلاغ عن الرسالة';

  @override
  String get reportReason => 'لماذا تبلغ عن هذه الرسالة؟';

  @override
  String get reported => 'شكراً لك. ستراجعها الإدارة.';

  @override
  String get chooseContact => 'اختر شخصاً';

  @override
  String get settings => 'الإعدادات';

  @override
  String get profile => 'الملف الشخصي';

  @override
  String get language => 'اللغة';

  @override
  String get notificationSettings => 'الإشعارات';

  @override
  String get notificationSettingsHint =>
      'بعض الإشعارات المهمة (القرارات، الغياب، تغيير الجدول) تُرسل دائماً.';

  @override
  String notifType(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'assignment_created': 'وظيفة جديدة',
      'assignment_updated': 'تعديل وظيفة',
      'assignment_due_soon': 'اقتراب موعد التسليم',
      'assignment_graded': 'تصحيح وظيفة',
      'submission_received': 'استلام تسليم',
      'timetable_changed': 'تغييرات الجدول',
      'announcement': 'الإعلانات',
      'absence_recorded': 'تسجيل غياب',
      'absence_request_submitted': 'طلبات غياب جديدة',
      'absence_request_decided': 'قرارات طلبات الغياب',
      'absence_request_reopened': 'إعادة فتح طلب غياب',
      'absence_request_cancelled': 'إلغاء طلب غياب',
      'absence_approved_info': 'غيابات معتمدة',
      'exam_scheduled': 'مواعيد الامتحانات',
      'exam_results': 'نتائج الامتحانات',
      'exam_needs_grading': 'امتحانات بانتظار التصحيح',
      'grade_published': 'درجات جديدة',
      'message': 'الرسائل',
      'admin_message': 'رسائل الإدارة',
      'message_reported': 'رسائل مُبلغ عنها',
      'registration_pending': 'طلبات تسجيل',
      'account_approved': 'الموافقة على الحساب',
      'parent_link_verified': 'توثيق ربط الابن',
      'certificate_issued': 'الشهادات',
      'institution_application': 'طلبات مؤسسات جديدة',
      'institution_approved': 'قبول المؤسسة',
      'other': '$type',
    });
    return '$_temp0';
  }

  @override
  String get pushUnavailable =>
      'الإشعارات الفورية غير مفعّلة في هذه النسخة؛ يتحقق التطبيق من الإشعارات الجديدة أثناء فتحه.';

  @override
  String get overview => 'نظرة عامة';

  @override
  String get statStudents => 'الطلاب';

  @override
  String get statTeachers => 'المعلمون';

  @override
  String get statParents => 'أولياء الأمور';

  @override
  String get statSections => 'الشعب';

  @override
  String get statPendingAccounts => 'حسابات بانتظار الموافقة';

  @override
  String get statPendingAbsences => 'طلبات الغياب';

  @override
  String get statUpcomingExams => 'امتحانات قادمة';

  @override
  String get statAssignments7d => 'وظائف (7 أيام)';

  @override
  String get statReports => 'رسائل مُبلغ عنها';

  @override
  String get attendanceToday => 'حضور اليوم';

  @override
  String attendanceRate(String rate) {
    return 'نسبة الحضور $rate٪';
  }

  @override
  String get errInvalidCredentials => 'البريد/الهاتف أو كلمة المرور غير صحيحة';

  @override
  String get errLoginLocked => 'محاولات فاشلة كثيرة. حاول مجدداً بعد 15 دقيقة.';

  @override
  String get errChooseInstitution => 'اختر مؤسستك للمتابعة';

  @override
  String get errAccountPending => 'حسابك بانتظار موافقة الإدارة';

  @override
  String get errAccountInactive => 'هذا الحساب غير مفعّل. تواصل مع الإدارة.';

  @override
  String get errInstitutionSuspended => 'تم إيقاف وصول هذه المؤسسة';

  @override
  String get errInvalidCode => 'الرمز غير صحيح أو منتهي الصلاحية';

  @override
  String get errOtpRateLimited => 'طلبت رموزاً كثيرة. انتظر 10 دقائق.';

  @override
  String get errRegistrationClosed => 'هذه المؤسسة لا تقبل التسجيل الذاتي';

  @override
  String get errDuplicateAccount => 'يوجد حساب بهذا البريد أو الهاتف';

  @override
  String get errWeakPassword =>
      'يجب أن تكون كلمة المرور 8 أحرف على الأقل وتحتوي على حروف وأرقام';

  @override
  String get errWrongPassword => 'كلمة المرور الحالية غير صحيحة';

  @override
  String errLeadTimeNotMet(String date) {
    return 'يجب إرسال الطلب المسبق في وقت أبكر. أقرب تاريخ ممكن هو $date.';
  }

  @override
  String get errLeadTimeEmergencyHint =>
      'للغياب اليوم استخدم «غياب طارئ اليوم».';

  @override
  String get errDocumentRequired => 'يرجى إرفاق مستند داعم لهذا السبب';

  @override
  String get errDuplicateRequest => 'يوجد طلب غياب لهذا التاريخ مسبقاً';

  @override
  String get errAlreadyDecided => 'تم اتخاذ قرار بشأن هذا الطلب من شخص آخر';

  @override
  String get errNotAssignedToSection => 'أنت غير مُسند إلى هذا الصف';

  @override
  String get errEmergencyNotAllowed => 'مؤسستك لا تقبل الطلبات الطارئة';

  @override
  String get errEmergencyTodayOnly => 'الطلبات الطارئة لليوم فقط';

  @override
  String get errDateInPast => 'التاريخ في الماضي';

  @override
  String get errStudentsCannotSubmit =>
      'في هذه المؤسسة يرسل أولياء الأمور فقط طلبات الغياب';

  @override
  String get errNotYourChild => 'لست ولي أمر موثقاً لهذا الطالب';

  @override
  String get errRejectionNoteRequired => 'اكتب سبب الرفض';

  @override
  String get errCannotCancel => 'لم يعد بالإمكان إلغاء هذا الطلب';

  @override
  String get errPeriodNotOnDate => 'هذه المحاضرة لا تُعقد في التاريخ المختار';

  @override
  String get errAdminReviewRequired =>
      'الإدارة فقط يمكنها البت في هذا الطلب الآن';

  @override
  String get errNotReviewer => 'لست المسؤول عن هذا الطلب';

  @override
  String get errFileType =>
      'نوع الملف غير مسموح. استخدم الصور أو PDF أو Word أو Excel.';

  @override
  String get errFileTooLarge => 'الملف كبير جداً (الحد الأقصى 15 ميغابايت)';

  @override
  String get errFileAccessDenied => 'غير مسموح لك بفتح هذا الملف';

  @override
  String get errAlreadyGraded => 'تم تصحيح هذا التسليم مسبقاً';

  @override
  String get errScoreAboveMax => 'الدرجة أعلى من الحد الأقصى';

  @override
  String get errDueInPast => 'يجب أن يكون موعد التسليم في المستقبل';

  @override
  String get errExamNotStarted => 'لم يبدأ الامتحان بعد';

  @override
  String get errExamEnded => 'انتهى الامتحان';

  @override
  String get errNoAttemptsLeft => 'لا توجد محاولات متبقية';

  @override
  String get errAttemptClosed => 'هذه المحاولة مغلقة';

  @override
  String get errMessagingNotAllowed => 'لا يمكنك مراسلة هذا الشخص';

  @override
  String get errFutureDate => 'لا يمكن تسجيل الحضور لتاريخ مستقبلي';

  @override
  String get errStudentNotEnrolled => 'الطالب غير مسجّل في صف';

  @override
  String get errValidation => 'بعض الحقول غير صحيحة. تحقق من النموذج.';

  @override
  String get errForbidden => 'ليست لديك صلاحية لهذا الإجراء';

  @override
  String get errNotFound => 'غير موجود — ربما تم حذفه';

  @override
  String get errSessionExpired => 'انتهت الجلسة. سجّل الدخول مجدداً.';

  @override
  String get errTooManyRequests => 'طلبات كثيرة. انتظر قليلاً ثم حاول مجدداً.';

  @override
  String get errServer => 'حدث خطأ في الخادم. حاول لاحقاً.';

  @override
  String get errNetwork => 'لا يوجد اتصال. تحقق من الإنترنت وحاول مجدداً.';

  @override
  String get errTimeout => 'تأخر الخادم في الرد. حاول مجدداً.';

  @override
  String get errStale => 'تغيّر هذا العنصر في الأثناء. تمت إعادة تحميله.';

  @override
  String get errGeneric => 'حدث خطأ ما';

  @override
  String get continueWithGoogle => 'المتابعة بحساب Google';

  @override
  String get googleFirstTimeHint =>
      'أول مرة هنا؟ تابع بحساب Google وأخبرنا من أنت.';

  @override
  String get otherSignInOptions => 'أو ادخل بالبريد أو الهاتف';

  @override
  String get whoAreYouTitle => 'مين انت؟';

  @override
  String whoAreYouHint(String name) {
    return 'أهلاً $name! اختر ما يصفك لنكمل إنشاء حسابك.';
  }

  @override
  String googleAccountLine(String email) {
    return 'حساب Google: $email';
  }

  @override
  String roleCardTitle(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'أنا ولي أمر',
      'student': 'أنا طالب',
      'teacher': 'أنا مدرس / دكتور',
      'staff': 'أنا موظف إداري',
      'principal': 'أنا مدير مدرسة أو جامعة',
      'other': '$role',
    });
    return '$_temp0';
  }

  @override
  String roleCardHint(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'تابع حضور أولادك وعلاماتهم وواجباتهم',
      'student': 'جدولك وواجباتك وامتحاناتك وعلاماتك',
      'teacher': 'صفوفك ومحاضراتك والحضور والواجبات',
      'staff': 'ساعد إدارة مدرستك أو جامعتك',
      'principal': 'سجّل مؤسستك على المنصة وابدأ',
      'other': '',
    });
    return '$_temp0';
  }

  @override
  String signupFormTitle(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'تسجيل ولي أمر',
      'student': 'تسجيل طالب',
      'teacher': 'تسجيل مدرس',
      'doctor': 'تسجيل دكتور',
      'staff': 'تسجيل موظف إداري',
      'principal': 'سجّل مدرستك أو جامعتك',
      'other': 'إنشاء حساب',
    });
    return '$_temp0';
  }

  @override
  String get yourInstitution => 'مدرستك أو جامعتك';

  @override
  String get institutionSearchLabel => 'ابحث بالاسم أو المدينة';

  @override
  String get institutionSearchHint => 'اكتب حرفين على الأقل';

  @override
  String get institutionSearchEmpty =>
      'لا توجد نتائج. تأكد من الاسم، أو اسأل مؤسستك إن كانت تقبل التسجيل عبر التطبيق.';

  @override
  String institutionType(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'university': 'جامعة',
      'other': 'مدرسة',
    });
    return '$_temp0';
  }

  @override
  String get changeInstitution => 'تغيير';

  @override
  String get chooseInstitutionRequired =>
      'اختر مدرستك أو جامعتك من نتائج البحث';

  @override
  String get doctorAtUniversity => 'في الجامعة يظهر حسابك بصفة «دكتور».';

  @override
  String get yourDetails => 'معلوماتك';

  @override
  String get fullNameInvalid => 'اكتب اسمك الكامل (3 أحرف على الأقل)';

  @override
  String get studentNoHint => 'إن كنت تعرفه، يسرّع التحقق من حسابك';

  @override
  String get childrenTitle => 'أولادك';

  @override
  String get childrenExplain =>
      'أضف رقم الطالب وتاريخ ميلاد كل ولد. يظهر أولادك في التطبيق بعد أن تتحقق المدرسة من البيانات.';

  @override
  String get addChild => 'إضافة ولد';

  @override
  String childNumber(int n) {
    return 'الولد $n';
  }

  @override
  String get removeChild => 'حذف';

  @override
  String get dateOfBirth => 'تاريخ الميلاد';

  @override
  String get pickDate => 'اختر التاريخ';

  @override
  String get relationLabel => 'صلة القرابة';

  @override
  String relationName(String relation) {
    String _temp0 = intl.Intl.selectLogic(relation, {
      'father': 'الأب',
      'mother': 'الأم',
      'other': 'وصي',
    });
    return '$_temp0';
  }

  @override
  String get noChildrenError => 'أضف ولداً واحداً على الأقل';

  @override
  String get tooManyChildren => 'يمكن إضافة 10 أولاد كحد أقصى';

  @override
  String get childDobRequired => 'اختر تاريخ الميلاد';

  @override
  String get childDobFuture => 'تاريخ الميلاد يجب أن يكون في الماضي';

  @override
  String get childDuplicate => 'رقم الطالب مكرر';

  @override
  String get newInstitutionInfo =>
      'يراجع فريق المنصة طلبك ثم يفعّل مؤسستك. بعدها تدخل كمدير وتضيف المدرسين والطلاب.';

  @override
  String get newInstitutionName => 'اسم المدرسة أو الجامعة';

  @override
  String get newInstitutionNameInvalid => 'اكتب اسم المؤسسة (3 أحرف على الأقل)';

  @override
  String get institutionTypeLabel => 'النوع';

  @override
  String get country => 'الدولة';

  @override
  String get city => 'المدينة';

  @override
  String get institutionPhone => 'هاتف المؤسسة';

  @override
  String get address => 'العنوان';

  @override
  String get signupSubmit => 'إرسال الطلب';

  @override
  String get pendingTitle => 'طلبك قيد المراجعة';

  @override
  String pendingByInstitution(String name) {
    return 'ستراجع إدارة $name طلبك. يمكنك الدخول بحساب Google فور الموافقة.';
  }

  @override
  String get pendingGeneric =>
      'ستراجع إدارة مدرستك أو جامعتك طلبك (أو فريق المنصة إن كانت مؤسسة جديدة). يمكنك الدخول فور الموافقة.';

  @override
  String pendingByPlatform(String name) {
    return 'سيراجع فريق منصة طلاب المستقبل طلب تسجيل $name. بعد الموافقة تدخل كمدير وتبدأ بإضافة فريقك.';
  }

  @override
  String pendingAs(String role) {
    return 'التسجيل بصفة: $role';
  }

  @override
  String childFound(String no) {
    return 'رقم $no: وجدناه — يظهر بعد تحقق المدرسة';
  }

  @override
  String childNotFound(String no) {
    return 'رقم $no: لم نجده — تأكد من الرقم وتاريخ الميلاد أو راجع المدرسة';
  }

  @override
  String get checkAgain => 'تحقق مجدداً';

  @override
  String get stillPending => 'ما زال طلبك قيد المراجعة';

  @override
  String get errSignupExpired =>
      'انتهت مهلة التسجيل. تابع بحساب Google مرة أخرى.';

  @override
  String get errInstitutionNotFound => 'لم نجد هذه المؤسسة أو أنها غير مفعّلة';

  @override
  String get errNewInstitutionRequired => 'أدخل بيانات مدرستك أو جامعتك';

  @override
  String get errSignupRequired => 'لا يوجد حساب بعد. اختر من أنت لإنشاء حساب.';

  @override
  String get studentNoTakenNote =>
      'رقم الطالب الذي أدخلته مسجّل لشخص آخر، لذلك لم نحفظه. ستعطيك المدرسة رقمك.';

  @override
  String substituteName(String name) {
    return 'بديل: $name';
  }

  @override
  String get substituteAssigned => 'مدرّس بديل';

  @override
  String get freePeriod => 'حصة فراغ';

  @override
  String get teacherAbsentNoCover => 'المدرّس غائب — لم يُحدَّد بديل بعد';

  @override
  String get coveredBySubstitute => 'مغطّاة ببديل';

  @override
  String get yourAbsenceNoCover => 'غيابك مسجّل — بانتظار بديل';

  @override
  String get coverLesson => 'حصة بديلة';

  @override
  String coveringFor(String name) {
    return 'بدلاً من $name';
  }

  @override
  String get myCovers => 'حصصي البديلة';

  @override
  String get noCovers => 'لا توجد حصص بديلة قادمة';

  @override
  String upcomingCovers(int count) {
    return 'لديك $count حصة بديلة قادمة';
  }

  @override
  String get thisWeek => 'هذا الأسبوع';

  @override
  String get previousWeek => 'الأسبوع السابق';

  @override
  String get nextWeek => 'الأسبوع التالي';

  @override
  String get substitutions => 'الحصص البديلة';

  @override
  String get substitutionsToday => 'الحصص البديلة اليوم';

  @override
  String get noSubstitutions => 'لا توجد حصص بديلة في هذا اليوم';

  @override
  String openCoversCount(int count) {
    return '$count حصص بدون بديل';
  }

  @override
  String get absentTeacher => 'المدرّس الغائب';

  @override
  String substitutionStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'assigned': 'تم تأمين بديل',
      'free_period': 'حصة فراغ',
      'open': 'بدون بديل',
      'cancelled': 'ملغاة',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get teacherAbsenceNew => 'تسجيل غياب مدرّس';

  @override
  String get selectTeacher => 'اختر المدرّس';

  @override
  String get fromDate => 'من تاريخ';

  @override
  String get toDate => 'إلى تاريخ';

  @override
  String get chosenPeriods => 'حصص محددة';

  @override
  String get autoAssignHint =>
      'سيُبحث تلقائياً عن مدرّس بديل متاح لكل حصة، ويُبلَّغ الطلاب.';

  @override
  String get registerAbsence => 'تسجيل الغياب';

  @override
  String get registerAnother => 'تسجيل غياب آخر';

  @override
  String absenceResult(int lessons, int assigned, int open) {
    return '$lessons حصص، تم تأمين بديل لـ $assigned، بقي $open بدون بديل';
  }

  @override
  String get absenceNoLessons =>
      'لا توجد حصص لهذا المدرّس في التواريخ المختارة';

  @override
  String get openCoversHint =>
      'يمكن تعيين بديل للحصص المتبقية أو جعلها حصة فراغ من لوحة التحكم على الويب.';

  @override
  String get errChooseTeacher => 'اختر المدرّس';

  @override
  String get errEndBeforeStart => 'تاريخ النهاية يجب ألا يسبق تاريخ البداية';

  @override
  String get errRangeTooLong => 'الحد الأقصى 120 يوماً في المرة الواحدة';

  @override
  String get errChoosePeriods => 'اختر حصة واحدة على الأقل';

  @override
  String get errTextTooLong => 'النص طويل جداً';

  @override
  String get errAbsenceOverlaps => 'لهذا المدرّس غياب مسجّل في هذه التواريخ';

  @override
  String get errTeacherNotAvailable => 'هذا المدرّس غير متاح في هذا الوقت';

  @override
  String get gpa => 'المعدل التراكمي (GPA)';

  @override
  String totalCredits(String credits) {
    return 'مجموع الساعات المعتمدة: $credits';
  }

  @override
  String creditsValue(String credits) {
    return 'الساعات المعتمدة: $credits';
  }

  @override
  String gradePointsValue(String points) {
    return 'النقاط: $points';
  }

  @override
  String get fees => 'الأقساط';

  @override
  String get invoices => 'الفواتير';

  @override
  String get noInvoices => 'لا توجد فواتير';

  @override
  String get feesBalance => 'المبلغ المتبقي';

  @override
  String get feesBilled => 'المطلوب';

  @override
  String get feesPaid => 'المدفوع';

  @override
  String get feesDiscount => 'الحسم';

  @override
  String get feesOverdue => 'متأخر';

  @override
  String get feesTotal => 'المبلغ';

  @override
  String get feesRemaining => 'المتبقي';

  @override
  String nextDue(String date) {
    return 'القسط القادم: $date';
  }

  @override
  String invoiceStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'unpaid': 'غير مدفوع',
      'partially_paid': 'مدفوع جزئياً',
      'paid': 'مدفوع',
      'overdue': 'متأخر',
      'cancelled': 'ملغى',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get paymentHistory => 'سجل الدفعات';

  @override
  String receiptNo(String no) {
    return 'إيصال $no';
  }

  @override
  String paymentMethod(String method) {
    String _temp0 = intl.Intl.selectLogic(method, {
      'cash': 'نقداً',
      'bank': 'تحويل بنكي',
      'card': 'بطاقة',
      'online': 'إلكتروني',
      'other': '$method',
    });
    return '$_temp0';
  }

  @override
  String get bus => 'الباص';

  @override
  String get noBus => 'غير مسجّل في النقل المدرسي';

  @override
  String get busStop => 'المحطة';

  @override
  String get pickupTime => 'موعد الصعود';

  @override
  String get dropoffTime => 'موعد النزول';

  @override
  String get driver => 'السائق';

  @override
  String get busEscort => 'المرافق';

  @override
  String get callDriver => 'اتصال بالسائق';

  @override
  String get todayTrips => 'رحلات اليوم';

  @override
  String get noTripsToday => 'لم تبدأ أي رحلة اليوم بعد';

  @override
  String get routeStops => 'محطات الخط';

  @override
  String tripDirection(String direction) {
    String _temp0 = intl.Intl.selectLogic(direction, {
      'to_school': 'إلى المدرسة',
      'from_school': 'من المدرسة',
      'other': '$direction',
    });
    return '$_temp0';
  }

  @override
  String tripStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'in_progress': 'في الطريق',
      'completed': 'انتهت الرحلة',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String riderStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'boarded': 'صعد الباص',
      'dropped_off': 'نزل من الباص',
      'absent': 'لم يحضر',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String busDelay(int minutes, String message) {
    return 'تأخير $minutes دقيقة $message';
  }

  @override
  String get library => 'المكتبة';

  @override
  String get catalog => 'الفهرس';

  @override
  String get myLibrary => 'كتبي';

  @override
  String get searchBooks => 'ابحث بالعنوان أو المؤلف أو ISBN';

  @override
  String get ebooksOnly => 'كتب إلكترونية فقط';

  @override
  String get noBooks => 'لا توجد كتب';

  @override
  String copiesAvailable(int count) {
    return '$count نسخ متاحة';
  }

  @override
  String get allCopiesOut => 'كل النسخ معارة';

  @override
  String get ebook => 'كتاب إلكتروني';

  @override
  String get borrowedByMe => 'معار لك';

  @override
  String get reservedByMe => 'محجوز لك';

  @override
  String get readyForPickup => 'جاهز للاستلام';

  @override
  String get readOnline => 'قراءة';

  @override
  String get reserveBook => 'حجز';

  @override
  String get reservationReady => 'الكتاب محجوز لك وجاهز للاستلام من المكتبة';

  @override
  String reservationWaiting(int position) {
    return 'تم الحجز — دورك $position في قائمة الانتظار';
  }

  @override
  String get noLoans => 'لا توجد كتب معارة أو محجوزة';

  @override
  String loansLimit(int active, int max) {
    return 'معار حالياً $active من $max';
  }

  @override
  String get myLoans => 'الكتب المعارة';

  @override
  String get myReservations => 'حجوزاتي';

  @override
  String queuePosition(int position) {
    return 'دورك: $position';
  }

  @override
  String get cancelReservationQ => 'إلغاء الحجز؟';

  @override
  String loanOverdue(int days) {
    return 'متأخر $days يوم';
  }

  @override
  String get loanDueSoon => 'يستحق قريباً';

  @override
  String get loanReturned => 'أُعيد';

  @override
  String get loanActive => 'معار';

  @override
  String get renew => 'تمديد';

  @override
  String renewQ(String title) {
    return 'تمديد إعارة «$title»؟';
  }

  @override
  String get loanRenewed => 'تم تمديد الإعارة';

  @override
  String get requestLeave => 'طلب إجازة';

  @override
  String get myLeaves => 'إجازاتي';

  @override
  String get leaveRequests => 'طلبات الإجازة';

  @override
  String get noLeaves => 'لا توجد طلبات إجازة';

  @override
  String get noPendingLeaves => 'لا توجد طلبات بانتظار القرار';

  @override
  String annualLeaveBalance(int year) {
    return 'رصيد الإجازة السنوية $year';
  }

  @override
  String get leaveAllowance => 'المستحق';

  @override
  String get leaveUsed => 'المستخدم';

  @override
  String get leavePending => 'قيد الانتظار';

  @override
  String leaveAvailable(int days) {
    return 'متاح: $days يوم';
  }

  @override
  String daysCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count يوم',
      few: '$count أيام',
      two: 'يومان',
      one: 'يوم واحد',
    );
    return '$_temp0';
  }

  @override
  String leaveKind(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'annual': 'سنوية',
      'sick': 'مرضية',
      'emergency': 'اضطرارية',
      'unpaid': 'بدون راتب',
      'other': '$kind',
    });
    return '$_temp0';
  }

  @override
  String leaveStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'بانتظار القرار',
      'approved': 'مقبولة',
      'rejected': 'مرفوضة',
      'cancelled': 'ملغاة',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get cancelLeaveQ => 'إلغاء طلب الإجازة؟';

  @override
  String get leaveSent => 'تم إرسال طلب الإجازة';

  @override
  String approveLeaveQ(String name) {
    return 'الموافقة على إجازة $name؟';
  }

  @override
  String get rejectionNote => 'سبب الرفض';

  @override
  String get leaveApproved => 'تمت الموافقة';

  @override
  String get leaveRejected => 'تم الرفض';

  @override
  String get errLeaveInPast => 'لا يمكن أن تبدأ الإجازة المخطط لها في الماضي';

  @override
  String get errLeaveSpansYears =>
      'قسّم الإجازة التي تتجاوز رأس السنة إلى طلبين';

  @override
  String get errInsufficientLeave => 'رصيد الإجازة السنوية لا يكفي';

  @override
  String get errOverlappingLeave => 'لديك طلب إجازة في هذه التواريخ';

  @override
  String get errCannotDecideOwn => 'لا يمكنك البت في طلبك الشخصي';

  @override
  String get roomBooking => 'حجز قاعة/مختبر';

  @override
  String get roomAvailability => 'التوفّر';

  @override
  String get myBookings => 'حجوزاتي';

  @override
  String get allRooms => 'الكل';

  @override
  String roomKind(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'classroom': 'صف',
      'hall': 'قاعة',
      'lab': 'مختبر',
      'other': 'أخرى',
    });
    return '$_temp0';
  }

  @override
  String get noRooms => 'لا توجد قاعات';

  @override
  String capacityValue(int count) {
    return 'السعة $count';
  }

  @override
  String get freeAllDay => 'متاحة طوال اليوم';

  @override
  String busySlots(int count) {
    return '$count فترات محجوزة';
  }

  @override
  String get lessonLabel => 'حصة';

  @override
  String get bookThisRoom => 'احجز';

  @override
  String get bookRoom => 'تأكيد الحجز';

  @override
  String get startTime => 'البداية';

  @override
  String get endTime => 'النهاية';

  @override
  String get bookingPurpose => 'الغرض من الحجز';

  @override
  String get bookingConfirmed => 'تم الحجز';

  @override
  String get bookingPending => 'أُرسل الحجز وينتظر موافقة الإدارة';

  @override
  String bookingStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'بانتظار الموافقة',
      'approved': 'مؤكد',
      'rejected': 'مرفوض',
      'cancelled': 'ملغى',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get noBookings => 'لا توجد حجوزات قادمة';

  @override
  String get cancelBookingQ => 'إلغاء هذا الحجز؟';

  @override
  String get longPressToCancel => 'اضغط مطولاً على حجز لإلغائه';

  @override
  String get errEndTimeBeforeStart => 'وقت النهاية يجب أن يكون بعد البداية';

  @override
  String get errBookingConflict => 'القاعة محجوزة في هذا الوقت';

  @override
  String get errRoomInUseByTimetable =>
      'توجد حصة دراسية في القاعة في هذا الوقت';

  @override
  String get errMaxLoans => 'وصلت إلى الحد الأقصى للكتب المعارة';

  @override
  String get errHasOverdueLoans => 'لديك كتب متأخرة؛ أعدها أولاً';

  @override
  String get errAlreadyBorrowed => 'هذا الكتاب معار لك أصلاً';

  @override
  String get errAlreadyReserved => 'لقد حجزت هذا الكتاب مسبقاً';

  @override
  String get errNoCopies => 'لا توجد نسخ متاحة';

  @override
  String get errBookReserved =>
      'قرّاء آخرون ينتظرون هذا الكتاب، لا يمكن التمديد';

  @override
  String get errMaxRenewals => 'لا يمكن تمديد الإعارة أكثر من مرتين';

  @override
  String get errLoanOverdue => 'الكتب المتأخرة تُمدَّد في المكتبة فقط';

  @override
  String get errDigitalOnly => 'هذا الكتاب متاح إلكترونياً فقط';

  @override
  String get errNoDigitalCopy => 'لا توجد نسخة إلكترونية لهذا الكتاب';

  @override
  String get signupWithPhone => 'إنشاء حساب برقم الموبايل';

  @override
  String get signupWithPhoneHint =>
      'بدون Google: رقم موبايلك وكلمة مرور تختارها';

  @override
  String get whoAreYouPhoneHint =>
      'اختر ما يصفك، ثم أكمل بياناتك ورقم موبايلك.';

  @override
  String get useGoogleInstead => 'أو تابع بحساب Google';

  @override
  String get accountSection => 'حسابك';

  @override
  String get accountSectionHint =>
      'بعد الموافقة على طلبك تدخل بهذا الرقم وكلمة المرور.';

  @override
  String get mobileNumber => 'رقم الموبايل';

  @override
  String get phoneHelper =>
      'مثل ‎+963912345678 أو ‎0912345678 (رمز سوريا ‎+963 تلقائياً)';

  @override
  String get phoneRequired => 'أدخل رقم موبايلك';

  @override
  String get resendCode => 'إعادة إرسال الرمز';

  @override
  String get codeNotSent => 'أرسل الرمز إلى موبايلك أولاً';

  @override
  String get codeInvalidFormat => 'أدخل الرمز المكوّن من 6 أرقام';

  @override
  String get emailInvalid => 'البريد الإلكتروني غير صحيح';

  @override
  String get proofSection => 'أثبت من أنت';

  @override
  String get proofSectionHint =>
      'تساعد هذه المعلومات الإدارة على التحقق من طلبك بسرعة. بعد إرسال الطلب يمكنك رفع صور وثائقك.';

  @override
  String get licenseNo => 'رقم ترخيص المدرسة / الجامعة';

  @override
  String get employeeNo => 'الرقم الوظيفي';

  @override
  String get jobTitle => 'المسمى الوظيفي';

  @override
  String get nationalId => 'الرقم الوطني';

  @override
  String get proofNote => 'ملاحظة للإدارة';

  @override
  String get proofTooLong => 'النص طويل جداً';

  @override
  String get proofUploadTitle => 'وثائق تثبت هويتك';

  @override
  String get proofUploadIntro =>
      'ارفع صوراً أو ملفات PDF لوثائقك. هذا اختياري لكنه يسرّع الموافقة على طلبك كثيراً.';

  @override
  String proofDeadline(String time) {
    return 'يمكنك الرفع حتى $time';
  }

  @override
  String proofKindName(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'id_card': 'الهوية الشخصية',
      'certificate': 'الشهادة',
      'license': 'ترخيص المدرسة أو الجامعة',
      'appointment_letter': 'قرار التعيين أو عقد العمل',
      'student_card': 'البطاقة المدرسية أو الجامعية',
      'family_book': 'دفتر العائلة',
      'other': 'وثيقة أخرى',
    });
    return '$_temp0';
  }

  @override
  String get proofAdd => 'إضافة';

  @override
  String proofUploadedTitle(int count) {
    return 'الوثائق المرفوعة ($count)';
  }

  @override
  String get proofUploadedOk => 'تم رفع الوثيقة';

  @override
  String get proofDone => 'متابعة';

  @override
  String get proofLater => 'لاحقاً';

  @override
  String get proofClosed =>
      'لم يعد بالإمكان رفع وثائق لهذا الطلب. قد تتواصل معك الإدارة لطلبها.';

  @override
  String get proofLimitReached => 'وصلت إلى الحد الأقصى (10 وثائق).';

  @override
  String get uploadProofButton => 'رفع وثائق الإثبات';

  @override
  String pendingLoginWithPhone(String phone) {
    return 'بعد الموافقة ادخل برقم $phone وكلمة المرور التي اخترتها.';
  }

  @override
  String pendingInstitutionReviews(String name) {
    return 'ستراجع إدارة $name طلبك.';
  }

  @override
  String get errProofExpired => 'انتهت مهلة رفع الوثائق (ساعتان بعد التسجيل).';

  @override
  String get errProofFileType => 'صور أو ملفات PDF فقط';

  @override
  String get errTooManyFiles =>
      'ملفات كثيرة: 5 في المرة الواحدة و10 للطلب كله.';

  @override
  String get errRequestNotPending =>
      'تمت مراجعة طلبك بالفعل، لا يمكن إضافة وثائق.';

  @override
  String get ownNavHome => 'لوحتي';

  @override
  String get ownNavApplications => 'الطلبات';

  @override
  String get ownNavTeachers => 'الأساتذة';

  @override
  String get ownNavInstitutions => 'المؤسسات';

  @override
  String ownStat(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'pending_applications': 'طلبات مؤسسات جديدة',
      'schools': 'المدارس',
      'universities': 'الجامعات',
      'teachers': 'الأساتذة',
      'students': 'الطلاب',
      'parents': 'أولياء الأمور',
      'active_today': 'نشطون اليوم',
      'active_7d': 'نشطون خلال 7 أيام',
      'pending_users': 'حسابات بانتظار الموافقة',
      'suspended_institutions': 'مؤسسات موقوفة',
      'revenue_this_month': 'إيرادات هذا الشهر',
      'revenue_total': 'إجمالي الإيرادات',
      'active_subscriptions': 'اشتراكات فعّالة',
      'subscriptions_ending_30d': 'اشتراكات تنتهي خلال 30 يوماً',
      'open_errors': 'أخطاء مفتوحة',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String ownPendingBanner(int count) {
    return 'طلبات مؤسسات جديدة بانتظار مراجعتك: $count';
  }

  @override
  String get ownReviewNow => 'راجعها الآن';

  @override
  String get ownGrowth => 'المستخدمون الجدد آخر 12 شهراً';

  @override
  String get ownTopInstitutions => 'أنشط المؤسسات';

  @override
  String get ownRecentActivity => 'آخر النشاطات';

  @override
  String ownInstitutionCounts(int students, int teachers, int active) {
    return '$students طالب • $teachers أستاذ • $active نشط هذا الأسبوع';
  }

  @override
  String get ownNoApplications => 'لا توجد طلبات جديدة';

  @override
  String get ownApplicant => 'مقدّم الطلب';

  @override
  String get ownInstitutionData => 'بيانات المؤسسة';

  @override
  String get ownTypedProof => 'الإثبات المكتوب';

  @override
  String get ownNoTypedProof => 'لم يكتب مقدّم الطلب أي إثبات';

  @override
  String get ownDocuments => 'الوثائق المرفوعة';

  @override
  String get ownNoDocuments =>
      'لم يرفع مقدّم الطلب أي وثيقة. تأكّد منه بطريقة أخرى قبل القبول.';

  @override
  String get ownLinksValid =>
      'روابط الوثائق صالحة 5 دقائق — اضغط «تحديث» إذا انتهت.';

  @override
  String get ownRefresh => 'تحديث';

  @override
  String get ownApprove => 'قبول';

  @override
  String get ownReject => 'رفض';

  @override
  String get ownApproveTitle => 'قبول طلب المؤسسة';

  @override
  String get ownApproveInfo =>
      'ستُفعَّل المؤسسة وحساب مديرها، ويصله إشعار برمز المؤسسة.';

  @override
  String get ownCode => 'رمز المؤسسة';

  @override
  String get ownCodeHint => 'أحرف إنكليزية صغيرة وأرقام وشرطة (2–40)';

  @override
  String get ownCodeInvalid => 'رمز غير صالح';

  @override
  String get ownCodeTaken => 'هذا الرمز مستخدم لمؤسسة أخرى';

  @override
  String get ownApproveNote => 'ملاحظة (اختياري)';

  @override
  String ownApproved(String name, String code) {
    return 'تم قبول $name — الرمز: $code';
  }

  @override
  String get ownRejectTitle => 'رفض طلب المؤسسة';

  @override
  String get ownRejectReason => 'سبب الرفض';

  @override
  String get ownRejectTooShort => 'اكتب سبباً من 3 أحرف على الأقل';

  @override
  String ownRejected(String name) {
    return 'تم رفض طلب $name';
  }

  @override
  String get ownAlreadyDecided => 'تم البتّ في هذا الطلب مسبقاً';

  @override
  String get ownNotFound => 'هذا الطلب غير موجود';

  @override
  String get ownAppliedAt => 'تاريخ الطلب';

  @override
  String ownMethod(String method) {
    String _temp0 = intl.Intl.selectLogic(method, {
      'google': 'حساب Google',
      'phone': 'رقم الهاتف',
      'other': '$method',
    });
    return '$_temp0';
  }

  @override
  String get ownSignupMethod => 'طريقة التسجيل';

  @override
  String get ownPhoneVerified => 'موثّق';

  @override
  String get ownPhoneUnverified => 'غير موثّق';

  @override
  String get ownName => 'الاسم';

  @override
  String get ownPhone => 'الهاتف';

  @override
  String get ownEmail => 'البريد';

  @override
  String get ownType => 'النوع';

  @override
  String get ownPlace => 'المدينة';

  @override
  String get ownAddress => 'العنوان';

  @override
  String ownInstStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'بانتظار الموافقة',
      'rejected': 'مرفوضة',
      'active': 'فعّالة',
      'suspended': 'موقوفة',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String ownSubscription(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'trial': 'تجريبي',
      'active': 'مشترك',
      'past_due': 'متأخر الدفع',
      'suspended': 'اشتراك موقوف',
      'expired': 'اشتراك منتهٍ',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get ownDecisionNote => 'ملاحظة القرار';

  @override
  String ownUserStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'active': 'فعّال',
      'pending': 'بانتظار الموافقة',
      'suspended': 'موقوف',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get ownAll => 'الكل';

  @override
  String get ownSchoolsFilter => 'مدارس';

  @override
  String get ownUniversitiesFilter => 'جامعات';

  @override
  String get ownSearchTeachers =>
      'ابحث بالاسم أو البريد أو الهاتف أو الاختصاص أو المؤسسة';

  @override
  String get ownSearchInstitutions => 'ابحث بالاسم أو الرمز';

  @override
  String ownShowing(int shown, int total) {
    return '$shown من $total';
  }

  @override
  String get ownNoTeachers => 'لا يوجد أساتذة';

  @override
  String get ownNoInstitutions => 'لا توجد مؤسسات';

  @override
  String ownTeacherSummary(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'total': 'الأساتذة',
      'professors': 'الدكاترة',
      'active': 'فعّالون',
      'pending': 'بانتظار الموافقة',
      'active_7d': 'نشطون خلال 7 أيام',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String ownWork(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'weekly_periods': 'حصص أسبوعية',
      'sections_count': 'الشعب',
      'homework_30d': 'وظائف آخر 30 يوماً',
      'absences_90d': 'غيابات آخر 90 يوماً',
      'covers_90d': 'حصص بديلة آخر 90 يوماً',
      'homework_total': 'الوظائف',
      'exams_total': 'الامتحانات',
      'grades_entered': 'درجات مُدخلة',
      'attendance_records': 'سجلات حضور',
      'ungraded_submissions': 'تسليمات بانتظار التصحيح',
      'absence_requests_decided': 'طلبات غياب بتّ فيها',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String get ownLastActive => 'آخر نشاط';

  @override
  String get ownLastLogin => 'آخر دخول';

  @override
  String get ownRegistered => 'تاريخ التسجيل';

  @override
  String get ownNever => 'أبداً';

  @override
  String get ownSpecialization => 'الاختصاص';

  @override
  String get ownMaxWeek => 'الحد الأسبوعي للحصص';

  @override
  String get ownWorkDays => 'أيام العمل';

  @override
  String get ownAllDays => 'كل الأيام';

  @override
  String get ownProfile => 'الملف';

  @override
  String get ownTeaching => 'المواد والشعب';

  @override
  String ownTeachingLine(String ppw, String hw, String exams) {
    return '$ppw حصة/أسبوع • وظائف $hw • امتحانات $exams';
  }

  @override
  String get ownTimetable => 'الجدول الأسبوعي';

  @override
  String ownPeriodN(String n) {
    return 'الحصة $n';
  }

  @override
  String get ownBlocked => 'غير متاح';

  @override
  String get ownAbsences => 'الغيابات';

  @override
  String ownCovered(int covered, int lessons) {
    return 'غُطّي $covered من $lessons';
  }

  @override
  String get ownCovers => 'الحصص البديلة';

  @override
  String ownInsteadOf(String name) {
    return 'بدلاً من $name';
  }

  @override
  String get ownLeaves => 'الإجازات';

  @override
  String get ownActivity => 'النشاط الأخير';

  @override
  String get ownNothing => 'لا يوجد';

  @override
  String get ownInstitutionTeachers => 'أساتذة هذه المؤسسة';

  @override
  String get ownOpenApplication => 'مراجعة الطلب';

  @override
  String get ownWebHint =>
      'الاشتراكات والخطط والسجلّ وباقي الإدارة من لوحة التحكم على الويب.';
}
