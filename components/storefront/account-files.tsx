"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Download, Eye, FileText, Image as ImageIcon, LoaderCircle, Trash2, Upload } from "lucide-react";
import styles from "./account-files.module.css";

type AccountFile = {
  id: string;
  file_name: string;
  content_type: string;
  byte_size: number;
  sha256: string;
  created_at: string;
};

function displaySize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KiB`
    : `${(bytes / (1024 * 1024)).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MiB`;
}

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Fecha no disponible" : new Intl.DateTimeFormat("es-ES", { dateStyle: "medium" }).format(date);
}

async function responseJson(response: Response): Promise<Record<string, unknown> | null> {
  const data: unknown = await response.json().catch(() => null);
  return typeof data === "object" && data !== null && !Array.isArray(data) ? data as Record<string, unknown> : null;
}

async function fetchAccountFiles(): Promise<AccountFile[]> {
  const response = await fetch("/api/account/files", { cache: "no-store", headers: { Accept: "application/json" } });
  const payload = await responseJson(response);
  if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : "No se pudo cargar la lista de archivos.");
  if (!isFileList(payload?.files)) throw new Error("La lista de archivos recibida no es válida.");
  return payload.files;
}

function isFileList(value: unknown): value is AccountFile[] {
  return Array.isArray(value) && value.every((item) => typeof item === "object" && item !== null
    && typeof item.id === "string" && typeof item.file_name === "string"
    && typeof item.content_type === "string" && typeof item.byte_size === "number"
    && typeof item.created_at === "string");
}

export function AccountFiles() {
  const [files, setFiles] = useState<AccountFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setFiles(await fetchAccountFiles());
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "No se pudo cargar la lista de archivos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchAccountFiles().then((items) => {
      if (active) setFiles(items);
    }).catch((error: unknown) => {
      if (active) setErrorMessage(error instanceof Error ? error.message : "No se pudo cargar la lista de archivos.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setErrorMessage("Selecciona un archivo antes de continuar.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage("El archivo supera el límite de 5 MiB.");
      return;
    }
    setUploading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/account/files", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "x-nodria-content-type": file.type,
          "x-nodria-file-name": encodeURIComponent(file.name),
          Accept: "application/json",
        },
        body: file,
      });
      const payload = await responseJson(response);
      if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : "No se pudo guardar el archivo.");
      setStatusMessage("Archivo guardado en tu cuenta.");
      formRef.current?.reset();
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "No se pudo guardar el archivo.");
    } finally {
      setUploading(false);
    }
  }

  async function remove(file: AccountFile) {
    if (!window.confirm(`¿Eliminar ${file.file_name} de tu cuenta?`)) return;
    setDeletingId(file.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/account/files", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ id: file.id }),
      });
      const payload = await responseJson(response);
      if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : "No se pudo eliminar el archivo.");
      setFiles((current) => current.filter((entry) => entry.id !== file.id));
      setStatusMessage(`Se eliminó ${file.file_name}.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "No se pudo eliminar el archivo.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className={styles.workspace}>
      <section className={styles.uploadPanel} aria-labelledby="account-files-upload-title">
        <div className={styles.panelHeading}>
          <div><p className={styles.eyebrow}>ARCHIVO PRIVADO</p><h2 id="account-files-upload-title">Añadir un archivo</h2></div>
          <span className={styles.uploadIcon}><Upload size={19} aria-hidden="true" /></span>
        </div>
        <p className={styles.helpText}>JPEG, PNG, WebP, PDF, TXT y CSV. Máximo 5 MiB por archivo y 100 MiB por cuenta.</p>
        <form ref={formRef} className={styles.uploadForm} onSubmit={upload}>
          <label className={styles.fileLabel} htmlFor="account-file">Selecciona el archivo</label>
          <input
            id="account-file"
            name="file"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv"
            disabled={uploading}
            required
          />
          <button type="submit" disabled={uploading}>
            {uploading ? <><LoaderCircle size={15} className={styles.spinner} aria-hidden="true" /> Guardando…</> : <><Upload size={15} aria-hidden="true" /> Guardar archivo</>}
          </button>
        </form>
        {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
        {statusMessage && <p className={styles.status} role="status">{statusMessage}</p>}
      </section>

      <section className={styles.filesPanel} aria-labelledby="account-files-list-title">
        <div className={styles.panelHeading}>
          <div><p className={styles.eyebrow}>DISPONIBLE ENTRE TUS DISPOSITIVOS</p><h2 id="account-files-list-title">Tus archivos <span>{files.length}</span></h2></div>
        </div>
        {loading ? <p className={styles.empty} role="status"><LoaderCircle size={16} className={styles.spinner} aria-hidden="true" /> Cargando tus archivos…</p>
          : errorMessage && files.length === 0 ? <p className={styles.empty}>No se pudo cargar la lista. Revisa tu conexión con el servidor e inténtalo de nuevo.</p>
            : files.length === 0 ? <div className={styles.empty}><FileText size={22} aria-hidden="true" /><strong>Aún no hay archivos guardados</strong><span>Los archivos que añadas aquí estarán asociados a tu cuenta.</span></div>
              : <ul className={styles.fileList}>{files.map((file) => {
                const isPreviewable = file.content_type === "application/pdf" || file.content_type.startsWith("image/");
                const Icon = file.content_type.startsWith("image/") ? ImageIcon : FileText;
                return <li className={styles.fileRow} key={file.id}>
                  <span className={styles.fileIcon}><Icon size={18} aria-hidden="true" /></span>
                  <div className={styles.fileDetails}>
                    <strong title={file.file_name}>{file.file_name}</strong>
                    <span>{displaySize(file.byte_size)} <i aria-hidden="true">·</i> {displayDate(file.created_at)}</span>
                  </div>
                  <div className={styles.fileActions}>
                    {isPreviewable && <a href={`/api/account/files/${encodeURIComponent(file.id)}?preview=1`} target="_blank" rel="noopener noreferrer" aria-label={`Visualizar ${file.file_name}`} title="Visualizar"><Eye size={16} aria-hidden="true" /></a>}
                    <a href={`/api/account/files/${encodeURIComponent(file.id)}`} aria-label={`Descargar ${file.file_name}`} title="Descargar"><Download size={16} aria-hidden="true" /></a>
                    <button type="button" onClick={() => void remove(file)} disabled={deletingId === file.id} aria-label={`Eliminar ${file.file_name}`} title="Eliminar">
                      {deletingId === file.id ? <LoaderCircle size={16} className={styles.spinner} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </li>;
              })}</ul>}
      </section>
      <p className={styles.privacyNote}>Estos archivos son privados de tu cuenta; no se comparten automáticamente con otras personas ni con tu organización.</p>
    </div>
  );
}
