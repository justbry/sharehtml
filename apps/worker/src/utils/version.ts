// GET /__version: which git commit, branch and stage this deploy runs, and when Cloudflare deployed it. The same shape
// is served by every Trifold Worker (trifoldrm packages/version), so one dashboard reads them all. Answered before auth;
// it exposes only the five fields below, never secrets.
//
// GIT_SHA, GIT_BRANCH and STAGE are set by infra/alchemy.run.ts at deploy time. CF_VERSION_METADATA is Cloudflare's
// version-metadata binding, which carries the deployed version id and Cloudflare's own deploy timestamp.

export const VERSION_PATH = "/__version";

export interface VersionEnv {
  GIT_SHA?: string;
  GIT_BRANCH?: string;
  STAGE?: string;
  CF_VERSION_METADATA?: { id: string; tag?: string; timestamp: string };
}

const UNKNOWN = "unknown";

const iso = (timestamp: string | undefined): string => {
  if (!timestamp) return UNKNOWN;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? timestamp : date.toISOString();
};

/** The body of GET /__version. Only these five fields, whatever else the env holds. */
export const versionBody = (env: VersionEnv | undefined) => ({
  sha: env?.GIT_SHA || UNKNOWN,
  branch: env?.GIT_BRANCH || UNKNOWN,
  stage: env?.STAGE || UNKNOWN,
  versionId: env?.CF_VERSION_METADATA?.id || UNKNOWN,
  deployedAt: iso(env?.CF_VERSION_METADATA?.timestamp),
});

const HEADERS = {
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
};

/** The /__version response for any method: JSON for GET, empty for HEAD and OPTIONS, 405 otherwise. */
export const versionResponse = (request: Request, env: VersionEnv | undefined): Response => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { ...HEADERS, allow: "GET, HEAD, OPTIONS" } });
  }
  const body = request.method === "HEAD" ? null : JSON.stringify(versionBody(env));
  return new Response(body, { headers: { ...HEADERS, "content-type": "application/json; charset=utf-8" } });
};
