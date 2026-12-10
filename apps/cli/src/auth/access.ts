import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

let cloudflaredAvailable: boolean | null = null;

async function hasCloudflaredBinary(): Promise<boolean> {
  if (cloudflaredAvailable !== null) return cloudflaredAvailable;

  try {
    await execFileAsync("cloudflared", ["--version"], { encoding: "utf-8" });
    cloudflaredAvailable = true;
  } catch {
    cloudflaredAvailable = false;
  }

  return cloudflaredAvailable;
}

export async function ensureCloudflaredInstalled(): Promise<void> {
  if (await hasCloudflaredBinary()) return;
  throw new Error(
    "cloudflared is required for Cloudflare Access login. Install it, then run: sharehtml login",
  );
}

export async function loginWithAccess(workerUrl: string): Promise<void> {
  await ensureCloudflaredInstalled();
  await new Promise<void>((resolve, reject) => {
    const child = execFile("cloudflared", ["access", "login", workerUrl], (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
    child.stdout?.pipe(process.stdout);
    child.stderr?.pipe(process.stderr);
  });
}

export async function getAccessToken(workerUrl: string): Promise<string | null> {
  if (!(await hasCloudflaredBinary())) return null;

  try {
    const { stdout } = await execFileAsync(
      "cloudflared",
      ["access", "token", `-app=${workerUrl}`],
      { encoding: "utf-8" },
    );
    const token = stdout.trim();
    return token || null;
  } catch {
    return null;
  }
}

// A Cloudflare Access service token, for hosts where Access only accepts service
// tokens (public-read mode). Access validates the pair and forwards a signed JWT.
export function getServiceTokenHeaders(): Record<string, string> | null {
  const clientId = process.env.SHAREHTML_ACCESS_CLIENT_ID?.trim();
  const clientSecret = process.env.SHAREHTML_ACCESS_CLIENT_SECRET?.trim();
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) {
    throw new Error(
      "Set both SHAREHTML_ACCESS_CLIENT_ID and SHAREHTML_ACCESS_CLIENT_SECRET to use a service token",
    );
  }
  return { "CF-Access-Client-Id": clientId, "CF-Access-Client-Secret": clientSecret };
}

export async function getAuthHeaders(
  workerUrl: string,
): Promise<{ headers: Record<string, string>; canLogin: boolean }> {
  const serviceTokenHeaders = getServiceTokenHeaders();
  if (serviceTokenHeaders) {
    return { headers: serviceTokenHeaders, canLogin: false };
  }

  const token = await getAccessToken(workerUrl);
  if (!token) {
    return {
      headers: {},
      canLogin: await hasCloudflaredBinary(),
    };
  }

  return {
    headers: { "cf-access-token": token },
    canLogin: true,
  };
}
