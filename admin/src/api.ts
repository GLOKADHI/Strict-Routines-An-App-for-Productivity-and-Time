export type AdminRole = "OWNER" | "ADMIN" | "PARENT" | "READ_ONLY" | "USER";
export type LinkedChild = { linkId: string; childUid: string; childEmail: string; childName?: string; scopes: string[]; linkedAt?: string | null };
export type AdminSession = {
  uid: string;
  email: string;
  displayName?: string;
  role: AdminRole;
  permissions: string[];
  linkedChildren?: LinkedChild[];
  emailVerified?: boolean;
  accountType?: "STUDENT" | "PARENT" | "STANDARD";
};

const base = (import.meta.env.VITE_STRICTRECORDS_API_BASE_URL || "").replace(/\/$/, "");
export const apiConfigured = true;

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(base + path, {
    ...init,
    headers,
    credentials: "omit",
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(payload?.message || payload?.error || ("Request failed (" + response.status + ")"), response.status);
  }
  return payload as T;
}

export async function verifyAdminSession(token: string): Promise<AdminSession> {
  return api<AdminSession>("/api/admin/session", token);
}
