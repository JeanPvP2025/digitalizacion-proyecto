export const MAX_ACCOUNT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ACCOUNT_FILES_PER_USER = 100;
export const MAX_ACCOUNT_FILE_STORAGE_BYTES = 100 * 1024 * 1024;
export const ACCOUNT_FILES_BUCKET = "nodria-private-files";

const extensionsByType: Record<string, ReadonlySet<string>> = {
  "image/jpeg": new Set([".jpg", ".jpeg"]),
  "image/png": new Set([".png"]),
  "image/webp": new Set([".webp"]),
  "application/pdf": new Set([".pdf"]),
  "text/plain": new Set([".txt"]),
  "text/csv": new Set([".csv"]),
};

export type FileValidationError = "file_too_large" | "file_type_not_allowed" | "file_name_invalid" | "file_content_invalid";

export function normalizeAccountFileName(value: string): string | null {
  const name = value.normalize("NFC").trim();
  const bytes = new TextEncoder().encode(name).byteLength;
  if (!name || bytes > 180 || name === "." || name === ".." || name.startsWith(".")) return null;
  if (/[\\/\u0000-\u001f\u007f<>:"|?*\u202a-\u202e\u2066-\u2069]/u.test(name)) return null;
  if (/[. ]$/.test(name)) return null;
  return name;
}

export function validateAccountFile(
  name: string,
  contentType: string,
  bytes: Uint8Array,
): { ok: true; name: string; contentType: string } | { ok: false; reason: FileValidationError } {
  const normalizedName = normalizeAccountFileName(name);
  if (!normalizedName) return { ok: false, reason: "file_name_invalid" };
  const normalizedType = contentType.trim().toLowerCase();
  const extensions = extensionsByType[normalizedType];
  if (!extensions || !extensions.has(extensionOf(normalizedName))) {
    return { ok: false, reason: "file_type_not_allowed" };
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_ACCOUNT_FILE_BYTES) {
    return { ok: false, reason: bytes.byteLength > MAX_ACCOUNT_FILE_BYTES ? "file_too_large" : "file_content_invalid" };
  }
  if (!matchesSignature(normalizedType, bytes)) return { ok: false, reason: "file_content_invalid" };
  return { ok: true, name: normalizedName, contentType: normalizedType };
}

function extensionOf(name: string) {
  const separator = name.lastIndexOf(".");
  return separator < 0 ? "" : name.slice(separator).toLowerCase();
}

function matchesSignature(contentType: string, bytes: Uint8Array): boolean {
  if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === "image/png") return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (contentType === "image/webp") return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP";
  if (contentType === "application/pdf") return ascii(bytes, 0, 5) === "%PDF-";
  try {
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(decoded);
  } catch {
    return false;
  }
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  if (bytes.length < offset + length) return "";
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}
