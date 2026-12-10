export function getSiteName(env: Env): string {
  return env.SITE_NAME?.trim() || "sharehtml";
}
