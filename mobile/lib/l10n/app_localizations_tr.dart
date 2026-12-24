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
      'institution_application': 'Yeni kurum başvuruları',
      'institution_approved': 'Kurum onaylandı',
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

  @override
  String substituteName(String name) {
    return 'Vekil öğretmen: $name';
  }

  @override
  String get substituteAssigned => 'Vekil öğretmen';

  @override
  String get freePeriod => 'Boş ders';

  @override
  String get teacherAbsentNoCover => 'Öğretmen yok — henüz vekil yok';

  @override
  String get coveredBySubstitute => 'Vekil öğretmen giriyor';

  @override
  String get yourAbsenceNoCover => 'Devamsızlığınız kayıtlı — vekil bekleniyor';

  @override
  String get coverLesson => 'Vekalet dersi';

  @override
  String coveringFor(String name) {
    return '$name yerine';
  }

  @override
  String get myCovers => 'Vekalet derslerim';

  @override
  String get noCovers => 'Yaklaşan vekalet dersi yok';

  @override
  String upcomingCovers(int count) {
    return '$count yaklaşan vekalet dersiniz var';
  }

  @override
  String get thisWeek => 'Bu hafta';

  @override
  String get previousWeek => 'Önceki hafta';

  @override
  String get nextWeek => 'Sonraki hafta';

  @override
  String get substitutions => 'Vekalet dersleri';

  @override
  String get substitutionsToday => 'Bugünkü vekalet dersleri';

  @override
  String get noSubstitutions => 'Bu gün vekalet dersi yok';

  @override
  String openCoversCount(int count) {
    return 'Vekili olmayan $count ders';
  }

  @override
  String get absentTeacher => 'Gelmeyen öğretmen';

  @override
  String substitutionStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'assigned': 'Vekil var',
      'free_period': 'Boş ders',
      'open': 'Vekil yok',
      'cancelled': 'İptal',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get teacherAbsenceNew => 'Öğretmen devamsızlığı kaydet';

  @override
  String get selectTeacher => 'Öğretmeni seçin';

  @override
  String get fromDate => 'Başlangıç';

  @override
  String get toDate => 'Bitiş';

  @override
  String get chosenPeriods => 'Seçili dersler';

  @override
  String get autoAssignHint =>
      'Her ders için uygun bir vekil öğretmen otomatik aranır ve öğrencilere bildirilir.';

  @override
  String get registerAbsence => 'Devamsızlığı kaydet';

  @override
  String get registerAnother => 'Başka bir kayıt';

  @override
  String absenceResult(int lessons, int assigned, int open) {
    return '$lessons ders, $assigned derse vekil bulundu, $open ders vekilsiz kaldı';
  }

  @override
  String get absenceNoLessons => 'Bu öğretmenin seçilen tarihlerde dersi yok';

  @override
  String get openCoversHint =>
      'Kalan dersler için web panelinden vekil atayın veya boş ders yapın.';

  @override
  String get errChooseTeacher => 'Öğretmeni seçin';

  @override
  String get errEndBeforeStart => 'Bitiş tarihi başlangıçtan önce olamaz';

  @override
  String get errRangeTooLong => 'Tek seferde en fazla 120 gün';

  @override
  String get errChoosePeriods => 'En az bir ders seçin';

  @override
  String get errTextTooLong => 'Metin çok uzun';

  @override
  String get errAbsenceOverlaps =>
      'Bu öğretmenin bu tarihlerde zaten bir devamsızlığı var';

  @override
  String get errTeacherNotAvailable => 'Bu öğretmen o saatte müsait değil';

  @override
  String get gpa => 'Genel not ortalaması (GNO)';

  @override
  String totalCredits(String credits) {
    return 'Toplam kredi: $credits';
  }

  @override
  String creditsValue(String credits) {
    return 'Kredi: $credits';
  }

  @override
  String gradePointsValue(String points) {
    return 'Not puanı: $points';
  }

  @override
  String get fees => 'Taksitler';

  @override
  String get invoices => 'Faturalar';

  @override
  String get noInvoices => 'Fatura yok';

  @override
  String get feesBalance => 'Kalan borç';

  @override
  String get feesBilled => 'Tahakkuk';

  @override
  String get feesPaid => 'Ödenen';

  @override
  String get feesDiscount => 'İndirim';

  @override
  String get feesOverdue => 'Gecikmiş';

  @override
  String get feesTotal => 'Tutar';

  @override
  String get feesRemaining => 'Kalan';

  @override
  String nextDue(String date) {
    return 'Sonraki vade: $date';
  }

  @override
  String invoiceStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'unpaid': 'Ödenmedi',
      'partially_paid': 'Kısmen ödendi',
      'paid': 'Ödendi',
      'overdue': 'Gecikmiş',
      'cancelled': 'İptal',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get paymentHistory => 'Ödeme geçmişi';

  @override
  String receiptNo(String no) {
    return 'Makbuz $no';
  }

  @override
  String paymentMethod(String method) {
    String _temp0 = intl.Intl.selectLogic(method, {
      'cash': 'Nakit',
      'bank': 'Banka havalesi',
      'card': 'Kart',
      'online': 'Online',
      'other': '$method',
    });
    return '$_temp0';
  }

  @override
  String get bus => 'Servis';

  @override
  String get noBus => 'Okul servisine kayıtlı değil';

  @override
  String get busStop => 'Durak';

  @override
  String get pickupTime => 'Biniş';

  @override
  String get dropoffTime => 'İniş';

  @override
  String get driver => 'Şoför';

  @override
  String get busEscort => 'Refakatçi';

  @override
  String get callDriver => 'Şoförü ara';

  @override
  String get todayTrips => 'Bugünkü seferler';

  @override
  String get noTripsToday => 'Bugün henüz sefer başlamadı';

  @override
  String get routeStops => 'Hat durakları';

  @override
  String tripDirection(String direction) {
    String _temp0 = intl.Intl.selectLogic(direction, {
      'to_school': 'Okula',
      'from_school': 'Okuldan',
      'other': '$direction',
    });
    return '$_temp0';
  }

  @override
  String tripStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'in_progress': 'Yolda',
      'completed': 'Sefer tamamlandı',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String riderStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'boarded': 'Bindi',
      'dropped_off': 'İndi',
      'absent': 'Gelmedi',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String busDelay(int minutes, String message) {
    return '$minutes dk gecikme $message';
  }

  @override
  String get library => 'Kütüphane';

  @override
  String get catalog => 'Katalog';

  @override
  String get myLibrary => 'Kitaplarım';

  @override
  String get searchBooks => 'Başlık, yazar veya ISBN ile ara';

  @override
  String get ebooksOnly => 'Yalnızca e-kitaplar';

  @override
  String get noBooks => 'Kitap bulunamadı';

  @override
  String copiesAvailable(int count) {
    return '$count kopya mevcut';
  }

  @override
  String get allCopiesOut => 'Tüm kopyalar ödünçte';

  @override
  String get ebook => 'E-kitap';

  @override
  String get borrowedByMe => 'Sizde';

  @override
  String get reservedByMe => 'Ayrıldı';

  @override
  String get readyForPickup => 'Teslim almaya hazır';

  @override
  String get readOnline => 'Oku';

  @override
  String get reserveBook => 'Ayırt';

  @override
  String get reservationReady => 'Kitap kütüphanede sizin için ayrıldı';

  @override
  String reservationWaiting(int position) {
    return 'Ayrıldı — sırada $position. sıradasınız';
  }

  @override
  String get noLoans => 'Ödünç veya ayırtma yok';

  @override
  String loansLimit(int active, int max) {
    return 'Ödünçte: $active / $max';
  }

  @override
  String get myLoans => 'Ödünç aldıklarım';

  @override
  String get myReservations => 'Ayırttıklarım';

  @override
  String queuePosition(int position) {
    return 'Sıra: $position';
  }

  @override
  String get cancelReservationQ => 'Ayırtma iptal edilsin mi?';

  @override
  String loanOverdue(int days) {
    return '$days gün gecikti';
  }

  @override
  String get loanDueSoon => 'Yakında iade';

  @override
  String get loanReturned => 'İade edildi';

  @override
  String get loanActive => 'Ödünçte';

  @override
  String get renew => 'Uzat';

  @override
  String renewQ(String title) {
    return '\"$title\" uzatılsın mı?';
  }

  @override
  String get loanRenewed => 'Ödünç süresi uzatıldı';

  @override
  String get requestLeave => 'İzin talebi';

  @override
  String get myLeaves => 'İzinlerim';

  @override
  String get leaveRequests => 'İzin talepleri';

  @override
  String get noLeaves => 'İzin talebi yok';

  @override
  String get noPendingLeaves => 'Bekleyen talep yok';

  @override
  String annualLeaveBalance(int year) {
    return '$year yıllık izin bakiyesi';
  }

  @override
  String get leaveAllowance => 'Hak';

  @override
  String get leaveUsed => 'Kullanılan';

  @override
  String get leavePending => 'Bekleyen';

  @override
  String leaveAvailable(int days) {
    return 'Kullanılabilir: $days gün';
  }

  @override
  String daysCount(int count) {
    return '$count gün';
  }

  @override
  String leaveKind(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'annual': 'Yıllık',
      'sick': 'Hastalık',
      'emergency': 'Acil',
      'unpaid': 'Ücretsiz',
      'other': '$kind',
    });
    return '$_temp0';
  }

  @override
  String leaveStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'Bekliyor',
      'approved': 'Onaylandı',
      'rejected': 'Reddedildi',
      'cancelled': 'İptal',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get cancelLeaveQ => 'Bu izin talebi iptal edilsin mi?';

  @override
  String get leaveSent => 'İzin talebi gönderildi';

  @override
  String approveLeaveQ(String name) {
    return '$name adlı kişinin izni onaylansın mı?';
  }

  @override
  String get rejectionNote => 'Ret gerekçesi';

  @override
  String get leaveApproved => 'Onaylandı';

  @override
  String get leaveRejected => 'Reddedildi';

  @override
  String get errLeaveInPast => 'Planlı izin geçmişte başlayamaz';

  @override
  String get errLeaveSpansYears => 'Yılbaşını aşan izni iki talebe bölün';

  @override
  String get errInsufficientLeave => 'Yeterli yıllık izin yok';

  @override
  String get errOverlappingLeave => 'Bu tarihlerde zaten izniniz var';

  @override
  String get errCannotDecideOwn => 'Kendi talebinize karar veremezsiniz';

  @override
  String get roomBooking => 'Salon / laboratuvar ayırt';

  @override
  String get roomAvailability => 'Müsaitlik';

  @override
  String get myBookings => 'Rezervasyonlarım';

  @override
  String get allRooms => 'Tümü';

  @override
  String roomKind(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'classroom': 'Sınıf',
      'hall': 'Salon',
      'lab': 'Laboratuvar',
      'other': 'Diğer',
    });
    return '$_temp0';
  }

  @override
  String get noRooms => 'Salon yok';

  @override
  String capacityValue(int count) {
    return 'Kapasite $count';
  }

  @override
  String get freeAllDay => 'Tüm gün boş';

  @override
  String busySlots(int count) {
    return '$count dolu zaman';
  }

  @override
  String get lessonLabel => 'Ders';

  @override
  String get bookThisRoom => 'Ayırt';

  @override
  String get bookRoom => 'Rezervasyonu onayla';

  @override
  String get startTime => 'Başlangıç';

  @override
  String get endTime => 'Bitiş';

  @override
  String get bookingPurpose => 'Amaç';

  @override
  String get bookingConfirmed => 'Ayırtıldı';

  @override
  String get bookingPending => 'Rezervasyon gönderildi; onay bekleniyor';

  @override
  String bookingStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'Onay bekliyor',
      'approved': 'Onaylandı',
      'rejected': 'Reddedildi',
      'cancelled': 'İptal',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get noBookings => 'Yaklaşan rezervasyon yok';

  @override
  String get cancelBookingQ => 'Bu rezervasyon iptal edilsin mi?';

  @override
  String get longPressToCancel => 'İptal etmek için rezervasyona uzun basın';

  @override
  String get errEndTimeBeforeStart => 'Bitiş saati başlangıçtan sonra olmalı';

  @override
  String get errBookingConflict => 'Salon bu saatte dolu';

  @override
  String get errRoomInUseByTimetable => 'Bu saatte salonda ders var';

  @override
  String get errMaxLoans => 'Azami ödünç sayısına ulaştınız';

  @override
  String get errHasOverdueLoans => 'Önce geciken kitapları iade edin';

  @override
  String get errAlreadyBorrowed => 'Bu kitap zaten sizde';

  @override
  String get errAlreadyReserved => 'Bu kitabı zaten ayırttınız';

  @override
  String get errNoCopies => 'Uygun kopya yok';

  @override
  String get errBookReserved => 'Başka okuyucular bu kitabı bekliyor';

  @override
  String get errMaxRenewals => 'Ödünç en fazla iki kez uzatılabilir';

  @override
  String get errLoanOverdue => 'Geciken kitaplar yalnızca kütüphanede uzatılır';

  @override
  String get errDigitalOnly => 'Bu kitap yalnızca çevrim içi';

  @override
  String get errNoDigitalCopy => 'Bu kitabın dijital kopyası yok';

  @override
  String get signupWithPhone => 'Cep numarasıyla hesap oluştur';

  @override
  String get signupWithPhoneHint => 'Google gerekmez: cep numaran ve bir şifre';

  @override
  String get whoAreYouPhoneHint =>
      'Seni tanımlayanı seç, sonra bilgilerini ve cep numaranı gir.';

  @override
  String get useGoogleInstead => 'Ya da Google ile devam et';

  @override
  String get accountSection => 'Hesabın';

  @override
  String get accountSectionHint =>
      'Talebin onaylandığında bu numara ve şifreyle giriş yaparsın.';

  @override
  String get mobileNumber => 'Cep telefonu';

  @override
  String get phoneHelper =>
      'örn. +963912345678 veya 0912345678 (Suriye +963 otomatik eklenir)';

  @override
  String get phoneRequired => 'Cep numaranı gir';

  @override
  String get resendCode => 'Kodu tekrar gönder';

  @override
  String get codeNotSent => 'Önce kodu cep telefonuna gönder';

  @override
  String get codeInvalidFormat => '6 haneli kodu gir';

  @override
  String get emailInvalid => 'E-posta adresi geçerli değil';

  @override
  String get proofSection => 'Kim olduğunu kanıtla';

  @override
  String get proofSectionHint =>
      'Bu bilgiler yönetimin talebini hızlıca doğrulamasına yardımcı olur. Gönderdikten sonra belgelerinin fotoğraflarını yükleyebilirsin.';

  @override
  String get licenseNo => 'Okul / üniversite ruhsat numarası';

  @override
  String get employeeNo => 'Personel numarası';

  @override
  String get jobTitle => 'Görev unvanı';

  @override
  String get nationalId => 'Kimlik numarası';

  @override
  String get proofNote => 'Yönetime not';

  @override
  String get proofTooLong => 'Bu metin çok uzun';

  @override
  String get proofUploadTitle => 'Kimliğini kanıtlayan belgeler';

  @override
  String get proofUploadIntro =>
      'Belgelerinin fotoğraflarını veya PDF\'lerini yükle. İsteğe bağlıdır ama onayı çok hızlandırır.';

  @override
  String proofDeadline(String time) {
    return '$time saatine kadar yükleyebilirsin';
  }

  @override
  String proofKindName(String kind) {
    String _temp0 = intl.Intl.selectLogic(kind, {
      'id_card': 'Kimlik kartı',
      'certificate': 'Diploma / sertifika',
      'license': 'Okul veya üniversite ruhsatı',
      'appointment_letter': 'Atama yazısı veya sözleşme',
      'student_card': 'Öğrenci kartı',
      'family_book': 'Aile cüzdanı',
      'other': 'Diğer belge',
    });
    return '$_temp0';
  }

  @override
  String get proofAdd => 'Ekle';

  @override
  String proofUploadedTitle(int count) {
    return 'Yüklenen belgeler ($count)';
  }

  @override
  String get proofUploadedOk => 'Belge yüklendi';

  @override
  String get proofDone => 'Devam';

  @override
  String get proofLater => 'Sonra';

  @override
  String get proofClosed =>
      'Bu talep için artık belge yüklenemez. Yönetim seninle iletişime geçebilir.';

  @override
  String get proofLimitReached => 'Sınıra ulaştın (10 belge).';

  @override
  String get uploadProofButton => 'Kanıt belgelerini yükle';

  @override
  String pendingLoginWithPhone(String phone) {
    return 'Onaydan sonra $phone ve seçtiğin şifreyle giriş yap.';
  }

  @override
  String pendingInstitutionReviews(String name) {
    return '$name yönetimi talebini inceleyecek.';
  }

  @override
  String get errProofExpired =>
      'Belge yükleme süresi doldu (kayıttan 2 saat sonra).';

  @override
  String get errProofFileType => 'Yalnızca fotoğraf veya PDF dosyaları';

  @override
  String get errTooManyFiles =>
      'Çok fazla dosya: tek seferde 5, talep başına 10.';

  @override
  String get errRequestNotPending =>
      'Talebin zaten sonuçlandı; belge eklenemez.';

  @override
  String get ownNavHome => 'Panom';

  @override
  String get ownNavApplications => 'Başvurular';

  @override
  String get ownNavTeachers => 'Öğretmenler';

  @override
  String get ownNavInstitutions => 'Kurumlar';

  @override
  String ownStat(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'pending_applications': 'Yeni kurum başvuruları',
      'schools': 'Okullar',
      'universities': 'Üniversiteler',
      'teachers': 'Öğretmenler',
      'students': 'Öğrenciler',
      'parents': 'Veliler',
      'active_today': 'Bugün aktif',
      'active_7d': '7 günde aktif',
      'pending_users': 'Onay bekleyen hesaplar',
      'suspended_institutions': 'Askıya alınan kurumlar',
      'revenue_this_month': 'Bu ayki gelir',
      'revenue_total': 'Toplam gelir',
      'active_subscriptions': 'Aktif abonelikler',
      'subscriptions_ending_30d': '30 gün içinde biten abonelikler',
      'open_errors': 'Açık hatalar',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String ownPendingBanner(int count) {
    return '$count yeni kurum başvurusu sizi bekliyor';
  }

  @override
  String get ownReviewNow => 'Şimdi incele';

  @override
  String get ownGrowth => 'Yeni kullanıcılar, son 12 ay';

  @override
  String get ownTopInstitutions => 'En aktif kurumlar';

  @override
  String get ownRecentActivity => 'Son etkinlikler';

  @override
  String ownInstitutionCounts(int students, int teachers, int active) {
    return '$students öğrenci • $teachers öğretmen • bu hafta $active aktif';
  }

  @override
  String get ownNoApplications => 'Yeni başvuru yok';

  @override
  String get ownApplicant => 'Başvuran';

  @override
  String get ownInstitutionData => 'Kurum bilgileri';

  @override
  String get ownTypedProof => 'Yazılı kanıt';

  @override
  String get ownNoTypedProof => 'Başvuran yazılı kanıt girmedi';

  @override
  String get ownDocuments => 'Yüklenen belgeler';

  @override
  String get ownNoDocuments =>
      'Başvuran belge yüklemedi. Onaylamadan önce başka bir yolla doğrulayın.';

  @override
  String get ownLinksValid =>
      'Belge bağlantıları 5 dakika geçerlidir — süresi dolduysa “Yenile”ye dokunun.';

  @override
  String get ownRefresh => 'Yenile';

  @override
  String get ownApprove => 'Onayla';

  @override
  String get ownReject => 'Reddet';

  @override
  String get ownApproveTitle => 'Başvuruyu onayla';

  @override
  String get ownApproveInfo =>
      'Kurum ve müdürünün hesabı etkinleştirilir; müdüre kurum koduyla bildirim gider.';

  @override
  String get ownCode => 'Kurum kodu';

  @override
  String get ownCodeHint => 'Küçük harf, rakam ve tire (2–40)';

  @override
  String get ownCodeInvalid => 'Geçersiz kod';

  @override
  String get ownCodeTaken => 'Bu kod başka bir kurumda kullanılıyor';

  @override
  String get ownApproveNote => 'Not (isteğe bağlı)';

  @override
  String ownApproved(String name, String code) {
    return '$name onaylandı — kod: $code';
  }

  @override
  String get ownRejectTitle => 'Başvuruyu reddet';

  @override
  String get ownRejectReason => 'Ret nedeni';

  @override
  String get ownRejectTooShort => 'En az 3 karakterlik bir neden yazın';

  @override
  String ownRejected(String name) {
    return '$name reddedildi';
  }

  @override
  String get ownAlreadyDecided => 'Bu başvuru zaten karara bağlandı';

  @override
  String get ownNotFound => 'Başvuru bulunamadı';

  @override
  String get ownAppliedAt => 'Başvuru tarihi';

  @override
  String ownMethod(String method) {
    String _temp0 = intl.Intl.selectLogic(method, {
      'google': 'Google hesabı',
      'phone': 'Telefon numarası',
      'other': '$method',
    });
    return '$_temp0';
  }

  @override
  String get ownSignupMethod => 'Kayıt yöntemi';

  @override
  String get ownPhoneVerified => 'doğrulandı';

  @override
  String get ownPhoneUnverified => 'doğrulanmadı';

  @override
  String get ownName => 'Ad';

  @override
  String get ownPhone => 'Telefon';

  @override
  String get ownEmail => 'E-posta';

  @override
  String get ownType => 'Tür';

  @override
  String get ownPlace => 'Şehir';

  @override
  String get ownAddress => 'Adres';

  @override
  String ownInstStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'pending': 'Onay bekliyor',
      'rejected': 'Reddedildi',
      'active': 'Aktif',
      'suspended': 'Askıda',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String ownSubscription(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'trial': 'Deneme',
      'active': 'Abone',
      'past_due': 'Ödeme gecikti',
      'suspended': 'Abonelik askıda',
      'expired': 'Abonelik bitti',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get ownDecisionNote => 'Karar notu';

  @override
  String ownUserStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'active': 'Aktif',
      'pending': 'Onay bekliyor',
      'suspended': 'Askıda',
      'other': '$status',
    });
    return '$_temp0';
  }

  @override
  String get ownAll => 'Tümü';

  @override
  String get ownSchoolsFilter => 'Okullar';

  @override
  String get ownUniversitiesFilter => 'Üniversiteler';

  @override
  String get ownSearchTeachers =>
      'Ad, e-posta, telefon, branş veya kurum ile ara';

  @override
  String get ownSearchInstitutions => 'Ad veya kod ile ara';

  @override
  String ownShowing(int shown, int total) {
    return '$shown / $total';
  }

  @override
  String get ownNoTeachers => 'Öğretmen yok';

  @override
  String get ownNoInstitutions => 'Kurum yok';

  @override
  String ownTeacherSummary(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'total': 'Öğretmenler',
      'professors': 'Akademisyenler',
      'active': 'Aktif',
      'pending': 'Onay bekliyor',
      'active_7d': '7 günde aktif',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String ownWork(String key) {
    String _temp0 = intl.Intl.selectLogic(key, {
      'weekly_periods': 'Haftalık ders',
      'sections_count': 'Şubeler',
      'homework_30d': 'Ödev, 30 gün',
      'absences_90d': 'Devamsızlık, 90 gün',
      'covers_90d': 'Yerine ders, 90 gün',
      'homework_total': 'Ödevler',
      'exams_total': 'Sınavlar',
      'grades_entered': 'Girilen notlar',
      'attendance_records': 'Yoklama kayıtları',
      'ungraded_submissions': 'Notlanacak teslimler',
      'absence_requests_decided': 'Karar verilen izin talepleri',
      'other': '$key',
    });
    return '$_temp0';
  }

  @override
  String get ownLastActive => 'Son etkinlik';

  @override
  String get ownLastLogin => 'Son giriş';

  @override
  String get ownRegistered => 'Kayıt tarihi';

  @override
  String get ownNever => 'Hiç';

  @override
  String get ownSpecialization => 'Branş';

  @override
  String get ownMaxWeek => 'Haftalık azami ders';

  @override
  String get ownWorkDays => 'Çalışma günleri';

  @override
  String get ownAllDays => 'Her gün';

  @override
  String get ownProfile => 'Profil';

  @override
  String get ownTeaching => 'Dersler ve şubeler';

  @override
  String ownTeachingLine(String ppw, String hw, String exams) {
    return 'Haftada $ppw ders • ödev $hw • sınav $exams';
  }

  @override
  String get ownTimetable => 'Haftalık program';

  @override
  String ownPeriodN(String n) {
    return '$n. ders';
  }

  @override
  String get ownBlocked => 'Müsait değil';

  @override
  String get ownAbsences => 'Devamsızlıklar';

  @override
  String ownCovered(int covered, int lessons) {
    return '$lessons dersten $covered karşılandı';
  }

  @override
  String get ownCovers => 'Yerine dersler';

  @override
  String ownInsteadOf(String name) {
    return '$name yerine';
  }

  @override
  String get ownLeaves => 'İzinler';

  @override
  String get ownActivity => 'Son etkinlik';

  @override
  String get ownNothing => 'Yok';

  @override
  String get ownInstitutionTeachers => 'Bu kurumun öğretmenleri';

  @override
  String get ownOpenApplication => 'Başvuruyu incele';

  @override
  String get ownWebHint =>
      'Abonelikler, planlar, denetim kaydı ve diğerleri web panelinde.';
}
