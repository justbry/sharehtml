import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey as JoseKey, type JWK } from "jose";
import app from "../src/index.js";
import { ANONYMOUS_EMAIL } from "../src/utils/auth.js";
import { createCapabilityToken } from "../src/utils/capability.js";
import {
  BROWSER_CAPABILITY_HEADER,
  WEBSOCKET_CAPABILITY_PROTOCOL_PREFIX,
  WEBSOCKET_SUBPROTOCOL,
} from "../src/utils/security-constants.js";

const TEAM = "public-read-test";
const AUD = "public-read-test-aud";
const ORIGIN = "https://share.example.com";
const SERVICE_TOKEN_CLIENT_ID = "abc123.access";
const PUBLISHER_EMAIL = "publisher@example.com";

let signingKey: JoseKey;
let publicJwk: JWK;

function publicReadEnv(overrides: Partial<Env> = {}): Env {
  return {
    ...env,
    AUTH_MODE: "public-read",
    ACCESS_TEAM: TEAM,
    ACCESS_AUD: AUD,
    VIEWER_CAPABILITY_SECRET: "public-read-capability-secret",
    PUBLISHER_EMAIL,
    ...overrides,
  };
}

async function call(request: Request, testEnv: Env = publicReadEnv()): Promise<Response> {
  const ctx = createExecutionContext();
  const response = await app.fetch(request, testEnv, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

// The JWT Access forwards to the origin after it accepts a service token:
// common_name is the client id, and there is no email claim.
async function serviceTokenJwt({ audience = AUD, key = signingKey } = {}): Promise<string> {
  return new SignJWT({ common_name: SERVICE_TOKEN_CLIENT_ID, type: "app" })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(`https://${TEAM}.cloudflareaccess.com`)
    .setAudience(audience)
    .setSubject("")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}

function uploadForm(content = "<html><body><h1>Public</h1></body></html>"): FormData {
  const form = new FormData();
  form.append("file", new File([content], "public.html", { type: "text/html" }));
  return form;
}

async function publishAsServiceToken(): Promise<string> {
  const response = await call(new Request(`${ORIGIN}/api/documents`, {
    method: "POST",
    headers: { "Cf-Access-Jwt-Assertion": await serviceTokenJwt() },
    body: uploadForm(),
  }));
  expect(response.status).toBe(200);
  const body: { id: string; isShared: boolean } = await response.json();
  expect(body.isShared).toBe(true);
  return body.id;
}

async function anonymousViewerToken(documentId: string): Promise<string> {
  return createCapabilityToken(publicReadEnv(), {
    scope: "viewer",
    email: ANONYMOUS_EMAIL,
    documentId,
  });
}

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  signingKey = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: "test-key", alg: "RS256", use: "sig" };

  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === `https://${TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`) {
      return Promise.resolve(Response.json({ keys: [publicJwk] }));
    }
    return realFetch(input, init);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("public-read: protected publish API", () => {
  it("rejects anonymous publish, update and delete", async () => {
    const id = await publishAsServiceToken();

    const post = await call(new Request(`${ORIGIN}/api/documents`, { method: "POST", body: uploadForm() }));
    expect(post.status).toBe(401);

    const put = await call(new Request(`${ORIGIN}/api/documents/${id}`, { method: "PUT", body: uploadForm() }));
    expect(put.status).toBe(401);

    const del = await call(new Request(`${ORIGIN}/api/documents/${id}`, { method: "DELETE" }));
    expect(del.status).toBe(401);

    const list = await call(new Request(`${ORIGIN}/api/documents`));
    expect(list.status).toBe(401);
  });

  it("rejects anonymous API calls even with a valid viewer capability", async () => {
    const id = await publishAsServiceToken();
    const response = await call(new Request(`${ORIGIN}/api/documents/${id}`, {
      method: "DELETE",
      headers: { Origin: ORIGIN, [BROWSER_CAPABILITY_HEADER]: await anonymousViewerToken(id) },
    }));
    expect(response.status).toBe(401);
  });

  it("rejects a JWT signed by another key or for another application", async () => {
    const other = await generateKeyPair("RS256");
    for (const jwt of [await serviceTokenJwt({ key: other.privateKey }), await serviceTokenJwt({ audience: "other-aud" })]) {
      const response = await call(new Request(`${ORIGIN}/api/documents`, {
        method: "POST",
        headers: { "Cf-Access-Jwt-Assertion": jwt },
        body: uploadForm(),
      }));
      expect(response.status).toBe(401);
    }
  });

  it("lets a valid service token publish, update, list and delete", async () => {
    const id = await publishAsServiceToken();
    const headers = { "Cf-Access-Jwt-Assertion": await serviceTokenJwt() };

    const put = await call(new Request(`${ORIGIN}/api/documents/${id}`, {
      method: "PUT",
      headers,
      body: uploadForm("<html><body><h1>Updated</h1></body></html>"),
    }));
    expect(put.status).toBe(200);

    const list = await call(new Request(`${ORIGIN}/api/documents`, { headers }));
    expect(list.status).toBe(200);
    const listed: { documents: Array<{ id: string; owner_email: string }> } = await list.json();
    expect(listed.documents.find((doc) => doc.id === id)?.owner_email).toBe(PUBLISHER_EMAIL);

    const del = await call(new Request(`${ORIGIN}/api/documents/${id}`, { method: "DELETE", headers }));
    expect(del.status).toBe(200);
  });
});

