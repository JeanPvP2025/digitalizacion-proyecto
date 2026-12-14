import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

const { createSupabaseServerClient, createSupabaseServiceClient, consumeRateLimit, getRuntimeMode, rpc, upload, download, remove } = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  createSupabaseServiceClient: vi.fn(),
  consumeRateLimit: vi.fn(),
  getRuntimeMode: vi.fn(),
  rpc: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient }));
vi.mock("@/lib/supabase/service-client", () => ({ createSupabaseServiceClient }));
vi.mock("@/lib/server/rate-limit", () => ({ consumeRateLimit }));
vi.mock("@/lib/runtime/mode", () => ({ getRuntimeMode }));

import { DELETE, GET, POST } from "@/app/api/account/files/route";
import { GET as GET_FILE } from "@/app/api/account/files/[fileId]/route";

const userId = "82da1f81-47ce-4a9f-b4f3-aad017495ea7";
const fileId = "a9c92b20-9196-4b37-9445-1d2650cbf31c";
const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
const metadata = {
  id: fileId,
  file_name: "captura.png",
  content_type: "image/png",
  byte_size: pngBytes.byteLength,
  sha256: createHash("sha256").update(pngBytes).digest("hex"),
  created_at: "2026-12-02T10:00:00.000Z",
};

function uploadRequest(bytes: Uint8Array = pngBytes, name = "captura.png", contentType = "image/png") {
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Request("http://localhost:3000/api/account/files", {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "x-nodria-file-name": encodeURIComponent(name),
      "x-nodria-content-type": contentType,
      Origin: "http://localhost:3000",
      Host: "localhost:3000",
    },
    body,
  });
}

function deleteRequest(id = fileId, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/account/files", {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Origin: origin, Host: "localhost:3000" },
    body: JSON.stringify({ id }),
  });
}

describe("account files routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRuntimeMode.mockReturnValue("local");
    consumeRateLimit.mockReturnValue(true);
    rpc.mockResolvedValue({ data: metadata, error: null });
    createSupabaseServerClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: userId } }, error: null }) },
      rpc,
    });
    upload.mockResolvedValue({ data: { path: `${userId}/${fileId}` }, error: null });
    download.mockResolvedValue({ data: new Blob([pngBytes]), error: null });
    remove.mockResolvedValue({ data: [], error: null });
    createSupabaseServiceClient.mockReturnValue({ storage: { from: vi.fn(() => ({ upload, download, remove })) } });
  });

  it("requires authentication before listing private account files", async () => {
    createSupabaseServerClient.mockResolvedValueOnce({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
      rpc,
    });
    const response = await GET();
    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stores a bounded local file in the user's PostgreSQL account record", async () => {
    const response = await POST(uploadRequest());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ file: metadata });
    expect(rpc).toHaveBeenCalledWith("store_my_local_account_file", expect.objectContaining({
      p_file_name: "captura.png",
      p_content_type: "image/png",
      p_content_base64: Buffer.from(pngBytes).toString("base64"),
      p_sha256: metadata.sha256,
    }));
    expect(createSupabaseServiceClient).not.toHaveBeenCalled();
  });

  it("rejects cross-origin writes and mislabeled file bytes before persistence", async () => {
    const crossOrigin = new Request("http://localhost:3000/api/account/files", {
      method: "POST", headers: { ...Object.fromEntries(uploadRequest().headers), Origin: "https://attacker.example" },
      body: pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength) as ArrayBuffer,
    });
    expect((await POST(crossOrigin)).status).toBe(403);
    expect((await POST(uploadRequest(pngBytes, "captura.png", "application/pdf"))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects oversized uploads without invoking storage or the database", async () => {
    const oversized = new Uint8Array(5 * 1024 * 1024 + 1);
    const response = await POST(uploadRequest(oversized));
    expect(response.status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
    expect(createSupabaseServiceClient).not.toHaveBeenCalled();
  });

  it("serves a local file only when the stored content hash matches", async () => {
    rpc.mockResolvedValueOnce({ data: { ...metadata, content_base64: Buffer.from(pngBytes).toString("base64") }, error: null });
    const response = await GET_FILE(new Request(`http://localhost:3000/api/account/files/${fileId}`), { params: Promise.resolve({ fileId }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain("attachment");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pngBytes);
  });

  it("rejects a file owned by another user and prevents remote cleanup on a cross-origin request", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    const response = await GET_FILE(new Request(`http://localhost:3000/api/account/files/${fileId}`), { params: Promise.resolve({ fileId }) });
    expect(response.status).toBe(404);
    expect((await DELETE(deleteRequest(fileId, "https://attacker.example"))).status).toBe(403);
    expect(remove).not.toHaveBeenCalled();
  });

  it("uses the private server Storage client for online uploads", async () => {
    getRuntimeMode.mockReturnValue("online");
    rpc.mockResolvedValueOnce({ data: metadata, error: null });
    const response = await POST(uploadRequest());
    expect(response.status).toBe(201);
    expect(createSupabaseServiceClient).toHaveBeenCalledOnce();
    expect(upload).toHaveBeenCalledOnce();
    const [storageKey, fileBody, options] = upload.mock.calls[0] as [string, ArrayBuffer, { upsert: boolean; contentType: string }];
    expect(storageKey).toMatch(new RegExp(`^${userId}/[0-9a-f-]{36}$`));
    expect(fileBody).toBeInstanceOf(ArrayBuffer);
    expect(options).toMatchObject({ upsert: false, contentType: "image/png" });
  });
});
