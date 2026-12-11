import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { VercelRequest, VercelResponse } from "@vercel/node";

const APP_NAME = "strictrecords-admin";

export function getAdminServices() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("FIREBASE_ADMIN_NOT_CONFIGURED");
  }

  const app = getApps().some((item) => item.name === APP_NAME)
    ? getApp(APP_NAME)
    : initializeApp(
        { credential: cert({ projectId, clientEmail, privateKey }), projectId },
        APP_NAME,
      );

  return { app, auth: getAuth(app), db: getFirestore(app) };
}

export async function requireVerifiedUser(req: VercelRequest): Promise<DecodedIdToken> {
  const raw = req.headers.authorization;
  const authorization = Array.isArray(raw) ? (raw[0] || "") : (raw || "");
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("MISSING_BEARER_TOKEN");

  const { auth } = getAdminServices();
  const decoded = await auth.verifyIdToken(match[1], true);
  const email = String(decoded.email || "").trim().toLowerCase();

  if (!email || decoded.email_verified !== true) {
    throw new Error("EMAIL_NOT_VERIFIED");
  }
  return decoded;
}

export function handleAuthError(error: unknown, res: VercelResponse) {
  const code = error instanceof Error ? error.message : "AUTH_ERROR";
  if (code === "FIREBASE_ADMIN_NOT_CONFIGURED") {
    return res.status(503).json({
      error: code,
      message: "Server-side Firebase Admin credentials are not configured in Vercel.",
    });
  }
  if (code === "MISSING_BEARER_TOKEN") {
    return res.status(401).json({ error: code, message: "A Firebase ID token is required." });
  }
  if (code === "EMAIL_NOT_VERIFIED") {
    return res.status(403).json({
      error: code,
      message: "Verify this email address before requesting or accepting parent access.",
    });
  }
  console.error("StrictRecords authentication error:", error);
  return res.status(401).json({
    error: "INVALID_FIREBASE_TOKEN",
    message: "Firebase could not verify this session. Sign in again.",
  });
}
