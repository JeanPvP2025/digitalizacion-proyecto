import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import { pathToFileURL } from "node:url";

export function requestHttpsStatus(urlValue, caPath, apiKey, timeoutMs = 5_000) {
  const url = new URL(urlValue);
  if (url.protocol !== "https:" || !net.isIP(url.hostname) || url.username || url.password || url.hash) {
    throw new Error("The local health probe requires an HTTPS URL with an IP address and no credentials.");
  }
  const ca = fs.readFileSync(caPath);
  if (!ca.length || ca.length > 256 * 1024) throw new Error("The local certificate authority file is empty or too large.");

  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      ca,
      headers: { apikey: apiKey },
      rejectUnauthorized: true,
    }, (response) => {
      let bytes = 0;
      const chunks = [];
      response.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > 4096) request.destroy(new Error("Health response exceeded the size limit."));
        else chunks.push(chunk);
      });
      response.once("error", reject);
      response.once("end", () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error("HTTPS health probe timed out.")));
    request.once("error", reject);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , url, caPath, apiKey] = process.argv;
  if (!url || !caPath || !apiKey) {
    console.error("Usage: node https-probe.mjs <https-health-url> <local-root-ca.pem> <publishable-key>");
    process.exitCode = 2;
  } else {
    try {
      const response = await requestHttpsStatus(url, caPath, apiKey);
      const health = JSON.parse(response.body);
      if (response.status !== 200 || health?.status !== "ok" || health?.database !== "ok") {
        throw new Error(`HTTPS health returned HTTP ${response.status} with an unhealthy database state.`);
      }
      console.log("HTTPS health passed with certificate-chain and hostname validation.");
    } catch (error) {
      console.error(`HTTPS health failed: ${error instanceof Error ? error.message : "unknown error"}`);
      process.exitCode = 1;
    }
  }
}
