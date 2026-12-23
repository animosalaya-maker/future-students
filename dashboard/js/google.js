// Google Identity Services loader shared by the login page and the public sign-up page.
let gsiLoading = null;

/** Load https://accounts.google.com/gsi/client once; rejects when the script is blocked/offline. */
export function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiLoading) {
    gsiLoading = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.async = true;
      sc.onload = resolve;
      sc.onerror = () => { gsiLoading = null; sc.remove(); reject(new Error('gsi_load_failed')); };
      document.head.append(sc);
    });
  }
  return gsiLoading;
}

/** Where the login page leaves a pending Google sign-up (404 google_signup_required) for signup.html. */
export const GOOGLE_SIGNUP_KEY = 'edu.googleSignup';
