"use client";

import React from "react";
import { RequestStatusOption } from "../types";

export function StatusBadge({
  code,
  label,
  bg,
  text,
  statuses,
}: {
  code: string;
  label?: string;
  bg?: string;
  text?: string;
  statuses?: RequestStatusOption[];
}) {
  const matched = statuses?.find((s) => s.code === code);
  const displayLabel = label || matched?.label || code.replace(/_/g, " ");
  const badgeBg = bg || matched?.badge_bg || "#F1F5F9";
  const badgeText = text || matched?.badge_text || "#334155";

  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize whitespace-nowrap border"
      style={{
        backgroundColor: badgeBg,
        color: badgeText,
        borderColor: `${badgeText}33`,
      }}
    >
      {displayLabel}
    </span>
  );
}
