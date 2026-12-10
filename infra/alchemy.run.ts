// Hosts sharehtml (apps/worker) at share.trifold.app on the Trifold Cloudflare account.
//
//   just build   # vite build of the worker (apps/worker/dist)
//   just plan    # dry run, changes nothing
//   just deploy  # creates the R2 bucket, Access app and Worker
//
// The worker is built by its own Vite config first, then uploaded as a prebuilt bundle with its static assets.
// AUTH_MODE is "public-read": anyone can read a document by its link with no login, and only the publish API
// (/api/*) is protected. Cloudflare Access covers just that path and admits only the publisher service token;
// the worker verifies the Access JWT itself on every API request, so a request that skips Access gets 401.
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
    // The Zero Trust team name, the part before .cloudflareaccess.com. The worker uses it to verify Access JWTs.
    const accessTeam = yield* Config.String("ACCESS_TEAM");
    // UUID of the publisher service token, created in the Zero Trust dashboard so its secret never lands in
    // Alchemy state: it goes straight from the dashboard into sec. Not a secret itself.
    const serviceTokenId = yield* Config.String("ACCESS_SERVICE_TOKEN_ID");
    const viewerSecret = yield* Config.Redacted("VIEWER_CAPABILITY_SECRET");

    const documents = yield* Cloudflare.R2.Bucket("Documents", { name: "sharehtml-documents" });

    // Path-scoped: Access fronts /api and everything under it, nothing else, so viewers never see a login.
    // non_identity admits the service token only; no email login exists for this application.
    const access = yield* Cloudflare.Access.Application("PublishApi", {
      type: "self_hosted",
      name: "sharehtml publish API",
      domain: `${HOSTNAME}/api`,
      policies: [
        {
          name: "sharehtml publisher service token",
          decision: "non_identity",
          include: [{ serviceToken: serviceTokenId }],
        },
      ],
    });

    const worker = yield* Cloudflare.Worker("Sharehtml", {
      main: resolve(dist, "sharehtml_dev/index.js"),
      compatibility: { date: "2026-11-24" },
      domain: HOSTNAME,
      workersDev: false,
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
        AUTH_MODE: "public-read",
        // "true" lets anonymous viewers comment and react (rate-limited per socket and per document).
        ANONYMOUS_COMMENTS: "false",
        // Name in the page header and title.
        SITE_NAME: "Share.Trifold.app",
        ACCESS_AUD: access.aud,
        ACCESS_TEAM: accessTeam,
        VIEWER_CAPABILITY_SECRET: viewerSecret,
      },
    });

    return { url: worker.url };
  }),
);
