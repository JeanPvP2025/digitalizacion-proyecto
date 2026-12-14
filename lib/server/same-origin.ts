/** Validate a browser mutation against the request host, including trusted local proxies. */
export function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;

  try {
    const originUrl = new URL(origin);
    const host = request.headers.get("host")?.trim().toLowerCase();
    const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const requestProtocol = forwardedProtocol ? `${forwardedProtocol}:` : new URL(request.url).protocol;
    return Boolean(host)
      && originUrl.host.toLowerCase() === host
      && originUrl.protocol === requestProtocol
      && !originUrl.username
      && !originUrl.password
      && originUrl.pathname === "/"
      && !originUrl.search
      && !originUrl.hash;
  } catch {
    return false;
  }
}
