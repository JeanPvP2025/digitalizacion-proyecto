import { describe, expect, it } from "vitest";
import { MAX_ACCOUNT_FILE_BYTES, normalizeAccountFileName, validateAccountFile } from "@/lib/files/policy";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);

describe("account file policy", () => {
  it("accepts allowlisted content with the matching signature and suffix", () => {
    expect(validateAccountFile("captura.png", "image/png", png)).toEqual({
      ok: true,
      name: "captura.png",
      contentType: "image/png",
    });
  });

  it("rejects content-type, signature, and extension mismatches", () => {
    expect(validateAccountFile("captura.jpg", "image/png", png)).toMatchObject({ ok: false, reason: "file_type_not_allowed" });
    expect(validateAccountFile("captura.png", "image/png", new TextEncoder().encode("<script>"))).toMatchObject({ ok: false, reason: "file_content_invalid" });
    expect(validateAccountFile("captura.svg", "image/svg+xml", new TextEncoder().encode("<svg/>"))).toMatchObject({ ok: false, reason: "file_type_not_allowed" });
  });

  it("rejects traversal names, control characters, hidden files, and Windows path syntax", () => {
    for (const name of ["../documento.pdf", "..\\documento.pdf", "C:\\archivo.pdf", "in\nforme.txt", ".env.txt", "nombre."]) {
      expect(normalizeAccountFileName(name)).toBeNull();
    }
  });

  it("enforces non-empty and maximum byte sizes", () => {
    expect(validateAccountFile("vacio.txt", "text/plain", new Uint8Array())).toMatchObject({ ok: false, reason: "file_content_invalid" });
    expect(MAX_ACCOUNT_FILE_BYTES).toBe(5 * 1024 * 1024);
  });
});
