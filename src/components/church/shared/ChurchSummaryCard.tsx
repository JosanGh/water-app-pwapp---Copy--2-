
import React from "react";

interface Props {
  title: string;
  value: number | string;
  description?: string;
  icon?: React.ReactNode;
}

export default function ChurchSummaryCard({
  title,
  value,
  description,
  icon,
}: Props) {
  return (
    <div className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-900">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
          {title}
        </p>
        {icon && (
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:group-hover:bg-emerald-950">
            {icon}
          </span>
        )}
      </div>

      <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        {value}
      </p>

      {description && (
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </div>
  );
}