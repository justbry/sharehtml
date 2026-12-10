// Hosts sharehtml (apps/worker) at share.trifold.app on the Trifold Cloudflare account.
//
//   just build   # vite build of the worker (apps/worker/dist)
//   just plan    # dry run, changes nothing
//   just deploy  # creates the R2 bucket, Access app and Worker
//
// The worker is built by its own Vite config first, then uploaded as a prebuilt bundle with its static assets.
// AUTH_MODE is "access": the worker verifies the Cloudflare Access JWT, and Access sits in front of every hostname.
// Never switch AUTH_MODE to "none" on this hostname, that would let anyone publish pages on trifold.app.
import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import { resolve } from "node:path";

const dist = resolve(import.meta.dirname, "../apps/worker/dist");
const HOSTNAME = "share.trifold.app";

export default Alchemy.Stack(
  "Sharehtml",
  {
    providers: Cloudflare.providers(),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    // Comma-separated emails Access lets in, or "*" for anyone who can pass a login (one-time PIN by default).
    // With "*", anyone with an email can also publish pages on this hostname, because the worker trusts the Access identity.
    const allowedEmails = (yield* Config.String("ALLOWED_EMAILS"))
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);
    // The Zero Trust team name, the part before .cloudflareaccess.com.
    const accessTeam = yield* Config.String("ACCESS_TEAM");
    const viewerSecret = yield* Config.Redacted("VIEWER_CAPABILITY_SECRET");

    const documents = yield* Cloudflare.R2.Bucket("Documents", { name: "sharehtml-documents" });

    const access = yield* Cloudflare.Access.Application("ShareAccess", {
      type: "self_hosted",
      policies: [
        {
          decision: "allow",
          include: allowedEmails.includes("*") ? ["everyone"] : allowedEmails.map((email) => ({ email })),
          sessionDuration: "24h",
        },
      ],
    });

    const worker = yield* Cloudflare.Worker("Sharehtml", {
      main: resolve(dist, "sharehtml_dev/index.js"),
      compatibility: { date: "2026-11-24" },
      domain: HOSTNAME,
      workersDev: false,
      access,
      assets: {
        directory: resolve(dist, "client"),
        runWorkerFirst: ["/d/*", "/api/*", "/health", "/"],
        notFoundHandling: "none",
      },
      observability: { enabled: true },
      env: {
        DOCUMENTS_BUCKET: documents,
        DOCUMENT_DO: Cloudflare.DurableObject("DocumentDO"),
        REGISTRY_DO: Cloudflare.DurableObject("RegistryDO"),
        AUTH_MODE: "access",
        ACCESS_AUD: access.aud,
        ACCESS_TEAM: accessTeam,
        VIEWER_CAPABILITY_SECRET: viewerSecret,
      },
    });

    return { url: worker.url };
  }),
);
