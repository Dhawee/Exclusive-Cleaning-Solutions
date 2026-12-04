const TOKEN_STORAGE_KEY = "ecs_admin_jwt";

export function getBackendBaseUrl(): string {
  if (typeof window !== "undefined") {
    const envUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/+$/, "");
    // Local dev fallback when backend runs on port 4000
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      return "http://localhost:4000";
    }
  }
  return (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000").replace(/\/+$/, "");
}

export function getStoredAdminToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) || window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredAdminToken(token: string, remember = false): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  if (remember) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

export function clearStoredAdminToken(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isUnauthorizedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}

export async function adminFetch<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredAdminToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${getBackendBaseUrl()}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      "Unable to reach the admin backend server. Please confirm the backend service is running and try again.",
      503,
      "BACKEND_UNREACHABLE"
    );
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const isAuthAttempt =
      path.startsWith("/api/admin/auth/login") ||
      path.startsWith("/api/admin/auth/forgot-password") ||
      path.startsWith("/api/admin/auth/reset-password") ||
      path.startsWith("/api/admin/auth/setup-account");

    if (res.status === 401 && !isAuthAttempt && typeof window !== "undefined") {
      clearStoredAdminToken();
      if (
        !window.location.pathname.startsWith("/admin/login") &&
        !window.location.pathname.startsWith("/admin/forgot-password") &&
        !window.location.pathname.startsWith("/admin/setup-account")
      ) {
        window.dispatchEvent(
          new CustomEvent("ecs-admin-unauthorized", {
            detail: {
              message: data?.message || "Your session has expired. Please sign in again.",
            },
          })
        );
      }
    }
    throw new ApiError(
      data?.message || `Request failed (${res.status})`,
      res.status,
      data?.code
    );
  }

  return data as T;
}

export async function downloadAdminExport(
  dataset: "customers" | "quotes" | "bookings" | "communications",
  format: "csv" | "xlsx" | "pdf",
  queryParams: Record<string, string | undefined>
): Promise<void> {
  const params = new URLSearchParams();
  params.set("format", format);
  Object.entries(queryParams).forEach(([k, v]) => {
    if (v !== undefined && v !== "") params.set(k, v);
  });

  const token = getStoredAdminToken();
  const res = await fetch(
    `${getBackendBaseUrl()}/api/admin/exports/${dataset}?${params.toString()}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: "Export failed" }));
    throw new ApiError(err.message || "Export failed", res.status);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : `ecs-${dataset}.${format}`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