// Deterministic prose, so two seeds give two documents that share little text.
function prose(length: number, seed: number): string {
  const words = ["counsel", "packet", "exhibit", "motion", "filing", "hearing", "record", "brief", "order", "notice"];
  let state = seed;
  let text = "";
  while (text.length < length) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    text += `${words[state % words.length]} `;
  }
  return text;
}

describe("public-read: updating a large document", () => {
  // Regression: updating a ~36 KB document with a rewritten ~49 KB one returned 500.
  // The anchor migration diffed the whole text with an unbounded Myers trace and ran
  // the Durable Object out of memory.
  it("lets a service token replace a document with largely rewritten content", async () => {
    const headers = { "Cf-Access-Jwt-Assertion": await serviceTokenJwt() };
    const create = await call(new Request(`${ORIGIN}/api/documents`, {
      method: "POST",
      headers,
      body: uploadForm(`<html><body><p>${prose(36_000, 1)}</p></body></html>`),
    }));
    expect(create.status).toBe(200);
    const { id }: { id: string } = await create.json();

    const put = await call(new Request(`${ORIGIN}/api/documents/${id}`, {
      method: "PUT",
      headers,
      body: uploadForm(`<html><body><p>${prose(49_000, 2)}</p></body></html>`),
    }));
    expect(put.status).toBe(200);
    const body: { id: string; size: number } = await put.json();
    expect(body.id).toBe(id);
    expect(body.size).toBeGreaterThan(49_000);
  });
});

describe("public-read: anonymous viewing", () => {
  it("serves the viewer shell without login, with collaboration off", async () => {
    const id = await publishAsServiceToken();
    const response = await call(new Request(`${ORIGIN}/d/${id}`));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('"collaboration":false');
    expect(html).toContain("anyone with the link can view<");
    expect(html).toContain('"authMode":"public-read"');
  });

  it("returns 404 for a document that does not exist", async () => {
    const response = await call(new Request(`${ORIGIN}/d/does-not-exist`));
    expect(response.status).toBe(404);
  });

  it("serves content to the shell only with an anonymous viewer capability", async () => {
    const id = await publishAsServiceToken();

    const missing = await call(new Request(`${ORIGIN}/d/${id}/content`));
    expect(missing.status).toBe(403);

    const wrongDoc = await call(new Request(`${ORIGIN}/d/${id}/content`, {
      headers: { [BROWSER_CAPABILITY_HEADER]: await anonymousViewerToken("other-doc") },
    }));
    expect(wrongDoc.status).toBe(403);

    const ok = await call(new Request(`${ORIGIN}/d/${id}/content`, {
      headers: { [BROWSER_CAPABILITY_HEADER]: await anonymousViewerToken(id) },
    }));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain("<h1>Public</h1>");
  });

  it("refreshes an anonymous capability only from the same origin", async () => {
    const id = await publishAsServiceToken();
    const token = await anonymousViewerToken(id);

    const crossOrigin = await call(new Request(`${ORIGIN}/d/${id}/capability`, {
      method: "POST",
      headers: { Origin: "null", [BROWSER_CAPABILITY_HEADER]: token },
    }));
    expect(crossOrigin.status).toBe(403);

    const sameOrigin = await call(new Request(`${ORIGIN}/d/${id}/capability`, {
      method: "POST",
      headers: { Origin: ORIGIN, Host: "share.example.com", [BROWSER_CAPABILITY_HEADER]: token },
    }));
    expect(sameOrigin.status).toBe(200);
  });

  it("does not list documents on the home page", async () => {
    await publishAsServiceToken();
    const response = await call(new Request(`${ORIGIN}/`));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Pages shared by link");
    expect(html).not.toContain("public.html");
    expect(html).not.toContain(PUBLISHER_EMAIL);
    expect(html).not.toContain(`href="/d/`);
  });

  it("uses SITE_NAME in the landing page and viewer header, escaped", async () => {
    const id = await publishAsServiceToken();
    const testEnv = publicReadEnv({ SITE_NAME: "Share.Trifold.app <b>" });

    const home = await (await call(new Request(`${ORIGIN}/`), testEnv)).text();
    expect(home).toContain("<title>Share.Trifold.app &lt;b&gt; · Pages shared by link</title>");
    expect(home).not.toContain("Share.Trifold.app <b>");

    const shell = await (await call(new Request(`${ORIGIN}/d/${id}`), testEnv)).text();
    expect(shell).toContain("Share.Trifold.app &lt;b&gt;");
  });

  it("rejects a forged Access JWT on viewer routes by treating the request as anonymous", async () => {
    const id = await publishAsServiceToken();
    const other = await generateKeyPair("RS256");
    const response = await call(new Request(`${ORIGIN}/d/${id}/content`, {
      headers: { "Cf-Access-Jwt-Assertion": await serviceTokenJwt({ key: other.privateKey }) },
    }));
    expect(response.status).toBe(403);
  });
});

