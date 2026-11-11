// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Turkish (`tr`).
class AppLocalizationsTr extends AppLocalizations {
  AppLocalizationsTr([String locale = 'tr']) : super(locale);

  @override
  String get appTitle => 'Geleceğin Öğrencileri';

  @override
  String get loginWithGoogle => 'Google ile giriş yap';

  @override
  String get orDivider => 'veya';

  @override
  String get errGoogleUnavailable =>
      'Google ile giriş bu cihazda kullanılamıyor';

  @override
  String get errNoAccount =>
      'Bu Google kullanıcısına bağlı bir hesap yok. Kurumunuzdan bir hesap oluşturmasını isteyin.';

  @override
  String get ok => 'Tamam';

  @override
  String get cancel => 'İptal';

  @override
  String get save => 'Kaydet';

  @override
  String get submit => 'Gönder';

  @override
  String get retry => 'Tekrar dene';

  @override
  String get close => 'Kapat';

  @override
  String get send => 'Gönder';

  @override
  String get remove => 'Kaldır';

  @override
  String get confirm => 'Onayla';

  @override
  String get yes => 'Evet';

  @override
  String get no => 'Hayır';

  @override
  String get optional => 'isteğe bağlı';

  @override
  String get fieldRequired => 'Bu alan zorunludur';

  @override
  String get loading => 'Yükleniyor…';

  @override
  String get emptyList => 'Henüz bir şey yok';

  @override
  String get offlineCached =>
      'Çevrimdışısınız — son kaydedilen veriler gösteriliyor';

  @override
  String lastUpdated(String time) {
    return 'Son güncelleme $time';
  }

  @override
  String get openFile => 'Aç';

  @override
  String get attachments => 'Ekler';

  @override
  String get addAttachment => 'Ek ekle';

  @override
  String get takePhoto => 'Kamera';

  @override
  String get fromGallery => 'Galeri';

  @override
  String get pdfFile => 'PDF dosyası';

  @override
  String get date => 'Tarih';

  @override
  String get today => 'Bugün';

  @override
  String get details => 'Ayrıntılar';

  @override
  String get status => 'Durum';

  @override
  String get note => 'Not';

  @override
  String get score => 'Puan';

  @override
  String get feedback => 'Geri bildirim';

  @override
  String get title => 'Başlık';

  @override
  String get description => 'Açıklama';

  @override
  String get instructions => 'Yönergeler';

  @override
  String get teacherLabel => 'Öğretmen';

  @override
  String get roomLabel => 'Derslik';

  @override
  String get subjectLabel => 'Ders';

  @override
  String get classLabel => 'Sınıf';

  @override
  String get studentLabel => 'Öğrenci';

  @override
  String get institutionLabel => 'Kurum';

  @override
  String periodNo(int no) {
    return '$no. ders';
  }

  @override
  String outOf(String score, String max) {
    return '$score / $max';
  }

  @override
  String percentValue(String value) {
    return '%$value';
  }

  @override
  String get webDashboardHint =>
      'Tam yönetim için bilgisayardan web panelini kullanın.';

  @override
  String get loginTitle => 'Giriş yap';

  @override
  String get identifierLabel => 'E-posta veya telefon';

  @override
  String get identifierHint => 'ad@ornek.com veya +905321234567';

  @override
  String get passwordLabel => 'Şifre';

  @override
  String get loginButton => 'Giriş yap';

  @override
  String get loginWithSms => 'SMS koduyla giriş yap';

  @override
  String get loginWithPassword => 'Şifreyle giriş yap';

  @override
  String get phoneLabel => 'Telefon numarası';

  @override
  String get phoneHint => '+905321234567';

  @override
  String get phoneInvalid =>
      'Numarayı uluslararası biçimde girin, ör. +905321234567';

  @override
  String get sendCode => 'Kod gönder';

  @override
  String get codeLabel => '6 haneli kod';

  @override
  String get verifyCode => 'Doğrula ve giriş yap';

  @override
  String codeSent(String phone) {
    return '$phone numarasına bir kod gönderdik';
  }

  @override
  String devCode(String code) {
    return 'Geliştirme kodu: $code';
  }

  @override
  String get changeNumber => 'Numarayı değiştir';

  @override
  String get chooseInstitution => 'Okulunuzu veya üniversitenizi seçin';

