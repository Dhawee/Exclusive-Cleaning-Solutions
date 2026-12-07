"use client";

import React, { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { downloadAdminExport } from "../utils/api";

export function ExportToolbar({
  dataset,
  filters,
  recordId,
  selectedIds,
  label = "Export",
}: {
  dataset: "customers" | "quotes" | "bookings" | "communications";
  filters?: Record<string, string | undefined>;
  recordId?: string;
  selectedIds?: string[];
  label?: string;
}) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleExport = async (format: "csv" | "xlsx" | "pdf") => {
    setDownloading(format);
    setError("");
    try {
      const params: Record<string, string | undefined> = { ...(filters || {}) };
      if (recordId) params.id = recordId;
      if (selectedIds && selectedIds.length > 0) params.ids = selectedIds.join(",");
      await downloadAdminExport(dataset, format, params);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
        <span className="text-[11px] font-semibold text-slate-500 px-2 flex items-center gap-1">
          <Download className="w-3.5 h-3.5 text-[#28ABE3]" />
          {label}:
        </span>
        {(["csv", "xlsx", "pdf"] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            disabled={downloading !== null}
            onClick={() => handleExport(fmt)}
            className="px-2.5 py-1 rounded-lg text-xs font-bold uppercase text-[#102B4E] hover:bg-[#EAF1F8] transition-colors disabled:opacity-50 inline-flex items-center gap-1"
          >
            {downloading === fmt && <Loader2 className="w-3 h-3 animate-spin" />}
            {fmt}
          </button>
        ))}
      </div>
      {error && <span className="text-[11px] text-red-600">{error}</span>}
    </div>
  );
}