describe("public-read: anonymous collaboration", () => {
  async function openSocket(id: string, testEnv: Env): Promise<Response> {
    const token = await anonymousViewerToken(id);
    return call(new Request(`${ORIGIN}/d/${id}/ws`, {
      headers: {
        Upgrade: "websocket",
        Origin: ORIGIN,
        Host: "share.example.com",
        "Sec-WebSocket-Protocol": `${WEBSOCKET_SUBPROTOCOL}, ${WEBSOCKET_CAPABILITY_PROTOCOL_PREFIX}${token}`,
      },
    }), testEnv);
  }

  it("refuses the comments socket by default", async () => {
    const id = await publishAsServiceToken();
    const response = await openSocket(id, publicReadEnv());
    expect(response.status).toBe(403);
  });

  it("opens the comments socket when ANONYMOUS_COMMENTS is enabled", async () => {
    const id = await publishAsServiceToken();
    const testEnv = publicReadEnv({ ANONYMOUS_COMMENTS: "true" });

    const shell = await (await call(new Request(`${ORIGIN}/d/${id}`), testEnv)).text();
    expect(shell).toContain('"collaboration":true');
    expect(shell).toContain("anyone with the link can view and comment");

    const response = await openSocket(id, testEnv);
    expect(response.status).toBe(101);
    response.webSocket?.accept();
    response.webSocket?.close();
  });

  async function joinAnonymously(id: string, testEnv: Env) {
    const response = await openSocket(id, testEnv);
    const socket = response.webSocket;
    if (!socket) throw new Error("expected a WebSocket");
    const messages: Array<Record<string, unknown>> = [];
    socket.addEventListener("message", (event) => {
      if (typeof event.data === "string" && event.data !== "pong") messages.push(JSON.parse(event.data));
    });
    socket.accept();
    socket.send(JSON.stringify({ type: "user:join", name: "Reader", email: "spoofed@example.com" }));
    await vi.waitFor(() => expect(messages.some((m) => m.type === "users:list")).toBe(true));
    const self = messages.find((m) => m.type === "users:list")?.self;
    return { socket, messages, self };
  }

  it("gives each anonymous connection its own identity and tells the client", async () => {
    const id = await publishAsServiceToken();
    const testEnv = publicReadEnv({ ANONYMOUS_COMMENTS: "true" });

    const first = await joinAnonymously(id, testEnv);
    const second = await joinAnonymously(id, testEnv);
    expect(first.self).toMatch(/^anon-[a-z0-9]+@anonymous\.invalid$/);
    expect(second.self).toMatch(/^anon-[a-z0-9]+@anonymous\.invalid$/);
    expect(first.self).not.toBe(second.self);
    // users:list arrives before comments:list, so the client knows itself before rendering.
    expect(first.messages[0]?.type).toBe("users:list");

    first.socket.send(JSON.stringify({ type: "comment:create", id: "c-own", content: "hi", anchor: null, parent_id: null }));
    await vi.waitFor(() => expect(first.messages.some((m) => m.type === "comment:created")).toBe(true));
    const created = first.messages.find((m) => m.type === "comment:created")?.comment as { author_email: string };
    expect(created.author_email).toBe(first.self);

    first.socket.close();
    second.socket.close();
  });

  it("rate-limits anonymous writes per connection", async () => {
    const id = await publishAsServiceToken();
    const { socket, messages } = await joinAnonymously(id, publicReadEnv({ ANONYMOUS_COMMENTS: "true" }));

    for (let i = 0; i < 15; i++) {
      socket.send(JSON.stringify({ type: "comment:create", id: `c-${i}`, content: `n${i}`, anchor: null, parent_id: null }));
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(messages.filter((m) => m.type === "comment:created")).toHaveLength(10);

    socket.close();
  });
});
