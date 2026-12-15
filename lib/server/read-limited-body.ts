export type LimitedBodyResult =
  | { ok: true; text: string }
  | { ok: false; reason: "too-large" | "invalid-encoding" };

export type LimitedBytesResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: "too-large" | "read-failed" };

/** Read an untrusted request stream into bounded memory without assuming it is text. */
export async function readLimitedBytes(request: Request, maximumBytes: number): Promise<LimitedBytesResult> {
  const declaredLengthHeader = request.headers.get("content-length");
  if (declaredLengthHeader !== null) {
    if (!/^\d+$/.test(declaredLengthHeader)) return { ok: false, reason: "read-failed" };
    const declaredLength = Number(declaredLengthHeader);
    if (!Number.isSafeInteger(declaredLength)) return { ok: false, reason: "read-failed" };
    if (declaredLength > maximumBytes) return { ok: false, reason: "too-large" };
  }
  if (!request.body) return { ok: true, bytes: new Uint8Array() };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBytes) {
        try { await reader.cancel(); } catch { /* The byte limit still determines the result. */ }
        return { ok: false, reason: "too-large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "read-failed" };
  } finally {
    try { reader.releaseLock(); } catch { /* The stream may have failed while being read. */ }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

/** Read a request body with a hard byte ceiling instead of buffering untrusted input without a limit. */
export async function readLimitedBody(request: Request, maximumBytes: number): Promise<LimitedBodyResult> {
  const result = await readLimitedBytes(request, maximumBytes);
  if (!result.ok) return result.reason === "too-large"
    ? { ok: false, reason: "too-large" }
    : { ok: false, reason: "invalid-encoding" };
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(result.bytes) };
  } catch {
    return { ok: false, reason: "invalid-encoding" };
  }
}
