import http from "node:http";

// The portable test runner only talks to its own loopback services. Buffer each
// response before returning so an assertion that only checks status cannot leave
// an unread socket behind on Windows.
export async function testHttpFetch(input, init = {}, redirects = 0) {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request?.url ?? input);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("Portable test HTTP requests must stay on loopback.");
  }
  const headers = new Headers(init.headers ?? request?.headers);
  headers.set("connection", "close");
  headers.set("accept-encoding", "identity");
  const method = init.method ?? request?.method ?? "GET";
  const body = init.body ?? (request && !["GET", "HEAD"].includes(method) ? Buffer.from(await request.arrayBuffer()) : undefined);
  const signal = init.signal ?? request?.signal;
  const result = await new Promise((resolve, reject) => {
    const outgoing = http.request(url, {
      method, headers: Object.fromEntries(headers), agent: false, signal,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.once("error", reject);
      response.once("aborted", () => reject(new Error("Local HTTP response was interrupted.")));
      response.once("end", () => resolve({
        status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks),
      }));
    });
    outgoing.once("error", reject);
    outgoing.setTimeout(30_000, () => outgoing.destroy(new Error("Local HTTP request timed out.")));
    outgoing.end(body);
  });
  if ([301, 302, 303, 307, 308].includes(result.status) && result.headers.location) {
    const redirect = init.redirect ?? request?.redirect ?? "follow";
    if (redirect === "error") throw new Error("Local HTTP redirect was rejected.");
    if (redirect === "follow") {
      const target = new URL(result.headers.location, url);
      if (target.origin !== url.origin || redirects >= 5) throw new Error("Unsafe or excessive local HTTP redirect.");
      const switchToGet = result.status === 303 || ([301, 302].includes(result.status) && method === "POST");
      return testHttpFetch(target, {
        ...init, headers, signal, method: switchToGet ? "GET" : method, body: switchToGet ? undefined : body,
      }, redirects + 1);
    }
  }
  const responseHeaders = new Headers();
  for (const [name, value] of Object.entries(result.headers)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) responseHeaders.append(name, item);
  }
  return new Response([204, 205, 304].includes(result.status) || method === "HEAD" ? null : result.body, {
    status: result.status, headers: responseHeaders,
  });
}
