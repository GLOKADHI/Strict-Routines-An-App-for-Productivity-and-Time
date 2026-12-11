import { FieldValue, Timestamp, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAdminServices, handleAuthError, requireVerifiedUser } from "../server/firebaseAdmin.js";

const REQUESTS = "strictrecordsParentAccessRequests";
const LINKS = "strictrecordsParentChildLinks";
const AUDIT = "strictrecordsParentAccessAudit";

// These are the child-owned StrictRecords data categories that can be shared.
// Global owner-only configuration, secrets, credentials and service tokens are never included.
const ALLOWED_SCOPES = [
  "profile:read",
  "proofs:read", "proofs:review",
  "points:read", "points:adjust",
  "schedules:read", "schedules:manage",
  "attendance:read",
  "diet:read", "diet:manage",
  "hydration:read", "hydration:manage",
  "workouts:read", "workouts:manage",
  "sleep:read",
  "locations:read", "locations:manage",
  "devices:read", "devices:manage",
  "platform-access:read", "platform-access:manage",
  "bookings:read", "bookings:manage",
  "chat-history:read", "chat-responses:manage",
  "statistics:read",
] as const;

type Action = "request" | "accept" | "decline" | "cancel" | "revoke";

function cleanEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function userName(user: Record<string, unknown>): string {
  return typeof user.name === "string" ? user.name : "";
}

async function notifyChildByEmail(childEmail: string, parentEmail: string, requestId: string): Promise<"EMAIL_SENT" | "IN_APP_ONLY" | "EMAIL_FAILED"> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ACCESS_REQUEST_FROM_EMAIL;
  if (!apiKey || !from) return "IN_APP_ONLY";
  const portalUrl = process.env.ADMIN_PORTAL_URL || "https://strictrecords-admin.vercel.app";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [childEmail],
        subject: "StrictRecords parent access request",
        text: parentEmail + " has requested access to your StrictRecords account. Sign in with this exact verified email address to review the request: " + childEmail + ". Open " + portalUrl + " and review Parent & child account access. Request reference: " + requestId + ". No data is shared unless you explicitly accept.",
      }),
    });
    return response.ok ? "EMAIL_SENT" : "EMAIL_FAILED";
  } catch {
    return "EMAIL_FAILED";
  }
}

