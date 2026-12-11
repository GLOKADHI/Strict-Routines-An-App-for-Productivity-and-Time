import { initializeApp, getApps } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  getRedirectResult,
  sendPasswordResetEmail,
  sendEmailVerification,
  reload,
  type User,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  type UserCredential,
} from "firebase/auth";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

export const firebaseConfigured = Object.values(config).every(
  (value) => typeof value === "string" && value.trim().length > 0,
);

export const auth = firebaseConfigured
  ? getAuth(getApps().length ? getApps()[0]! : initializeApp(config))
  : null;

// Keep the same Firebase user signed in across refreshes and browser restarts.
export const authPersistenceReady: Promise<void> = auth
  ? setPersistence(auth, browserLocalPersistence)
  : Promise.resolve();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
googleProvider.addScope("email");
googleProvider.addScope("profile");

export async function completeGoogleRedirect(): Promise<UserCredential | null> {
  if (!auth) return null;
  await authPersistenceReady;
  return getRedirectResult(auth);
}

export async function signInWithGoogle(): Promise<void> {
  if (!auth) throw new Error("Firebase is not configured for this deployment.");
  await authPersistenceReady;

  const isMobile = typeof navigator !== "undefined"
    && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Redirect is more reliable on mobile browsers and avoids popup blockers.
  if (isMobile) {
    await signInWithRedirect(auth, googleProvider);
    return;
  }

  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    throw error;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  if (!auth) throw new Error("Firebase is not configured for this deployment.");
  await authPersistenceReady;
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function sendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function refreshVerifiedUser(user: User): Promise<boolean> {
  await reload(user);
  await user.getIdToken(true);
  return user.emailVerified;
}

export async function sendAdminPasswordReset(email: string): Promise<void> {
  if (!auth) throw new Error("Firebase is not configured for this deployment.");
  await authPersistenceReady;
  await sendPasswordResetEmail(auth, email.trim());
}

export function friendlyFirebaseError(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  const fallback = error instanceof Error ? error.message : "Sign-in failed. Please try again.";
  const messages: Record<string, string> = {
    "auth/unauthorized-domain": "This Vercel domain is not authorized in Firebase. Add it under Firebase Authentication → Settings → Authorized domains.",
    "auth/invalid-api-key": "The Firebase Web API key is invalid. Check the Vercel Firebase environment variables.",
    "auth/operation-not-allowed": "This sign-in provider is disabled. Enable Google or Email/Password in Firebase Authentication → Sign-in method.",
    "auth/popup-blocked": "The browser blocked the Google sign-in popup. Allow popups or retry; mobile browsers use redirect sign-in.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed before authentication finished.",
    "auth/cancelled-popup-request": "Another sign-in window is already open. Finish or close it, then retry.",
    "auth/network-request-failed": "Could not reach Firebase. Check your internet connection and retry.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-not-found": "No Firebase account was found for this email address.",
    "auth/wrong-password": "The password is incorrect.",
    "auth/invalid-credential": "The email or password is incorrect, or the account is not enabled for this sign-in method.",
    "auth/too-many-requests": "Firebase temporarily limited sign-in attempts. Wait a little and retry.",
    "auth/user-disabled": "This Firebase account has been disabled.",
  };
  return messages[code] || fallback;
}
