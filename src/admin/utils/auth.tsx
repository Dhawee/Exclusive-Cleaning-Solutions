"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { AdminUser } from "../types";
import {
  adminFetch,
  clearStoredAdminToken,
  getBackendBaseUrl,
  getStoredAdminToken,
  setStoredAdminToken,
} from "./api";

interface AdminAuthContextValue {
  admin: AdminUser | null;
  loading: boolean;
  unreadNotifications: number;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
  login: (email: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  hasAnyPermission: (...perms: string[]) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

const PUBLIC_ADMIN_ROUTES = ["/admin/login", "/admin/forgot-password", "/admin/setup-account"];

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const router = useRouter();
  const pathname = usePathname();

  const refreshSession = useCallback(async () => {
    const token = getStoredAdminToken();
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }

    try {
      const data = await adminFetch<{
        success: boolean;
        admin: AdminUser;
        unreadNotifications: number;
      }>("/api/admin/auth/me");
      setAdmin(data.admin);
      setUnreadNotifications(data.unreadNotifications || 0);
    } catch {
      clearStoredAdminToken();
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const handleUnauth = (evt: Event) => {
      const detail = (evt as CustomEvent<{ message?: string }>).detail;
      if (typeof window !== "undefined" && detail?.message) {
        window.sessionStorage.setItem("ecs_admin_session_notice", detail.message);
      }
      setAdmin(null);
      if (pathname && !PUBLIC_ADMIN_ROUTES.includes(pathname)) {
        router.replace("/admin/login?reason=expired");
      }
    };
    window.addEventListener("ecs-admin-unauthorized", handleUnauth);
    return () => window.removeEventListener("ecs-admin-unauthorized", handleUnauth);
  }, [pathname, router]);

  // Real-time SSE listener for notifications & updates
  useEffect(() => {
    if (!admin) return;
    let source: EventSource | null = null;
    let cancelled = false;

    async function connectSse() {
      try {
        const res = await adminFetch<{ success: boolean; sseToken: string }>("/api/admin/auth/sse-token", {
          method: "POST",
        });
        if (cancelled) return;
        source = new EventSource(`${getBackendBaseUrl()}/api/admin/events?sseToken=${encodeURIComponent(res.sseToken)}`);
        source.addEventListener("notification", () => {
          setUnreadNotifications((c) => c + 1);
          window.dispatchEvent(new CustomEvent("ecs-admin-realtime"));
        });
        const forwardEvent = (name: string) => {
          source?.addEventListener(name, (evt) => {
            window.dispatchEvent(new CustomEvent("ecs-admin-realtime", { detail: { type: name, data: (evt as MessageEvent).data } }));
          });
        };
        forwardEvent("quote_created");
        forwardEvent("quote_updated");
        forwardEvent("booking_created");
        forwardEvent("booking_updated");
        forwardEvent("message_received");
        forwardEvent("message_synced");
        forwardEvent("whatsapp_message");
        forwardEvent("call_status");
      } catch {
        // SSE optional fallback; polling/manual refresh still works
      }
    }

    connectSse();
    return () => {
      cancelled = true;
      source?.close();
    };
  }, [admin]);

  const login = async (email: string, password: string, remember = false) => {
    const data = await adminFetch<{ success: boolean; token: string; admin: AdminUser }>(
      "/api/admin/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    setStoredAdminToken(data.token, remember);
    setAdmin(data.admin);
    await refreshSession();
  };

  const logout = async () => {
    try {
      await adminFetch("/api/admin/auth/logout", { method: "POST" });
    } catch {
      // ignore network error during sign out
    } finally {
      clearStoredAdminToken();
      setAdmin(null);
      router.replace("/admin/login");
    }
  };

  const hasPermission = useCallback(
    (perm: string) => {
      if (!admin) return false;
      if (admin.isMainAdmin) return true;
      return admin.permissions.includes(perm);
    },
    [admin]
  );

  const hasAnyPermission = useCallback(
    (...perms: string[]) => {
      if (!admin) return false;
      if (admin.isMainAdmin) return true;
      return perms.some((p) => admin.permissions.includes(p));
    },
    [admin]
  );

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        loading,
        unreadNotifications,
        setUnreadNotifications,
        login,
        logout,
        refreshSession,
        hasPermission,
        hasAnyPermission,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
}
