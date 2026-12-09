"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  CalendarCheck,
  Users,
  Clock,
  Calculator,
  GitBranch,
  ShieldCheck,
  Activity,
  Bell,
  Trash2,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { useAdminAuth } from "../utils/auth";
import { FollowUpReminderModal } from "../components/FollowUpReminderModal";
import "../styles/admin.css";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  permissions?: string[];
  mainAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, permissions: ["dashboard.view", "dashboard.stats"] },
  { label: "Communications", href: "/admin/communications", icon: MessageSquare, permissions: ["communications.view"] },
  { label: "Quote Requests", href: "/admin/quotes", icon: FileText, permissions: ["quotes.view"] },
  { label: "Bookings & Jobs", href: "/admin/bookings", icon: CalendarCheck, permissions: ["bookings.view"] },
  { label: "Customers", href: "/admin/customers", icon: Users, permissions: ["customers.view"] },
  { label: "Availability", href: "/admin/availability", icon: Clock, permissions: ["availability.view"] },
  { label: "Ballpark Estimator", href: "/admin/estimator", icon: Calculator, permissions: ["estimator.view"] },
  { label: "Status Workflows", href: "/admin/workflows", icon: GitBranch, permissions: ["workflows.view", "workflows.manage_statuses"] },
  { label: "Administrators", href: "/admin/admins", icon: ShieldCheck, permissions: ["admins.view"] },
  { label: "Activity Logs", href: "/admin/audit-logs", icon: Activity, permissions: ["audit.view"], mainAdminOnly: true },
  { label: "Notifications", href: "/admin/notifications", icon: Bell, permissions: ["notifications.view"] },
  { label: "Trash", href: "/admin/trash", icon: Trash2, permissions: ["trash.view"] },
];

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { admin, loading, unreadNotifications, logout, hasAnyPermission } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !admin) {
      router.replace("/admin/login");
    }
  }, [loading, admin, router]);

  if (loading || !admin) {
    return (
      <div className="ecs-admin-root flex items-center justify-center min-h-screen">
        <div className="flex items-center gap-3 text-slate-600 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-[#28ABE3]" />
          <span>Loading Exclusive Cleaning Admin...</span>
        </div>
      </div>
    );
  }

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.mainAdminOnly && !admin.isMainAdmin) return false;
    if (!item.permissions || item.permissions.length === 0) return true;
    return hasAnyPermission(...item.permissions);
  });

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-white/10">
        <div className="text-[11px] uppercase tracking-widest text-[#28ABE3] font-bold">
          Exclusive Cleaning
        </div>
        <div className="text-base font-extrabold text-white mt-0.5">Admin Control Centre</div>
        <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/10 text-[11px] text-blue-100">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>{admin.isMainAdmin ? "Main Administrator" : admin.roleName}</span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto ecs-admin-scrollbar p-3 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? "bg-[#28ABE3] text-[#0A1C36] shadow-sm"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.href === "/admin/notifications" && unreadNotifications > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500 text-white">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-2">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-blue-200 hover:bg-white/10 transition-colors"
        >
          <span>View Public Website</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <div className="px-3 py-2 rounded-xl bg-white/5 text-xs">
          <div className="font-semibold text-white truncate">{admin.fullName}</div>
          <div className="text-[11px] text-slate-400 truncate">{admin.email}</div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-200 hover:bg-red-500/20 hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="ecs-admin-root flex min-h-screen lg:h-screen lg:overflow-hidden overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 ecs-admin-sidebar h-screen overflow-y-auto ecs-admin-scrollbar z-40">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] ecs-admin-sidebar h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 text-white/80 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-screen lg:overflow-y-auto ecs-admin-scrollbar">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                aria-label="Open admin menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">{title}</h1>
                {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {actions}
              <Link
                href="/admin/notifications"
                className="relative p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadNotifications > 99 ? "99+" : unreadNotifications}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto min-w-0">{children}</main>
      </div>
      <FollowUpReminderModal />
    </div>
  );
}