  @override
  String get chooseInstitutionHint =>
      'Hesabınız birden fazla kurumda bulunuyor.';

  @override
  String get noAccount => 'Hesabınız yok mu?';

  @override
  String get registerLink => 'Hesap oluştur';

  @override
  String get registerTitle => 'Hesap oluştur';

  @override
  String get registerInfo =>
      'Kurum kodunu okulunuz veya üniversiteniz verir. Kayıttan sonra giriş yapabilmeniz için hesabınızın yönetim tarafından onaylanması gerekir.';

  @override
  String get institutionCode => 'Kurum kodu';

  @override
  String get roleLabel => 'Ben bir';

  @override
  String get fullName => 'Ad soyad';

  @override
  String get email => 'E-posta';

  @override
  String get phone => 'Telefon';

  @override
  String get studentNo => 'Öğrenci numarası';

  @override
  String get confirmPassword => 'Şifreyi onayla';

  @override
  String get passwordsDontMatch => 'Şifreler eşleşmiyor';

  @override
  String get passwordRules => 'Harf ve rakam içeren en az 8 karakter';

  @override
  String get emailOrPhoneRequired => 'E-posta veya telefon numarası girin';

  @override
  String get registerSubmit => 'Kayıt ol';

  @override
  String get registrationPendingTitle => 'Kaydınız alındı';

  @override
  String get registrationPendingBody =>
      'Hesabınız yönetimin onayını bekliyor. Onaylandıktan sonra giriş yapabilirsiniz.';

  @override
  String get backToLogin => 'Girişe dön';

  @override
  String get changePassword => 'Şifre değiştir';

  @override
  String get mustChangePassword =>
      'Güvenliğiniz için devam etmeden önce yeni bir şifre belirleyin.';

  @override
  String get currentPassword => 'Mevcut şifre';

  @override
  String get newPassword => 'Yeni şifre';

  @override
  String get passwordChanged => 'Şifre değiştirildi';

  @override
  String get logout => 'Çıkış yap';

  @override
  String get logoutConfirm => 'Bu cihazdan çıkış yapılsın mı?';