function toIso(value: unknown): string | null {
  if (value && typeof value === "object" && "toDate" in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

function serialize(doc: QueryDocumentSnapshot) {
  const value = doc.data() || {};
  return {
    id: doc.id,
    ...value,
    createdAt: toIso(value.createdAt),
    updatedAt: toIso(value.updatedAt),
    acceptedAt: toIso(value.acceptedAt),
    expiresAt: toIso(value.expiresAt),
    revokedAt: toIso(value.revokedAt),
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Vary", "Authorization");

  try {
    const user = await requireVerifiedUser(req);
    const email = cleanEmail(user.email);

    if (req.method === "GET") {
      const { db } = getAdminServices();
      const [incomingSnap, outgoingSnap, byParentSnap, byChildSnap] = await Promise.all([
        db.collection(REQUESTS).where("childEmail", "==", email).get(),
        db.collection(REQUESTS).where("parentUid", "==", user.uid).get(),
        db.collection(LINKS).where("parentUid", "==", user.uid).get(),
        db.collection(LINKS).where("childUid", "==", user.uid).get(),
      ]);

      const incoming = incomingSnap.docs
        .filter((doc) => doc.get("status") === "PENDING")
        .map(serialize);
      const outgoing = outgoingSnap.docs.map(serialize);
      const linksById = new Map<string, ReturnType<typeof serialize>>();
      [...byParentSnap.docs, ...byChildSnap.docs].forEach((doc) => {
        if (doc.get("status") === "ACTIVE") linksById.set(doc.id, serialize(doc));
      });

      return res.status(200).json({
        email,
        scopes: ALLOWED_SCOPES,
        incoming,
        outgoing,
        activeLinks: [...linksById.values()],
      });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const action = String(body.action || "") as Action;
    const { db } = getAdminServices();

    if (action === "request") {
      const childEmail = cleanEmail(body.childEmail);
      if (!validEmail(childEmail)) {
        return res.status(400).json({ error: "INVALID_CHILD_EMAIL", message: "Enter a valid child account email address." });
      }
      if (childEmail === email) {
        return res.status(400).json({ error: "SAME_ACCOUNT", message: "Parent and child must use separate verified accounts." });
      }

      const activeLinks = await db.collection(LINKS)
        .where("parentUid", "==", user.uid)
        .get();
      if (activeLinks.docs.some((doc) => doc.get("childEmail") === childEmail && doc.get("status") === "ACTIVE")) {
        return res.status(409).json({ error: "ALREADY_LINKED", message: "This child account is already linked." });
      }

      const pending = await db.collection(REQUESTS)
        .where("parentUid", "==", user.uid)
        .get();
      if (pending.docs.some((doc) => doc.get("childEmail") === childEmail && doc.get("status") === "PENDING")) {
        return res.status(409).json({ error: "REQUEST_ALREADY_PENDING", message: "A request is already awaiting this child's response." });
      }

      const requestRef = db.collection(REQUESTS).doc();
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
      const scopes = ALLOWED_SCOPES.filter((scope) => Array.isArray(body.scopes) ? body.scopes.includes(scope) : true);

      await requestRef.set({
        parentUid: user.uid,
        parentEmail: email,
        parentName: userName(user as Record<string, unknown>),
        childEmail,
        childUid: null,
        status: "PENDING",
        requestedScopes: scopes,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt,
      });

      await db.collection(AUDIT).add({
        action: "PARENT_ACCESS_REQUESTED",
        requestId: requestRef.id,
        parentUid: user.uid,
        parentEmail: email,
        childEmail,
        scopes,
        createdAt: FieldValue.serverTimestamp(),
      });

      const notificationStatus = await notifyChildByEmail(childEmail, email, requestRef.id);
      return res.status(201).json({
        requestId: requestRef.id,
        status: "PENDING",
        childEmail,
        requestedScopes: scopes,
        notificationStatus,
        expiresAt: expiresAt.toDate().toISOString(),
        message: notificationStatus === "EMAIL_SENT"
          ? "Access request created and email invitation sent. The child must sign in with this verified email and explicitly accept it."
          : "Access request created. The child can see it after signing in with this verified email. Email delivery is not configured or failed.",
      });
    }

    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const linkId = typeof body.linkId === "string" ? body.linkId.trim() : "";

    if (action === "accept" || action === "decline" || action === "cancel") {
      if (!requestId) return res.status(400).json({ error: "REQUEST_ID_REQUIRED" });
      const requestRef = db.collection(REQUESTS).doc(requestId);
      const requestResult = await db.runTransaction(async (tx) => {
        const snap = await tx.get(requestRef);
        if (!snap.exists) throw new Error("REQUEST_NOT_FOUND");
        const data = snap.data()!;
        if (data.status !== "PENDING") throw new Error("REQUEST_NOT_PENDING");

        if (action === "cancel") {
          if (data.parentUid !== user.uid) throw new Error("NOT_REQUEST_OWNER");
          tx.update(requestRef, { status: "CANCELLED", updatedAt: FieldValue.serverTimestamp(), cancelledByUid: user.uid });
          return { status: "CANCELLED", link: null };
        }

        if (data.childEmail !== email) throw new Error("NOT_INVITED_CHILD");
        const expiry = data.expiresAt as Timestamp | undefined;
        if (expiry && expiry.toMillis() < Date.now()) {
          tx.update(requestRef, { status: "EXPIRED", updatedAt: FieldValue.serverTimestamp() });
          return { status: "EXPIRED", link: null };
        }

        if (action === "decline") {
          tx.update(requestRef, {
            status: "DECLINED",
            declinedByUid: user.uid,
            declinedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { status: "DECLINED", link: null };
        }

        const requested = Array.isArray(data.requestedScopes) ? data.requestedScopes : [];
        const selected = Array.isArray(body.approvedScopes)
          ? body.approvedScopes.filter((scope: unknown) => typeof scope === "string" && requested.includes(scope))
          : requested;
        if (selected.length === 0) throw new Error("NO_SCOPES_SELECTED");

        const deterministicLinkId = encodeURIComponent(String(data.parentUid) + "_" + user.uid);
        const linkRef = db.collection(LINKS).doc(deterministicLinkId);
        const existingLink = await tx.get(linkRef);
        if (existingLink.exists && existingLink.get("status") === "ACTIVE") throw new Error("ACTIVE_LINK_EXISTS");

        tx.set(linkRef, {
          parentUid: data.parentUid,
          parentEmail: data.parentEmail,
          childUid: user.uid,
          childEmail: email,
          childName: userName(user as Record<string, unknown>),
          status: "ACTIVE",
          approvedScopes: selected,
          requestId,
          acceptedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(requestRef, {
          status: "ACCEPTED",
          childUid: user.uid,
          childName: userName(user as Record<string, unknown>),
          approvedScopes: selected,
          acceptedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        return { status: "ACCEPTED", link: linkId || deterministicLinkId };
      });

      await db.collection(AUDIT).add({
        action: requestResult.status === "ACCEPTED" ? "PARENT_ACCESS_ACCEPTED" : "PARENT_ACCESS_" + requestResult.status,
        requestId,
        actorUid: user.uid,
        actorEmail: email,
        result: requestResult.status,
        createdAt: FieldValue.serverTimestamp(),
      });

      if (requestResult.status === "EXPIRED") {
        return res.status(410).json({ error: "REQUEST_EXPIRED", message: "This invitation has expired." });
      }
      return res.status(200).json({ ...requestResult, message: "The request was processed successfully." });
    }

    if (action === "revoke") {
      if (!linkId) return res.status(400).json({ error: "LINK_ID_REQUIRED" });
      const linkRef = db.collection(LINKS).doc(linkId);
      const snap = await linkRef.get();
      if (!snap.exists || snap.get("status") !== "ACTIVE") {
        return res.status(404).json({ error: "ACTIVE_LINK_NOT_FOUND" });
      }
      const data = snap.data()!;
      if (data.parentUid !== user.uid && data.childUid !== user.uid) {
        return res.status(403).json({ error: "NOT_LINK_PARTICIPANT" });
      }

      await linkRef.update({
        status: "REVOKED",
        revokedByUid: user.uid,
        revokedByEmail: email,
        revokedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      await db.collection(AUDIT).add({
        action: "PARENT_ACCESS_REVOKED",
        linkId,
        parentUid: data.parentUid,
        childUid: data.childUid,
        actorUid: user.uid,
        actorEmail: email,
        createdAt: FieldValue.serverTimestamp(),
      });
      return res.status(200).json({ status: "REVOKED", linkId, message: "Parent access has been revoked." });
    }

    return res.status(400).json({ error: "UNKNOWN_ACTION", message: "Supported actions: request, accept, decline, cancel, revoke." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected parent-access error.";
    if (message === "FIREBASE_ADMIN_NOT_CONFIGURED" || message === "MISSING_BEARER_TOKEN" || message === "EMAIL_NOT_VERIFIED" || message === "INVALID_FIREBASE_TOKEN") {
      return handleAuthError(error, res);
    }
    const statuses: Record<string, number> = {
      REQUEST_NOT_FOUND: 404,
      REQUEST_NOT_PENDING: 409,
      NOT_REQUEST_OWNER: 403,
      NOT_INVITED_CHILD: 403,
      REQUEST_EXPIRED: 410,
      NO_SCOPES_SELECTED: 400,
      ACTIVE_LINK_EXISTS: 409,
    };
    return res.status(statuses[message] || 500).json({
      error: message,
      message: ({
        REQUEST_NOT_FOUND: "This request does not exist.",
        REQUEST_NOT_PENDING: "This request is no longer pending.",
        NOT_REQUEST_OWNER: "Only the requesting parent can cancel this invitation.",
        NOT_INVITED_CHILD: "Sign in with the exact verified email address invited by the parent.",
        REQUEST_EXPIRED: "This invitation has expired.",
        NO_SCOPES_SELECTED: "Select at least one category to share.",
        ACTIVE_LINK_EXISTS: "An active parent-child link already exists.",
      } as Record<string, string>)[message] || "Unable to process parent access. Try again.",
    });
  }
}
