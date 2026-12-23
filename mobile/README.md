# طلاب المستقبل — Future Students (mobile app)

One Flutter app (Android + iOS) for every user of the platform: students, parents, teachers,
professors, principals / presidents / vice principals, supervisors and staff. The home screen and
the bottom navigation change with the roles returned by `GET /api/me`.

Arabic first (full RTL), plus English and Turkish. Package / bundle id: `com.futurestudents.app`.

## Requirements

* Flutter **3.47** (stable) / Dart 3.13 — `flutter --version`
* Android Studio / Android SDK for Android, Xcode 16+ for iOS
* A running API (see `../backend`). Locally: `cd ../backend && PORT=4000 node src/server.js`

```bash
cd mobile
flutter pub get        # also (re)generates lib/l10n/app_localizations*.dart
flutter analyze
flutter test
```

## Configuration (`--dart-define`)

Nothing secret is compiled into the app. Only public identifiers are passed at build time:

| Define | Default | Purpose |
|---|---|---|
| `API_BASE_URL` | `http://10.0.2.2:4000` | API host (without `/api`). `10.0.2.2` is the host machine from the Android emulator; use `http://localhost:4000` on the iOS simulator, or your machine's LAN IP on a real device. **Production must be `https://`.** |
| `GOOGLE_SERVER_CLIENT_ID` | – | *Web* OAuth client id; required on Android to receive a Google ID token |
| `GOOGLE_IOS_CLIENT_ID` | – | iOS OAuth client id (optional if `GIDClientID` is in `Info.plist`) |

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000
flutter run --dart-define=API_BASE_URL=https://api.example.com \
            --dart-define=GOOGLE_SERVER_CLIENT_ID=1234-web.apps.googleusercontent.com
```

Cleartext `http://` is only allowed in Android debug/profile builds (`android/app/src/debug|profile/AndroidManifest.xml`).
For a plain-http dev server on iOS add an `NSAppTransportSecurity` exception locally — never ship it.

Demo accounts (dev seed, password `Demo12345`): `parent@demo-school.test`, `student1@demo-school.test`,
`teacher.math@demo-school.test`, `principal@demo-school.test`, `student@demo-university.test`, `prof.algo@demo-university.test`.

## Firebase Cloud Messaging (push)

The config files are **not committed** (`.gitignore`). Without them the app still builds and runs:
`Firebase.initializeApp()` fails quietly, push is disabled and the notification badge is refreshed by
polling `GET /api/notifications/unread-count` (every 60 s and when the app resumes). The in-app
notification list always works.

To enable push:

1. Create a Firebase project; add an **Android app** with package `com.futurestudents.app` and an
   **iOS app** with bundle id `com.futurestudents.app`.
2. Download `google-services.json` → `android/app/google-services.json`.
   The Gradle Google-services plugin is applied automatically only when this file exists.
3. Download `GoogleService-Info.plist` → `ios/Runner/GoogleService-Info.plist` and add it to the Runner
   target in Xcode (*Add Files to "Runner"*).
4. iOS: in Xcode enable *Push Notifications* and *Background Modes → Remote notifications*, and upload an
   APNs auth key in Firebase → Project settings → Cloud Messaging.
5. Backend: configure its FCM service account so it can send.

Flow: after sign-in the app asks for permission, gets the FCM registration token and sends it with
`POST /api/me/devices {token, platform}`; on sign-out it sends `POST /api/auth/logout {device_token}`
so the device stops receiving pushes. Tapping a push opens the related item (`data.absence_request_id`,
`assignment_id`, `message_id`/`from`, …).

## Google Sign-In

The login screen has "Sign in with Google" (`google_sign_in`). The app gets a Google **ID token** and posts
it to `POST /api/auth/google {id_token, institution_code?}`; a `409 choose_institution` answer shows the
institution picker and retries with the same token. Set up in Google Cloud Console → APIs & Services →
Credentials (the Firebase project is easiest):

1. **Web application** OAuth client → pass its id as `GOOGLE_SERVER_CLIENT_ID`. On Android the ID token's
   audience (`aud`) is this web client id.
2. **Android** OAuth client: package `com.futurestudents.app` + the **SHA-1** of every signing key
   (debug: `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`;
   release / Play App Signing: Play Console → App integrity). Nothing needs to be passed to the app for it.
