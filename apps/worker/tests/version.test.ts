import { exports } from "cloudflare:workers";
import { versionBody } from "../src/utils/version.js";

describe("GET /__version", () => {
  it("answers before auth, uncached, with CORS and only the five fields", async () => {
    const response = await exports.default.fetch("https://example.com/__version");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const body = await response.json<Record<string, string>>();
    expect(Object.keys(body).sort()).toEqual(["branch", "deployedAt", "sha", "stage", "versionId"]);
  });

  it("answers preflight and refuses writes", async () => {
    expect((await exports.default.fetch("https://example.com/__version", { method: "OPTIONS" })).status).toBe(204);
    expect((await exports.default.fetch("https://example.com/__version", { method: "POST" })).status).toBe(405);
  });

  it("reports the deploy's build info and Cloudflare's version", () => {
    expect(
      versionBody({
        GIT_SHA: "abc123",
        GIT_BRANCH: "main",
        STAGE: "prod",
        CF_VERSION_METADATA: { id: "v-1", timestamp: "2026-12-14T21:42:45.492Z" },
      }),
    ).toEqual({ sha: "abc123", branch: "main", stage: "prod", versionId: "v-1", deployedAt: "2026-12-14T21:42:45.492Z" });
    expect(versionBody(undefined).sha).toBe("unknown");
  });
});
