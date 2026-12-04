"use client";

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
}

interface AdminToastContextValue {
  showToast: (input: { type: ToastType; title?: string; message: string; durationMs?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  dismissToast: (id: string) => void;
}

const AdminToastContext = createContext<AdminToastContextValue | null>(null);

export function AdminToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({
      type,
      title,
      message,
      durationMs,
    }: {
      type: ToastType;
      title?: string;
      message: string;
      durationMs?: number;
    }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);

      // Ordinary success/info auto-dismiss after 4.5s; errors stay until closed manually unless overridden
      const effectiveDuration =
        durationMs !== undefined
          ? durationMs
          : type === "error"
            ? 0
            : type === "warning"
              ? 7000
              : 4500;

      if (effectiveDuration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, effectiveDuration);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  const value = useMemo<AdminToastContextValue>(
    () => ({
      showToast,
      success: (message, title) => showToast({ type: "success", message, title }),
      error: (message, title) => showToast({ type: "error", message, title }),
      warning: (message, title) => showToast({ type: "warning", message, title }),
      info: (message, title) => showToast({ type: "info", message, title }),
      dismissToast,
    }),
    [showToast, dismissToast]
  );

  const styleMap: Record<ToastType, { wrap: string; icon: React.ReactNode; defaultTitle: string }> = {
    success: {
      wrap: "bg-emerald-50 border-emerald-300 text-emerald-950",
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />,
      defaultTitle: "Success",
    },
    error: {
      wrap: "bg-red-50 border-red-300 text-red-950",
      icon: <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />,
      defaultTitle: "Action Required",
    },
    warning: {
      wrap: "bg-amber-50 border-amber-300 text-amber-950",
      icon: <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />,
      defaultTitle: "Notice",
    },
    info: {
      wrap: "bg-blue-50 border-blue-300 text-slate-900",
      icon: <Info className="w-5 h-5 text-[#28ABE3] shrink-0 mt-0.5" />,
      defaultTitle: "Information",
    },
  };

  return (
    <AdminToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-2.5 p-4 pointer-events-none"
      >
        {toasts.map((t) => {
          const st = styleMap[t.type];
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto w-full max-w-sm rounded-2xl border shadow-2xl p-4 flex items-start gap-3 text-xs transition-all ${st.wrap}`}
            >
              {st.icon}
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-[12px] leading-snug">{t.title || st.defaultTitle}</div>
                <p className="mt-0.5 leading-relaxed break-words">{t.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="p-1 rounded-lg hover:bg-black/5 shrink-0 opacity-75 hover:opacity-100"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </AdminToastContext.Provider>
  );
}

export function useAdminToast(): AdminToastContextValue {
  const ctx = useContext(AdminToastContext);
  if (!ctx) {
    throw new Error("useAdminToast must be used within AdminToastProvider");
  }
  return ctx;
}
