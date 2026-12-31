import { initializeApp } from 'firebase/app'
import {
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type User,
} from 'firebase/auth'

// Public by design (it ships to the browser). One project for both dev and prod
export const auth = initializeAuth(
  initializeApp({
    apiKey: 'AIzaSyCbwrlotRnr5IVJPLBGd8LbHzYc8gVZe98',
    authDomain: 'game-siv-org.firebaseapp.com',
    projectId: 'game-siv-org',
    appId: '1:927620219204:web:037cbcdc27bb629e709711',
  }),
  /* Skips getAuth()'s popup/redirect resolver. On iOS and Safari that resolver loads a hidden iframe before restoring the login. */
  { persistence: indexedDBLocalPersistence },
)

// Skips reCAPTCHA in dev. Only Firebase test numbers work then, so dev never sends real texts
if (process.env.NODE_ENV === 'development') auth.settings.appVerificationDisabledForTesting = true

let verifier: RecaptchaVerifier | undefined

// Fresh invisible reCAPTCHA per send, since a used or failed one can't be reused
export function sendCode(phone: string) {
  verifier?.clear()
  const el = document.createElement('div')
  document.body.append(el)
  verifier = new RecaptchaVerifier(auth, el, { size: 'invisible' })
  return signInWithPhoneNumber(auth, phone, verifier)
}

export const onUser = (cb: (user: User | null) => void) => onAuthStateChanged(auth, cb)
export const logOut = () => signOut(auth)

// Waits for Firebase to restore a saved login first
export const idToken = async () => {
  await auth.authStateReady()
  return auth.currentUser?.getIdToken()
}
