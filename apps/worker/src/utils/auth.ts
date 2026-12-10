import { createMiddleware } from "hono/factory";
import { getCookie } from "hono/cookie";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Context } from "hono";
import type { AppBindings } from "../types.js";

export interface AuthUser {
  id: string;
  email: string;
  source: AuthSource;
}

export type AuthSource = "access-jwt-header" | "cf-access-token" | "cookie" | "dev" | "anonymous";

// Identity of a viewer with no Access JWT in public-read mode. Never a real
// address, so it cannot match a document owner or a shared-with entry.
export const ANONYMOUS_EMAIL = "anonymous@anonymous.invalid";

const ANONYMOUS_USER: AuthUser = { id: "anonymous", email: ANONYMOUS_EMAIL, source: "anonymous" };

// Service token JWTs carry common_name (the client id) and no email. They act as
// the single publisher identity, so documents survive a token rotation.
const DEFAULT_PUBLISHER_EMAIL = "publisher@service-token.invalid";

export function isAnonymous(user: AuthUser): boolean {
  return user.source === "anonymous";
}

let jwksCache: { teamName: string; jwks: ReturnType<typeof createRemoteJWKSet> } | null = null;

function getJWKS(teamName: string) {
  if (!jwksCache || jwksCache.teamName !== teamName) {
    jwksCache = {
      teamName,
      jwks: createRemoteJWKSet(
        new URL(`https://${teamName}.cloudflareaccess.com/cdn-cgi/access/certs`),
      ),
    };
  }
  return jwksCache.jwks;
}

function getAccessJWT(c: Context): { jwt: string | null; source: AuthSource | null } {
  const accessJwtHeader = c.req.header("CF-Access-JWT-Assertion");
  if (accessJwtHeader) {
    return { jwt: accessJwtHeader, source: "access-jwt-header" };
  }

  const accessTokenHeader = c.req.header("cf-access-token");
  if (accessTokenHeader) {
    return { jwt: accessTokenHeader, source: "cf-access-token" };
  }

  const accessCookie = getCookie(c, "CF_Authorization");
  if (accessCookie) {
    return { jwt: accessCookie, source: "cookie" };
  }

  return { jwt: null, source: null };
}

async function verifyAccessJWT(jwt: string, env: Env): Promise<Omit<AuthUser, "source"> | null> {
  if (!env.ACCESS_AUD || !env.ACCESS_TEAM) {
    console.error("ACCESS_AUD or ACCESS_TEAM not configured");
    return null;
  }

  try {
    const jwks = getJWKS(env.ACCESS_TEAM);
    const { payload } = await jwtVerify(jwt, jwks, {
      audience: env.ACCESS_AUD,
      issuer: `https://${env.ACCESS_TEAM}.cloudflareaccess.com`,
    });

    const { sub } = payload;
    const email = "email" in payload && typeof payload.email === "string" ? payload.email : null;
    const commonName = "common_name" in payload && typeof payload.common_name === "string"
      ? payload.common_name
      : null;
    if (!email && commonName && env.AUTH_MODE === "public-read") {
      return { id: `service-token:${commonName}`, email: env.PUBLISHER_EMAIL || DEFAULT_PUBLISHER_EMAIL };
    }
    if (!sub || !email) {
      console.error("JWT missing sub or email claim");
      return null;
    }

    return { id: sub, email };
  } catch (error) {
    console.error(
      "JWT verification failed",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

export const requireAuthenticated = createMiddleware<AppBindings>(async (c, next) => {
  if (isAnonymous(c.get("authUser"))) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});

export const authMiddleware = createMiddleware<AppBindings>(async (c, next) => {
  // Fail closed: only skip auth when explicitly set to "none"
  if (c.env.AUTH_MODE === "none") {
    c.set("authUser", { id: "dev", email: "dev@localhost", source: "dev" });
    await next();
    return;
  }

  const { jwt, source } = getAccessJWT(c);

  // Public-read: Access only fronts /api/*, so most requests carry no JWT. A missing
  // or invalid JWT makes the viewer anonymous; routes decide what anonymous may do.
  if (c.env.AUTH_MODE === "public-read") {
    const user = jwt && source ? await verifyAccessJWT(jwt, c.env) : null;
    c.set("authUser", user && source ? { ...user, source } : ANONYMOUS_USER);
    await next();
    return;
  }

  if (!jwt || !source) {
    return c.text("Unauthorized", 401);
  }

  const user = await verifyAccessJWT(jwt, c.env);
  if (!user) {
    return c.text("Unauthorized", 401);
  }

  c.set("authUser", { ...user, source });
  await next();
});
