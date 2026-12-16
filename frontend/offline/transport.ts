import { invoke } from "@tauri-apps/api/core";
import { AxiosError, AxiosHeaders, type AxiosInstance } from "axios";

export const getApiBaseUrl = () => "/";
export const getAuthHeaders = async () => ({});

export function localPath(raw: string) {
  const url = new URL(raw, "https://127.0.0.1/");
  if (
    !raw.startsWith("/api/v1/") ||
    url.origin !== "https://127.0.0.1" ||
    !url.pathname.startsWith("/api/v1/") ||
    /[%\\#]/.test(url.pathname)
  )
    throw new Error("Only local PDF commands are allowed");
  return url.pathname + url.search;
}

export type Result = {
  data?: unknown;
  bytes?: string;
  mime?: string;
  name?: string;
  error?: string;
};
export type Payload = { path: string; fields: [string, string][]; files: string[] };
declare global {
  interface Window {
    localPdf?: (payload: Payload) => Promise<Result>;
  }
}

async function encode(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let value = "";
  for (let i = 0; i < bytes.length; i += 32768)
    value += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(value);
}

export function setupApiInterceptors(client: AxiosInstance) {
  client.defaults.adapter = async (config) => {
    if (config.baseURL !== "/") throw new Error("Remote backend disabled");
    localPath(config.url ?? "");
    const payload: Payload = {
      path: localPath(client.getUri(config)),
      fields: [],
      files: [],
    };
    if (config.data instanceof FormData) {
      for (const [key, value] of config.data.entries()) {
        if (typeof value === "string") payload.fields.push([key, value]);
        else if (key === "fileInput") payload.files.push(await encode(value));
        else throw new Error("Unsupported file field: " + key);
      }
    }
    const result = window.localPdf
      ? await window.localPdf(payload)
      : await invoke<Result>("process_pdf", { payload });
    if (result.error)
      throw new AxiosError(result.error, "ERR_BAD_REQUEST", config);
    const headers = new AxiosHeaders();
    let data = result.data;
    if (result.bytes !== undefined) {
      const bytes = Uint8Array.from(atob(result.bytes), (c) => c.charCodeAt(0));
      data =
        config.responseType === "arraybuffer"
          ? bytes.buffer
          : new Blob([bytes], { type: result.mime });
      headers.set("content-type", result.mime);
      headers.set(
        "content-disposition",
        'attachment; filename="' + result.name + '"',
      );
    }
    return { data, status: 200, statusText: "OK", headers, config };
  };
}
