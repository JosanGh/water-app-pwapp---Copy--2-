import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

interface RecordListControlsProps {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  newestFirst: boolean;
  onNewestFirstChange: (newestFirst: boolean) => void;
  sortEnabled?: boolean;
}

export function RecordListControls({ total, page, pageSize, onPageChange, newestFirst, onNewestFirstChange, sortEnabled = true }: RecordListControlsProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const buttonClass = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-[#C8DDD3] px-2 text-xs font-semibold text-[#134E36] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#27463B] dark:text-emerald-200";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#E3EFE9] py-2 dark:border-[#1E372D]">
      <span className="text-[11px] text-[#567467] dark:text-emerald-300/70">Showing {first}–{last} of {total}</span>
      <div className="flex items-center gap-1.5">
        {sortEnabled && <button type="button" onClick={() => onNewestFirstChange(!newestFirst)} className={`${buttonClass} gap-1`} aria-label={newestFirst ? "Show oldest entries first" : "Show newest entries first"}>
          {newestFirst ? <ArrowDown size={13} /> : <ArrowUp size={13} />}{newestFirst ? "Newest first" : "Oldest first"}
        </button>}
        <span className="px-1 text-[11px] tabular-nums text-[#567467] dark:text-emerald-300/70">{page}/{pageCount}</span>
        <button type="button" className={buttonClass} onClick={() => onPageChange(1)} disabled={page <= 1} aria-label="First page"><ChevronsLeft size={14} /></button>
        <button type="button" className={buttonClass} onClick={() => onPageChange(Math.max(1, page - 1))} disabled={page <= 1} aria-label="Previous page"><ChevronLeft size={14} /></button>
        <button type="button" className={buttonClass} onClick={() => onPageChange(Math.min(pageCount, page + 1))} disabled={page >= pageCount} aria-label="Next page"><ChevronRight size={14} /></button>
        <button type="button" className={buttonClass} onClick={() => onPageChange(pageCount)} disabled={page >= pageCount} aria-label="Last page"><ChevronsRight size={14} /></button>
      </div>
    </div>
  );
}
