import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { VercelRequest, VercelResponse } from "@vercel/node";

type Role = "OWNER" | "ADMIN" | "PARENT" | "READ_ONLY";

function emailSet(value?: string): Set<string> {
  return new Set(
    (value || "")
      .split(/[;,\s]+/)
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

function getRole(email: string, claims: Record<string, unknown>): Role | null {
  const claim = String(claims.strictrecordsRole || "").toUpperCase();
  if (["OWNER", "ADMIN", "PARENT", "READ_ONLY"].includes(claim)) {
    return claim as Role;
  }

  if (emailSet(process.env.OWNER_EMAILS).has(email)) return "OWNER";
  if (emailSet(process.env.ADMIN_EMAILS).has(email)) return "ADMIN";
  if (emailSet(process.env.PARENT_EMAILS).has(email)) return "PARENT";
  if (emailSet(process.env.READ_ONLY_EMAILS).has(email)) return "READ_ONLY";
  return null;
}

function permissionsFor(role: Role): string[] {
  if (role === "OWNER" || role === "ADMIN") return ["*"];
  if (role === "PARENT") {
    return [
      "overview:read", "proofs:read", "attendance:read", "health:read",
      "bookings:read", "statistics:read", "devices:read", "audit:read",
    ];
  }
  return [
    "overview:read", "proofs:read", "attendance:read", "health:read",
    "bookings:read", "statistics:read", "devices:read",
  ];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Vary", "Authorization");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      error: "METHOD_NOT_ALLOWED",
      message: "Use GET for session verification.",
    });
  }

  const rawAuthorization = req.headers.authorization;
  const authorization = Array.isArray(rawAuthorization)
    ? (rawAuthorization[0] || "")
    : (rawAuthorization || "");
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({
      error: "MISSING_BEARER_TOKEN",
      message: "A Firebase ID token is required.",
    });
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    return res.status(503).json({
      error: "FIREBASE_ADMIN_NOT_CONFIGURED",
      message: "The server-side Firebase Admin credentials are not configured in Vercel.",
    });
  }

  try {
    const app = getApps().length
      ? getApp()
      : initializeApp({
          credential: cert({ projectId, clientEmail, privateKey }),
          projectId,
        });

    const decoded = await getAuth(app).verifyIdToken(match[1], true);
    const email = String(decoded.email || "").trim().toLowerCase();

    if (!email || decoded.email_verified !== true) {
      return res.status(403).json({
        error: "EMAIL_NOT_VERIFIED",
        message: "Verify this Google or email account before requesting administrator access.",
      });
    }

    const role = getRole(email, decoded as Record<string, unknown>);
    if (!role) {
      return res.status(403).json({
        error: "ROLE_NOT_AUTHORIZED",
        message: "This Firebase account is authenticated but is not on the StrictRecords administrator/parent allowlist.",
      });
    }

    return res.status(200).json({
      uid: decoded.uid,
      email,
      displayName: typeof decoded.name === "string" ? decoded.name : undefined,
      role,
      permissions: permissionsFor(role),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Firebase token verification failed.";
    console.error("StrictRecords admin session verification failed:", message);
    return res.status(401).json({
      error: "INVALID_FIREBASE_TOKEN",
      message: "Firebase could not verify this sign-in token. Sign in again.",
    });
  }
}
