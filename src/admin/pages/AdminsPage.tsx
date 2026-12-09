"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Plus, Mail, X, CheckCircle2, AlertCircle, UserCheck, UserX, Trash2 } from "lucide-react";
import { AdminShell } from "../layouts/AdminShell";
import { AdminUser, PermissionCatalogItem } from "../types";
import { adminFetch, isUnauthorizedError } from "../utils/api";
import { useAdminAuth } from "../utils/auth";
import { useAdminToast } from "../components/AdminToast";
import { formatDateTime } from "../utils/formatters";

export function AdminsPage() {
  const { admin: currentAdmin } = useAdminAuth();
  const toast = useAdminToast();
  const isMain = Boolean(currentAdmin?.isMainAdmin);

  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [roleTemplates, setRoleTemplates] = useState<Record<string, string[]>>({});
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    roleName: "Operations Manager",
    permissions: [] as string[],
  });

  const loadAdmins = useCallback(async () => {
    try {
      const [aRes, cRes] = await Promise.all([
        adminFetch<{ administrators: AdminUser[] }>("/api/admin/admins"),
        adminFetch<{ catalog: PermissionCatalogItem[]; roleTemplates: Record<string, string[]> }>(
          "/api/admin/admins/permissions-catalog"
        ),
      ]);
      setAdmins(aRes.administrators);
      setCatalog(cRes.catalog);
      setRoleTemplates(cRes.roleTemplates);
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load administrators." });
      }
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const sections = Array.from(new Set(catalog.map((c) => c.section)));

  const togglePermission = (key: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(key)
        ? prev.permissions.filter((k) => k !== key)
        : [...prev.permissions, key],
    }));
  };

  const handleOpenCreate = () => {
    setEditingAdmin(null);
    setForm({
      fullName: "",
      email: "",
      phone: "",
      roleName: "Operations Manager",
      permissions: roleTemplates["Operations Manager"] || [],
    });
    setShowCreate(true);
  };

  const handleOpenEdit = (target: AdminUser) => {
    setEditingAdmin(target);
    setForm({
      fullName: target.fullName,
      email: target.email,
      phone: target.phone || "",
      roleName: target.roleName,
      permissions: [...target.permissions],
    });
    setShowCreate(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      if (editingAdmin) {
        await adminFetch(`/api/admin/admins/${editingAdmin.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            fullName: form.fullName,
            email: form.email,
            phone: form.phone || null,
            roleName: form.roleName,
            permissions: editingAdmin.isMainAdmin ? undefined : form.permissions,
          }),
        });
        const msg = `Updated administrator ${form.fullName}.`;
        setBanner({ type: "ok", text: msg });
        toast.success(msg);
      } else {
        const res = await adminFetch<{ message: string }>("/api/admin/admins", {
          method: "POST",
          body: JSON.stringify(form),
        });
        setBanner({ type: "ok", text: res.message });
        toast.success(res.message);
      }
      setShowCreate(false);
      await loadAdmins();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Operation failed.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleToggleActive = async (target: AdminUser) => {
    setBanner(null);
    try {
      await adminFetch(`/api/admin/admins/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !target.isActive }),
      });
      const msg = `${target.fullName} has been ${target.isActive ? "deactivated" : "activated"}.`;
      setBanner({ type: "ok", text: msg });
      toast.success(msg);
      await loadAdmins();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Status change failed.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleResendInvite = async (target: AdminUser) => {
    setBanner(null);
    try {
      const res = await adminFetch<{ message: string }>(`/api/admin/admins/${target.id}/resend-invite`, {
        method: "POST",
      });
      setBanner({ type: "ok", text: res.message });
      toast.success(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to resend invite.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
    }
  };

  const handleDeleteAdmin = async (target: AdminUser) => {
    if (!confirm(`Move administrator "${target.fullName}" (${target.email}) to Trash? Historical records will be preserved.`)) {
      return;
    }
    setBanner(null);
    try {
      const res = await adminFetch<{ message: string }>(`/api/admin/admins/${target.id}`, {
        method: "DELETE",
      });
      setBanner({ type: "ok", text: res.message });
      toast.success(res.message);
      await loadAdmins();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        const msg = err instanceof Error ? err.message : "Failed to delete administrator.";
        setBanner({ type: "err", text: msg });
        toast.error(msg);
      }
    }
  };

  return (
    <AdminShell
      title="Administrator Accounts & Role-Based Permissions"
      subtitle="Main Administrator control over admin accounts, invitations, activation, and granular RBAC permissions."
      actions={
        isMain ? (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#102B4E] text-white text-xs font-bold hover:bg-[#0B203B]"
          >
            <Plus className="w-4 h-4 text-[#28ABE3]" />
            <span>Invite Administrator</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {banner && (
          <div
            className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
              banner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {banner.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="ecs-admin-card overflow-hidden">
          <div className="w-full overflow-x-auto lg:overflow-x-visible ecs-admin-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Administrator</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden md:table-cell">Role</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3">Status</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden lg:table-cell">Permissions</th>
                  <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell">Last Login</th>
                  {isMain && <th className="px-2.5 py-2.5 xl:px-3 xl:py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.map((a) => (
                  <tr key={a.id} className={!a.isActive ? "opacity-60" : ""}>
                    <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 min-w-0">
                      <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                        <span className="break-words">{a.fullName}</span>
                        {a.isMainAdmin && (
                          <span className="px-2 py-0.5 rounded-full bg-[#102B4E] text-[#28ABE3] text-[10px] font-bold">
                            Main Admin
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 break-all">{a.email}</div>
                      <div className="text-[11px] text-slate-600 md:hidden">{a.roleName}</div>
                      <div className="text-[11px] text-slate-400 2xl:hidden">Last login: {formatDateTime(a.lastLoginAt)}</div>
                    </td>
                    <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden md:table-cell font-semibold text-slate-700">{a.roleName}</td>
                    <td className="px-2.5 py-2.5 xl:px-3 xl:py-3">
                      <div className="flex flex-col gap-1">
                        <span
                          className={`inline-flex w-fit px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            a.isActive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                          }`}
                        >
                          {a.isActive ? "Active" : "Deactivated"}
                        </span>
                        {!a.hasActivated && (
                          <span className="text-[10px] text-amber-700 font-semibold">Pending Invite Setup</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden lg:table-cell text-slate-600">
                      {a.isMainAdmin ? "Unrestricted (All Permissions)" : `${a.permissions.length} granted`}
                    </td>
                    <td className="px-2.5 py-2.5 xl:px-3 xl:py-3 hidden 2xl:table-cell text-slate-500">{formatDateTime(a.lastLoginAt)}</td>
                    {isMain && (
                      <td className="p-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(a)}
                          className="px-2.5 py-1 rounded-lg bg-[#EAF1F8] text-[#102B4E] font-bold hover:bg-[#d8e8f5]"
                        >
                          Edit / Permissions
                        </button>
                        {!a.hasActivated && !a.isMainAdmin && (
                          <button
                            type="button"
                            onClick={() => handleResendInvite(a)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 inline-flex items-center gap-1"
                          >
                            <Mail className="w-3 h-3" /> Resend Invite
                          </button>
                        )}
                        {!a.isMainAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(a)}
                              className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 ${
                                a.isActive
                                  ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              }`}
                            >
                              {a.isActive ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                              <span>{a.isActive ? "Deactivate" : "Activate"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAdmin(a)}
                              className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold hover:bg-red-100 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create / Edit Admin & Granular RBAC Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <form
            onSubmit={handleSave}
            className="w-full max-w-3xl bg-white rounded-3xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto ecs-admin-scrollbar text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#28ABE3]" />
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingAdmin ? `Manage ${editingAdmin.fullName}` : "Create & Invite Administrator"}
                </h2>
              </div>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Full Name *"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="email"
                required
                placeholder="Email Address *"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                placeholder="Telephone Number"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                required
                placeholder="Role Title (e.g. Operations Manager)"
                value={form.roleName}
                onChange={(e) => setForm({ ...form, roleName: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            {!editingAdmin?.isMainAdmin && (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">Granular Section Permissions</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500">Apply preset:</span>
                    {Object.keys(roleTemplates).map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            roleName: tpl,
                            permissions: roleTemplates[tpl],
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#EAF1F8] text-[#102B4E] font-semibold"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto ecs-admin-scrollbar pr-1">
                  {sections.map((section) => {
                    const items = catalog.filter((c) => c.section === section && !c.mainAdminOnly);
                    if (items.length === 0) return null;
                    return (
                      <div key={section} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="font-bold text-[#102B4E]">{section}</div>
                        {items.map((item) => (
                          <label key={item.key} className="flex items-start gap-2 text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.permissions.includes(item.key)}
                              onChange={() => togglePermission(item.key)}
                              className="mt-0.5 rounded border-slate-300"
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#102B4E] text-white font-bold">
                {editingAdmin ? "Save Changes" : "Create & Send Invite"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
