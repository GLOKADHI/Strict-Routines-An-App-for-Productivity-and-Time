import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import clientConfig from "./firebase_client_config.json";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || clientConfig.api_key,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || clientConfig.auth_domain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || clientConfig.project_id,
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || clientConfig.app_id,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || clientConfig.messaging_sender_id,
  storageBucket: clientConfig.storage_bucket,
};
export const firebaseConfigured = Object.values(config).every(value => typeof value === "string" && value.trim().length > 0);
export const auth = firebaseConfigured
  ? getAuth(getApps().length ? getApps()[0]! : initializeApp(config))
  : null;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
