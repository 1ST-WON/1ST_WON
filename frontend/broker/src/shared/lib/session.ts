import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "portal_session";

const secret = process.env.PORTAL_SESSION_TOKEN?.trim() || randomBytes(32);
const fallbackLifetimeMs = 8 * 60 * 60 * 1000;

function sign(payload: string) {
  return createHmac("sha256", secret).update(payload).digest();
}

export function encodeSession(accessToken: string, expiresAt?: Date) {
  const expiry = expiresAt?.getTime() ?? Date.now() + fallbackLifetimeMs;
  const payload = Buffer.from(JSON.stringify({ accessToken, expiry })).toString(
    "base64url",
  );
  return `${payload}.${sign(payload).toString("base64url")}`;
}

export function decodeSession(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra !== undefined) return undefined;
  const expected = sign(payload);
  const received = Buffer.from(signature, "base64url");
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  )
    return undefined;

  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as {
      accessToken: string;
      expiry: number;
    };
    return data.expiry > Date.now() ? data.accessToken : undefined;
  } catch {
    return undefined;
  }
}
