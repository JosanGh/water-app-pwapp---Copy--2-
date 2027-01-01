import React from "react";
import { ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";

export function SortableHeader({
  label,
  sortKey,
  sortConfig,
  onSort,
  align = "left",
  className = "",
}) {
  const active = sortConfig?.key === sortKey;
  const Icon = !active
    ? ArrowUpDown
    : sortConfig.direction === "asc"
      ? ArrowUp
      : ArrowDown;

  return (
    <th
      className={`p-2 select-none ${
        align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 font-semibold hover:text-[#1C8C9E] transition ${
          align === "right" ? "flex-row-reverse" : ""
        } ${active ? "text-[#0B3B45]" : "text-gray-700"}`}
        aria-label={`Sort by ${label} (${active ? sortConfig.direction : "unsorted"})`}
      >
        <span>{label}</span>
        <Icon size={12} className={active ? "text-[#1C8C9E]" : "opacity-50"} />
      </button>
    </th>
  );
}
