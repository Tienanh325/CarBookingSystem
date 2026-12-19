import type { AuthResult } from "../types";
export const API_URL = import.meta.env.VITE_API_URL ?? "/api";
const KEY = "gorent.session";
export function session(): AuthResult | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
export function signInPath() {
  return sessionStorage.getItem("gorent.signoutReason") === "passwordChanged"
    ? "/login?passwordChanged=1"
    : "/login";
}
export function saveSession(value: AuthResult | null, reason?: "passwordChanged") {
  if (value) sessionStorage.removeItem("gorent.signoutReason");
  else if (reason) sessionStorage.setItem("gorent.signoutReason", reason);
  if (value) sessionStorage.setItem(KEY, JSON.stringify(value));
  else sessionStorage.removeItem(KEY);
  window.dispatchEvent(new Event("session.changed"));
}
export class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
  }
}
let refreshing: { token: string; result: Promise<AuthResult> } | null = null;
export async function refreshSession() {
  const token = session()?.tokens.refreshToken;
  if (!token) throw new ApiRequestError("Vui lòng đăng nhập", 401);
  if (refreshing?.token === token) return refreshing.result;
  const result = (async () => {
    const res = await fetch(API_URL + "/auth/refresh-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: token }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await res.json().catch(() => null);
    // A response from an old socket must never restore or clear a newer session.
    if (session()?.tokens.refreshToken !== token)
      throw new ApiRequestError("Phiên đăng nhập đã thay đổi.", 401);
    if (res.status === 401) {
      saveSession(null);
      throw new ApiRequestError("Phiên đăng nhập đã hết hạn", 401);
    }
    if (!res.ok || !payload?.data?.tokens?.accessToken || !payload.data.tokens.refreshToken)
      throw new ApiRequestError("Chưa thể làm mới phiên đăng nhập. Vui lòng thử lại.", res.status);
    saveSession(payload.data);
    return payload.data as AuthResult;
  })().finally(() => {
    if (refreshing?.result === result) refreshing = null;
  });
  refreshing = { token, result };
  return result;
}
export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const current = session();
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        ...(current ? { Authorization: "Bearer " + current.tokens.accessToken } : {}),
        ...init.headers
      }
    });
  } catch {
    throw new ApiRequestError("Không kết nối được máy chủ. Vui lòng thử lại.", 0);
  }
  if (res.status === 401 && retry && current && !path.startsWith("/auth/")) {
    await refreshSession();
    return apiRequest<T>(path, init, false);
  }
  const payload = await res
    .json()
    .catch(() => ({ error: { message: "Máy chủ trả về dữ liệu không hợp lệ" } }));
  if (!res.ok || !payload.success)
    throw new ApiRequestError(payload.error?.message ?? "Yêu cầu thất bại", res.status, payload.error?.code);
  return payload.data as T;
}
export const mutate = <T>(path: string, body: unknown = {}, method = "POST") =>
  apiRequest<T>(path, { method, body: JSON.stringify(body) });

export async function downloadFile(path: string, retry = true): Promise<{ blob: Blob; filename: string }> {
  const current = session();
  const response = await fetch(API_URL + path, {
    headers: current ? { Authorization: "Bearer " + current.tokens.accessToken } : {},
    signal: AbortSignal.timeout(15000)
  });
  if (response.status === 401 && retry && current) {
    await refreshSession();
    return downloadFile(path, false);
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiRequestError(payload?.error?.message ?? "Không thể tải báo cáo", response.status);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? "gorent-report.csv";
  return { blob: await response.blob(), filename };
}