3. **iOS** OAuth client: bundle id `com.futurestudents.app`. In `ios/Runner/Info.plist` add
   `GIDClientID` = the iOS client id, and a URL type whose scheme is the **reversed client id**:
   ```xml
   <key>GIDClientID</key><string>1234-abcd.apps.googleusercontent.com</string>
   <key>CFBundleURLTypes</key>
   <array><dict><key>CFBundleURLSchemes</key><array><string>com.googleusercontent.apps.1234-abcd</string></array></dict></array>
   ```
4. **Backend**: list every client id whose tokens it must accept in `GOOGLE_CLIENT_IDS`
   (comma separated: the web client id and the iOS client id). Otherwise the API answers
   `google_not_configured` / `invalid_google_token`, shown as "Google sign-in is not available".

The account must already exist in the institution with the same verified email (`no_account` otherwise).

## Sign-up ("who are you?") without Google

The login screen and the Google role picker offer **"إنشاء حساب برقم الموبايل"** (`/signup`): the same role
picker and per-role forms as the Google flow, plus an account step — mobile number (a local `09…` number gets
`+963`), `POST /auth/signup/otp` (the `dev_code` is shown in debug builds), the 6-digit code, a password
(8+ characters, letters and digits) and an optional email → `POST /auth/signup`. Every form also has
"prove who you are" fields (licence number for a new institution; employee number and job title for
teachers / staff; national ID and a note for everyone) sent as `proof`.

Both sign-up answers carry `proof_upload_token` (2 h): the app then opens the proof screen (`/proof`) with the
documents suggested for the role (camera / gallery / PDF → `POST /auth/signup/proof` with `X-Signup-Token`).
The token and the uploaded list are kept with the pending request on the device, so the waiting screen can
reopen the upload until the token expires. After approval a phone sign-up signs in with phone + password.

## Building

```bash
# Android
flutter build apk --release --dart-define=API_BASE_URL=https://api.example.com
flutter build appbundle --release --dart-define=API_BASE_URL=https://api.example.com   # Play Store

# iOS (on macOS)
cd ios && pod install && cd ..
flutter build ipa --release --dart-define=API_BASE_URL=https://api.example.com
```

### Signing

* **Android**: create an upload key
  `keytool -genkey -v -keystore ~/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`
  and `android/key.properties` (not committed):
  ```properties
  storePassword=...
  keyPassword=...
  keyAlias=upload
  storeFile=/absolute/path/upload-keystore.jks
  ```
  Without it release builds are signed with the debug key (local testing only).
  With Play App Signing, add the Play signing SHA-1 to the Google Android OAuth client.
* **iOS**: open `ios/Runner.xcworkspace`, select your Team under *Signing & Capabilities*
  (automatic signing), then `flutter build ipa` and upload with Transporter / Xcode Organizer.

## Architecture

```
lib/
  main.dart                 bootstrap: storage, API client, push (optional), crash reports → /api/client-errors
  app.dart                  MaterialApp.router, go_router routes + auth redirects, theme, l10n delegates
  core/
    api_client.dart         dio: bearer token, single-flight refresh on 401 (refresh token rotates), uploads
    api_error.dart          {error:{code,message,details}} → ApiError
    error_text.dart         error code → translated message
    token_store.dart        tokens in flutter_secure_storage (Keychain / Keystore)
    local_store.dart        shared_preferences: language, cached lists (offline), unsent drafts
    push_service.dart       FCM (works without Firebase files)
    google_auth.dart        Google Sign-In → ID token
    files.dart              camera/gallery (image_picker), PDF (file_picker), upload, signed-link open
    dates.dart, models.dart helpers
  state/session.dart        user, roles, children, locale, unread badge (provider ChangeNotifier)
  widgets/common.dart       RemoteView (cache + loading/empty/error + pull-to-refresh), chips, pickers
  features/…                screens per area (auth, home, absence, homework, exams, attendance, …)
    substitutions/          cover lessons in the timetable, "my cover lessons", admin teacher absence + day list
    fees/ transport/ library/ staff/ bookings/   phase-6 services (instalments, bus, library, leave, room booking);
                            each has a *_model.dart / *_draft.dart with the pure parsing + validation (unit tested)
  l10n/app_{ar,en,tr}.arb   translations (generated Dart files next to them)
test/                       unit + widget tests
```

* **State** `provider`, **navigation** `go_router`, **HTTP** `dio`. Versions are pinned in `pubspec.yaml`.
* **Offline**: lists are cached per user, shown immediately and with an "offline" banner when the network
  fails. Absence requests, homework answers and exam answers are saved on the device while being written
  and kept if sending fails.
* **Security**: tokens only in secure storage; no keys in the app; cached data is cleared on sign-out
  (unsent drafts are kept on purpose); absence documents are uploaded with `?sensitive=true`.