  @override
  String roleName(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'student': 'Öğrenci',
      'parent': 'Veli',
      'teacher': 'Öğretmen',
      'professor': 'Öğretim üyesi',
      'school_principal': 'Müdür',
      'university_president': 'Rektör',
      'vice_principal': 'Müdür yardımcısı',
      'supervisor': 'Rehber/Denetçi',
      'staff': 'Personel',
      'super_admin': 'Platform yöneticisi',
      'other': 'Kullanıcı',
    });
    return '$_temp0';
  }

  @override
  String get navHome => 'Ana sayfa';

  @override
  String get navHomework => 'Ödevler';

  @override
  String get navTimetable => 'Program';

  @override
  String get navAbsence => 'Devamsızlık';

  @override
  String get navMessages => 'Mesajlar';

  @override
  String get navMore => 'Daha fazla';

  @override
  String get navClasses => 'Sınıflarım';

  @override
  String get navReviews => 'Talepler';

  @override
  String get navOverview => 'Genel bakış';

  @override
  String hello(String name) {
    return 'Merhaba, $name';
  }

  @override
  String get todaySchedule => 'Bugünün programı';

  @override
  String get noPeriods => 'Bu gün ders yok';

  @override
  String get notifications => 'Bildirimler';

  @override
  String get noNotifications => 'Bildirim yok';

  @override
  String get loadMore => 'Daha fazla yükle';

  @override
  String get markAllRead => 'Tümünü okundu işaretle';

  @override
  String unreadCount(int count) {
    return '$count okunmamış';
  }

  @override
  String get myChildren => 'Çocuklarım';

  @override
  String get selectChild => 'Çocuk seçin';

  @override
  String get noChildren =>
      'Hesabınıza henüz bağlı çocuk yok. Okuldan bağlantıyı doğrulamasını isteyin.';

  @override
  String get homework => 'Ödevler';

  @override
  String get noHomework => 'Ödev yok';

  @override
  String dueOn(String date) {
    return 'Teslim $date';
  }

  @override
  String get overdue => 'Süresi geçti';

  @override
  String submissionStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'submitted': 'Teslim edildi',
      'late': 'Geç teslim',
      'graded': 'Notlandırıldı',
      'none': 'Teslim edilmedi',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get mySubmission => 'Teslimim';

  @override
  String get yourAnswer => 'Cevabınız';

  @override
  String get answerHint => 'Cevabınızı buraya yazın';

  @override
  String get addPhoto => 'Fotoğraf ekle';

  @override
  String get addPdf => 'PDF ekle';

  @override
  String get submitHomework => 'Ödevi teslim et';

  @override
  String get resubmit => 'Yeniden teslim et';

  @override
  String get uploading => 'Dosyalar yükleniyor…';

  @override
  String get submitting => 'Gönderiliyor…';

  @override
  String get homeworkSubmitted => 'Ödev teslim edildi';

  @override
  String get needAnswerOrFile => 'Bir cevap yazın veya dosya ekleyin';

  @override
  String get maxScoreLabel => 'En yüksek puan';

  @override
  String get newHomework => 'Yeni ödev';

  @override
  String get classAndSubject => 'Sınıf ve ders';

  @override
  String get dueDateTime => 'Teslim tarihi ve saati';

  @override
  String get publish => 'Yayınla';

  @override
  String get homeworkCreated =>
      'Ödev yayınlandı ve öğrencilerle velilere gönderildi';

  @override
  String get submissions => 'Teslimler';

  @override
  String submittedCount(int n, int total) {
    return '$total kişiden $n teslim etti';
  }

  @override
  String get submittedSection => 'Teslim edenler';

  @override
  String get notSubmittedSection => 'Teslim etmeyenler';

  @override
  String get gradeAction => 'Notlandır';

  @override
  String get gradeSubmission => 'Teslimi notlandır';

  @override
  String scoreInvalid(String max) {
    return '0 ile $max arasında bir sayı girin';
  }

  @override
  String get graded => 'Not kaydedildi';

  @override
  String get noAssignedClasses => 'Henüz bir sınıfa atanmadınız';

  @override
  String get timetable => 'Ders programı';

  @override
  String get grades => 'Notlar';

  @override
  String get overall => 'Genel';

  @override
  String get noGrades => 'Henüz not yok';

  @override
  String get certificates => 'Belgeler';

  @override
  String get attendance => 'Yoklama';

  @override
  String attStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'present': 'Geldi',
      'absent': 'Gelmedi',
      'late': 'Geç kaldı',
      'excused': 'İzinli',
      'unexcused': 'İzinsiz',
      'excused_approved': 'Onaylı devamsızlık',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get noAttendance => 'Yoklama kaydı yok';

  @override
  String get takeAttendance => 'Yoklama al';

  @override
  String get selectClass => 'Sınıf seçin';

  @override
  String get wholeDay => 'Tüm gün';

  @override
  String get allPresent => 'Herkes burada';

  @override
  String get saveAttendance => 'Yoklamayı kaydet';

  @override
  String get attendanceSaved => 'Yoklama kaydedildi';

  @override
  String get lockedApproved => 'Onaylı devamsızlık — değiştirilemez';

  @override
  String get pendingRequestBadge => 'Devamsızlık talebi bekliyor';

  @override
  String get attendanceHint =>
      'Herkes geldi olarak başlar. İstisna için öğrenciye dokunun.';

  @override
  String get absenceRequests => 'Devamsızlık talepleri';

  @override
  String get newAbsenceRequest => 'Yeni devamsızlık talebi';

  @override
  String get emergencyAbsence => 'Bugün acil devamsızlık';

  @override
  String get emergencyTitle => 'Acil devamsızlık (bugün)';

  @override
  String get emergencyExplanation =>
      'Bunu yalnızca bugün beklenmedik bir devamsızlık için kullanın. Önceden yapılan talep olarak değil, acil olarak kaydedilir ve okul karar verir.';

  @override
  String advanceExplanation(int days, String date) {
    return 'Önceden talepler devamsızlıktan en az $days gün önce gönderilmelidir. Seçebileceğiniz en erken tarih $date.';
  }

  @override
  String get absenceDate => 'Devamsızlık tarihi';

  @override
  String get chooseDate => 'Tarih seçin';

  @override
  String get reasonLabel => 'Neden';

  @override
  String reasonName(String reason) {
    String _temp0 = intl.Intl.selectLogic(reason, {
      'illness': 'Hastalık',
      'doctor_visit': 'Doktor kontrolü',
      'family': 'Ailevi durum',
      'travel': 'Seyahat',
      'official_appointment': 'Resmî randevu',
      'personal': 'Kişisel durum',
      'other': 'Diğer neden',
    });
    return '$_temp0';
  }

  @override
  String get explanationLabel => 'Ayrıntılı açıklama';

  @override
  String get explanationHint => 'Devamsızlığın nedenini açıklayın';

  @override
  String get documentRequiredHint =>
      'Bu neden için destekleyici bir belge (ör. doktor raporu) gereklidir.';

  @override
  String get documentOptionalHint =>
      'Bir fotoğraf veya doktor raporu ekleyebilirsiniz (yalnızca sorumlu okul personeli görebilir).';

  @override
  String get scopeLabel => 'Devamsızlık';

  @override
  String get fullDay => 'Tüm gün';

  @override
  String get specificLecture => 'Tek bir ders';

  @override
  String get chooseLecture => 'Dersi seçin';

  @override
  String get noLecturesOnDate => 'Bu tarihte ders yok';

  @override
  String lectureLabel(String subject, String time) {
    return '$subject • $time';
  }

  @override
  String get saveDraft => 'Taslak olarak kaydet';

  @override
  String get submitRequest => 'Talebi gönder';

  @override
  String get requestSubmitted => 'Talep gönderildi. Karar size bildirilecek.';

  @override
  String get draftSaved => 'Taslak kaydedildi';

  @override
  String get keptOnDevice =>
      'Gönderilemedi. Talebiniz bu cihazda saklandı — çevrimiçi olduğunuzda tekrar deneyin.';

  @override
  String get restoredDraft => 'Henüz göndermediğiniz talebi geri yükledik.';

  @override
  String get discardDraft => 'Vazgeç';

  @override
  String absStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'draft': 'Taslak',
      'submitting': 'Gönderiliyor…',
      'pending': 'Bekliyor',
      'approved': 'Onaylandı',
      'rejected': 'Reddedildi',
      'cancelled': 'İptal edildi',
      'needs_admin_review': 'Yönetim incelemesi gerekli',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get emergencyBadge => 'Acil';

  @override
  String get decisionNote => 'Karar notu';

  @override
  String get history => 'Geçmiş';

  @override
  String eventAction(String action) {
    String _temp0 = intl.Intl.selectLogic(action, {
      'draft_saved': 'Taslak kaydedildi',
      'submitted': 'Gönderildi',
      'approved': 'Onaylandı',
      'rejected': 'Reddedildi',
      'cancelled': 'İptal edildi',
      'reopened': 'İnceleme için yeniden açıldı',
      'other': '$action',
    });
    return '$_temp0';
  }

  @override
  String get cancelRequest => 'Talebi iptal et';

  @override
  String get cancelRequestConfirm => 'Bu devamsızlık talebi iptal edilsin mi?';

  @override
  String get requestCancelled => 'Talep iptal edildi';

  @override
  String get sendDraft => 'Bu taslağı gönder';

  @override
  String get noRequests => 'Devamsızlık talebi yok';

  @override
  String get studentsCannotSubmit =>
      'Kurumunuzda devamsızlık taleplerini veliler gönderir.';

  @override
  String get pendingReviews => 'İncelenecek talepler';

  @override
  String get approve => 'Onayla';

  @override
  String get reject => 'Reddet';

  @override
  String get approveConfirm =>
      'Bu devamsızlık onaylansın mı? Onaylı devamsızlık olarak kaydedilecek.';

  @override
  String get rejectReason => 'Ret nedeni';

  @override
  String get noteOptional => 'Not (isteğe bağlı)';

  @override
  String get decisionSaved => 'Karar kaydedildi';

  @override
  String submittedBy(String name) {
    return 'Gönderen: $name';
  }

  @override
  String decidedBy(String name) {
    return 'Karar veren: $name';
  }

  @override
  String get filterOpen => 'Açık';

  @override
  String get filterAll => 'Tümü';

  @override
  String get exams => 'Sınavlar';

  @override
  String get noExams => 'Sınav yok';

  @override
  String examWindow(String start, String end) {
    return '$start → $end';
  }

  @override
  String durationMinutes(int min) {
    return '$min dakika';
  }

  @override
  String attemptsUsed(int used, int max) {
    return 'Deneme: $used / $max';
  }

  @override
  String get startExam => 'Sınava başla';

  @override
  String get startExamConfirm =>
      'Başladığınız anda süre işlemeye başlar. Şimdi başlansın mı?';

  @override
  String timeLeft(String time) {
    return 'Kalan süre $time';
  }

  @override
  String autosaved(String time) {
    return 'Kaydedildi $time';
  }

  @override
  String get autosaveFailed => 'Kaydedilmedi — yeniden denenecek';

  @override
  String get submitExam => 'Sınavı teslim et';

  @override
  String get submitExamConfirm =>
      'Cevaplarınız teslim edilsin mi? Sonrasında değiştiremezsiniz.';

  @override
  String get examSubmitted => 'Sınav teslim edildi';

  @override
  String get examTimeUp => 'Süre doldu. Cevaplarınız teslim edildi.';

  @override
  String get trueLabel => 'Doğru';

  @override
  String get falseLabel => 'Yanlış';

  @override
  String get uploadAnswerFile => 'Dosya yükle';

  @override
  String get examNotOpen => 'Bu sınav şu anda açık değil';

  @override
  String yourScore(String score, String total) {
    return 'Puanınız: $score / $total';
  }

  @override
  String get awaitingResults =>
      'Teslim edildi — sonuçları öğretmen yayınlayacak';

  @override
  String questionN(int n, int total) {
    return 'Soru $n / $total';
  }

  @override
  String pointsN(String points) {
    return '$points puan';
  }

  @override
  String get announcements => 'Duyurular';

  @override
  String get noAnnouncements => 'Duyuru yok';

  @override
  String get newAnnouncement => 'Yeni duyuru';

  @override
  String get bodyLabel => 'Metin';

  @override
  String get audience => 'Alıcı';

  @override
  String get wholeInstitution => 'Tüm kurum';

  @override
  String get announcementPublished => 'Duyuru yayınlandı';

  @override
  String get messages => 'Mesajlar';

  @override
  String get noConversations => 'Konuşma yok';

  @override
  String get newMessage => 'Yeni mesaj';

  @override
  String get typeMessage => 'Bir mesaj yazın…';

  @override
  String get reportMessage => 'Mesajı bildir';

  @override
  String get reportReason => 'Bu mesajı neden bildiriyorsunuz?';

  @override
  String get reported => 'Teşekkürler. Yönetim inceleyecek.';

  @override
  String get chooseContact => 'Bir kişi seçin';

  @override
  String get settings => 'Ayarlar';

  @override
  String get profile => 'Profil';

  @override
  String get language => 'Dil';

  @override
  String get notificationSettings => 'Bildirimler';

  @override
  String get notificationSettingsHint =>
      'Bazı önemli bildirimler (kararlar, devamsızlıklar, program değişiklikleri) her zaman gönderilir.';

  @override
  String notifType(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'assignment_created': 'Yeni ödev',
      'assignment_updated': 'Ödev değişti',
      'assignment_due_soon': 'Ödev teslimi yaklaşıyor',
      'assignment_graded': 'Ödev notlandırıldı',
      'submission_received': 'Teslim alındı',
      'timetable_changed': 'Program değişiklikleri',
      'announcement': 'Duyurular',
      'absence_recorded': 'Devamsızlık kaydı',
      'absence_request_submitted': 'Yeni devamsızlık talepleri',
      'absence_request_decided': 'Devamsızlık talebi kararları',
      'absence_request_reopened': 'Talep yeniden açıldı',
      'absence_request_cancelled': 'Talep iptal edildi',
      'absence_approved_info': 'Onaylı devamsızlıklar',
      'exam_scheduled': 'Sınav takvimi',
      'exam_results': 'Sınav sonuçları',
      'exam_needs_grading': 'Notlandırılacak sınavlar',
      'grade_published': 'Yeni notlar',
      'message': 'Mesajlar',
      'admin_message': 'Yönetim mesajları',
      'message_reported': 'Bildirilen mesajlar',
      'registration_pending': 'Onay bekleyen kayıtlar',
      'account_approved': 'Hesap onaylandı',
      'parent_link_verified': 'Çocuk bağlantısı doğrulandı',
      'certificate_issued': 'Belgeler',
      'other': '$type',
    });
    return '$_temp0';
  }

  @override
  String get pushUnavailable =>
      'Bu sürümde anlık bildirimler yapılandırılmamış; uygulama açıkken yeni bildirimleri kontrol eder.';

  @override
  String get overview => 'Genel bakış';

  @override
  String get statStudents => 'Öğrenciler';

  @override
  String get statTeachers => 'Öğretmenler';

  @override
  String get statParents => 'Veliler';

  @override
  String get statSections => 'Şubeler';

  @override
  String get statPendingAccounts => 'Onay bekleyen hesaplar';

  @override
  String get statPendingAbsences => 'Devamsızlık talepleri';

  @override
  String get statUpcomingExams => 'Yaklaşan sınavlar';

  @override
  String get statAssignments7d => 'Ödevler (7 gün)';

  @override
  String get statReports => 'Bildirilen mesajlar';

  @override
  String get attendanceToday => 'Bugünkü yoklama';

  @override
  String attendanceRate(String rate) {
    return 'Katılım oranı %$rate';
  }

  @override
  String get errInvalidCredentials => 'E-posta/telefon veya şifre hatalı';

  @override
  String get errLoginLocked =>
      'Çok fazla başarısız deneme. 15 dakika sonra tekrar deneyin.';

  @override
  String get errChooseInstitution => 'Devam etmek için kurumunuzu seçin';

  @override
  String get errAccountPending => 'Hesabınız yönetimin onayını bekliyor';

  @override
  String get errAccountInactive =>
      'Bu hesap aktif değil. Yönetimle iletişime geçin.';

  @override
  String get errInstitutionSuspended => 'Bu kurumun erişimi askıya alındı';

  @override
  String get errInvalidCode => 'Kod hatalı veya süresi dolmuş';

  @override
  String get errOtpRateLimited => 'Çok fazla kod istendi. 10 dakika bekleyin.';

  @override
  String get errRegistrationClosed =>
      'Bu kurum kendi kendine kaydı kabul etmiyor';

  @override
  String get errDuplicateAccount =>
      'Bu e-posta veya telefonla bir hesap zaten var';

  @override
  String get errWeakPassword =>
      'Şifre harf ve rakam içeren en az 8 karakter olmalıdır';

  @override
  String get errWrongPassword => 'Mevcut şifre hatalı';

  @override
  String errLeadTimeNotMet(String date) {
    return 'Önceden talepler daha erken gönderilmelidir. Mümkün olan en erken tarih $date.';
  }

  @override
  String get errLeadTimeEmergencyHint =>
      'Bugünkü devamsızlık için “Bugün acil devamsızlık” seçeneğini kullanın.';

  @override
  String get errDocumentRequired =>
      'Bu neden için lütfen destekleyici bir belge ekleyin';

  @override
  String get errDuplicateRequest =>
      'Bu tarih için zaten bir devamsızlık talebi var';

  @override
  String get errAlreadyDecided =>
      'Bu talep hakkında başka biri zaten karar verdi';

  @override
  String get errNotAssignedToSection => 'Bu sınıfa atanmadınız';

  @override
  String get errEmergencyNotAllowed => 'Kurumunuz acil talepleri kabul etmiyor';

  @override
  String get errEmergencyTodayOnly => 'Acil talepler yalnızca bugün içindir';

  @override
  String get errDateInPast => 'Tarih geçmişte';

  @override
  String get errStudentsCannotSubmit =>
      'Bu kurumda devamsızlık taleplerini yalnızca veliler gönderebilir';

  @override
  String get errNotYourChild => 'Bu öğrencinin doğrulanmış velisi değilsiniz';

  @override
  String get errRejectionNoteRequired => 'Ret nedenini yazın';

  @override
  String get errCannotCancel => 'Bu talep artık iptal edilemez';

  @override
  String get errPeriodNotOnDate => 'Bu ders seçilen tarihte yapılmıyor';

  @override
  String get errAdminReviewRequired =>
      'Bu talep hakkında artık yalnızca yönetim karar verebilir';

  @override
  String get errNotReviewer => 'Bu talepten siz sorumlu değilsiniz';

  @override
  String get errFileType =>
      'Dosya türüne izin verilmiyor. Resim, PDF, Word veya Excel kullanın.';

  @override
  String get errFileTooLarge => 'Dosya çok büyük (en fazla 15 MB)';

  @override
  String get errFileAccessDenied => 'Bu dosyayı açma izniniz yok';

  @override
  String get errAlreadyGraded => 'Bu teslim zaten notlandırıldı';

  @override
  String get errScoreAboveMax => 'Puan en yüksek değerin üzerinde';

  @override
  String get errDueInPast => 'Teslim tarihi gelecekte olmalıdır';

  @override
  String get errExamNotStarted => 'Sınav henüz başlamadı';

  @override
  String get errExamEnded => 'Sınav sona erdi';

  @override
  String get errNoAttemptsLeft => 'Deneme hakkınız kalmadı';

  @override
  String get errAttemptClosed => 'Bu deneme kapandı';

  @override
  String get errMessagingNotAllowed => 'Bu kişiye mesaj gönderemezsiniz';

  @override
  String get errFutureDate => 'Gelecek bir tarih için yoklama alınamaz';

  @override
  String get errStudentNotEnrolled => 'Öğrenci bir sınıfa kayıtlı değil';

  @override
  String get errValidation => 'Bazı alanlar geçersiz. Formu kontrol edin.';

  @override
  String get errForbidden => 'Bu işlem için yetkiniz yok';

  @override
  String get errNotFound => 'Bulunamadı — kaldırılmış olabilir';

  @override
  String get errSessionExpired =>
      'Oturumunuz sona erdi. Lütfen tekrar giriş yapın.';

  @override
  String get errTooManyRequests =>
      'Çok fazla istek. Biraz bekleyip tekrar deneyin.';

  @override
  String get errServer =>
      'Sunucuda bir sorun oluştu. Lütfen daha sonra tekrar deneyin.';

  @override
  String get errNetwork =>
      'Bağlantı yok. İnternetinizi kontrol edip tekrar deneyin.';

  @override
  String get errTimeout => 'Sunucu çok geç yanıt verdi. Tekrar deneyin.';

  @override
  String get errStale => 'Bu öğe bu arada değişti. Yeniden yüklendi.';

  @override
  String get errGeneric => 'Bir şeyler ters gitti';

  @override
  String get continueWithGoogle => 'Google ile devam et';

  @override
  String get googleFirstTimeHint =>
      'İlk kez mi? Google ile devam et ve bize kim olduğunu söyle.';

  @override
  String get otherSignInOptions => 'veya e-posta ya da telefonla giriş yap';

  @override
  String get whoAreYouTitle => 'Sen kimsin?';

  @override
  String whoAreYouHint(String name) {
    return 'Hoş geldin $name! Hesabını tamamlamak için seni tanımlayanı seç.';
  }

  @override
  String googleAccountLine(String email) {
    return 'Google hesabı: $email';
  }

  @override
  String roleCardTitle(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'Veliyim',
      'student': 'Öğrenciyim',
      'teacher': 'Öğretmen / öğretim üyesiyim',
      'staff': 'İdari personelim',
      'principal': 'Okul veya üniversite yöneticisiyim',
      'other': '$role',
    });
    return '$_temp0';
  }

  @override
  String roleCardHint(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'Çocuklarının devamını, notlarını ve ödevlerini takip et',
      'student': 'Ders programın, ödevlerin, sınavların ve notların',
      'teacher': 'Sınıfların, derslerin, yoklama ve ödevler',
      'staff': 'Okulunun veya üniversitenin yönetimine yardım et',
      'principal': 'Kurumunu platforma kaydet ve başla',
      'other': '',
    });
    return '$_temp0';
  }

  @override
  String signupFormTitle(String role) {
    String _temp0 = intl.Intl.selectLogic(role, {
      'parent': 'Veli kaydı',
      'student': 'Öğrenci kaydı',
      'teacher': 'Öğretmen kaydı',
      'doctor': 'Öğretim üyesi kaydı',
      'staff': 'Personel kaydı',
      'principal': 'Okulunu veya üniversiteni kaydet',
      'other': 'Hesap oluştur',
    });
    return '$_temp0';
  }

  @override
  String get yourInstitution => 'Okulun veya üniversiten';

  @override
  String get institutionSearchLabel => 'Ad veya şehirle ara';

  @override
  String get institutionSearchHint => 'En az 2 harf yaz';

  @override
  String get institutionSearchEmpty =>
      'Sonuç yok. Adı kontrol et veya kurumuna uygulamadan kayıt kabul edip etmediğini sor.';

  @override
  String institutionType(String type) {
    String _temp0 = intl.Intl.selectLogic(type, {
      'university': 'Üniversite',
      'other': 'Okul',
    });
    return '$_temp0';
  }

  @override
  String get changeInstitution => 'Değiştir';

  @override
  String get chooseInstitutionRequired =>
      'Arama sonuçlarından okulunu veya üniversiteni seç';

  @override
  String get doctorAtUniversity =>
      'Üniversitede hesabın \"Öğretim üyesi\" olarak görünür.';

  @override
  String get yourDetails => 'Bilgilerin';

  @override
  String get fullNameInvalid => 'Tam adını yaz (en az 3 harf)';

  @override
  String get studentNoHint => 'Biliyorsan doğrulamayı hızlandırır';

  @override
  String get childrenTitle => 'Çocukların';

  @override
  String get childrenExplain =>
      'Her çocuğun öğrenci numarasını ve doğum tarihini ekle. Çocukların okul doğruladıktan sonra uygulamada görünür.';

  @override
  String get addChild => 'Çocuk ekle';

  @override
  String childNumber(int n) {
    return '$n. çocuk';
  }

  @override
  String get removeChild => 'Kaldır';

  @override
  String get dateOfBirth => 'Doğum tarihi';

  @override
  String get pickDate => 'Tarih seç';

  @override
  String get relationLabel => 'Yakınlık';

  @override
  String relationName(String relation) {
    String _temp0 = intl.Intl.selectLogic(relation, {
      'father': 'Baba',
      'mother': 'Anne',
      'other': 'Vasi',
    });
    return '$_temp0';
  }

  @override
  String get noChildrenError => 'En az bir çocuk ekle';

  @override
  String get tooManyChildren => 'En fazla 10 çocuk ekleyebilirsin';

  @override
  String get childDobRequired => 'Doğum tarihini seç';

  @override
  String get childDobFuture => 'Doğum tarihi geçmişte olmalı';

  @override
  String get childDuplicate => 'Bu öğrenci numarası tekrarlanıyor';

  @override
  String get newInstitutionInfo =>
      'Platform ekibi başvurunu inceler ve kurumunu etkinleştirir. Ardından yönetici olarak girip öğretmen ve öğrencileri eklersin.';

  @override
  String get newInstitutionName => 'Okul veya üniversite adı';

  @override
  String get newInstitutionNameInvalid => 'Kurum adını yaz (en az 3 harf)';

  @override
  String get institutionTypeLabel => 'Tür';

  @override
  String get country => 'Ülke';

  @override
  String get city => 'Şehir';

  @override
  String get institutionPhone => 'Kurum telefonu';

  @override
  String get address => 'Adres';

  @override
  String get signupSubmit => 'Talebi gönder';

  @override
  String get pendingTitle => 'Talebin inceleniyor';

  @override
  String pendingByInstitution(String name) {
    return '$name yönetimi talebini inceleyecek. Onaylanır onaylanmaz Google ile giriş yapabilirsin.';
  }

  @override
  String get pendingGeneric =>
      'Okulunun veya üniversitenin yönetimi (yeni bir kurumsa platform ekibi) talebini inceleyecek. Onaylanınca giriş yapabilirsin.';

  @override
  String pendingByPlatform(String name) {
    return 'Geleceğin Öğrencileri platform ekibi $name başvurusunu inceleyecek. Onaydan sonra yönetici olarak girip ekibini eklemeye başlarsın.';
  }

  @override
  String pendingAs(String role) {
    return 'Kayıt türü: $role';
  }

  @override
  String childFound(String no) {
    return 'No. $no: bulundu — okul doğruladıktan sonra görünür';
  }

  @override
  String childNotFound(String no) {
    return 'No. $no: bulunamadı — numarayı ve doğum tarihini kontrol et veya okula başvur';
  }

  @override
  String get checkAgain => 'Tekrar kontrol et';

  @override
  String get stillPending => 'Talebin hâlâ inceleniyor';

  @override
  String get errSignupExpired =>
      'Kayıt süresi doldu. Tekrar Google ile devam et.';

  @override
  String get errInstitutionNotFound => 'Bu kurum bulunamadı veya etkin değil';

  @override
  String get errNewInstitutionRequired =>
      'Okulunun veya üniversitenin bilgilerini gir';

  @override
  String get errSignupRequired =>
      'Henüz hesap yok. Oluşturmak için kim olduğunu seç.';

  @override
  String get studentNoTakenNote =>
      'Girdiğin öğrenci numarası başka birine ait olduğu için kaydedilmedi. Numaranı okulun verecek.';
}
