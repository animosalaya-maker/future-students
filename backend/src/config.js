import crypto from 'node:crypto';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function required(name, devDefault) {
  if (env[name]) return env[name];
  if (isProd) throw new Error(`Missing required env var ${name}`);
  return devDefault;
}

export const config = {
  isProd,
  isTest: env.NODE_ENV === 'test',
  port: Number(env.PORT || 4000),
  databaseUrl: required('DATABASE_URL', 'postgres://edu:edu@localhost:5432/edu'),
  jwtSecret: required('JWT_SECRET', 'dev-only-jwt-secret-change-me'),
  fileSigningSecret: required('FILE_SIGNING_SECRET', 'dev-only-file-secret-change-me'),
  accessTokenTtl: env.ACCESS_TOKEN_TTL || '15m',
  refreshTokenDays: Number(env.REFRESH_TOKEN_DAYS || 30),
  storageDir: env.STORAGE_DIR || new URL('../storage', import.meta.url).pathname,
  maxUploadBytes: Number(env.MAX_UPLOAD_MB || 15) * 1024 * 1024,
  publicBaseUrl: env.PUBLIC_BASE_URL || `http://localhost:${env.PORT || 4000}`,
  corsOrigins: (env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  login: { maxFailures: Number(env.LOGIN_MAX_FAILURES || 5), windowMinutes: Number(env.LOGIN_WINDOW_MIN || 15) },
  otp: { ttlMinutes: 5, maxAttempts: 5, devEcho: !isProd && env.OTP_DEV_ECHO !== 'false' },
  // SIGNUP_PHONE_VERIFICATION=off: sign-up without an SMS code until an SMS provider is connected
  // (accounts still wait for approval; the phone is shown as not verified)
  signupPhoneVerification: env.SIGNUP_PHONE_VERIFICATION !== 'off',
  googleClientIds: (env.GOOGLE_CLIENT_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
  sms: {
    provider: env.SMS_PROVIDER || 'console',
    twilioSid: env.TWILIO_ACCOUNT_SID,
    twilioToken: env.TWILIO_AUTH_TOKEN,
    twilioFrom: env.TWILIO_FROM,
  },
  fcm: { serviceAccountJson: env.FCM_SERVICE_ACCOUNT_JSON || '' },
  schedulerEnabled: env.SCHEDULER !== 'off',
  instanceId: crypto.randomUUID(),
};
