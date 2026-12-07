"use client";

import React from "react";
import { History, ArrowRight } from "lucide-react";
import { StatusHistoryEntry } from "../types";
import { formatDateTime, formatHumanStatus } from "../utils/formatters";

export function StatusHistoryPanel({ history }: { history: StatusHistoryEntry[] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
        <History className="w-3.5 h-3.5 text-[#28ABE3]" />
        <span>Status History ({history.length})</span>
      </div>

      {history.length === 0 ? (
        <p className="text-xs text-slate-400 italic">No status history recorded yet.</p>
      ) : (
        <div className="space-y-2.5 max-h-64 overflow-y-auto ecs-admin-scrollbar pr-1">
          {history.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  {item.previous_status ? (
                    <>
                      <span className="text-slate-500">{formatHumanStatus(item.previous_status)}</span>
                      <ArrowRight className="w-3 h-3 text-[#28ABE3]" />
                      <span className="text-[#102B4E]">{formatHumanStatus(item.new_status)}</span>
                    </>
                  ) : (
                    <span className="text-[#102B4E]">Initial: {formatHumanStatus(item.new_status)}</span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">{formatDateTime(item.created_at)}</span>
              </div>
              <div className="text-[11px] text-slate-500">By: {item.changed_by_label}</div>
              {item.reason_note && (
                <div className="text-slate-600 bg-white p-2 rounded-lg border border-slate-100 mt-1">
                  {item.reason_note}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
