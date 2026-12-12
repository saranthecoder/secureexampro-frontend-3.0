import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

export const TableSkeleton: React.FC<{
  rows?: number;
  cols?: number;
  className?: string;
}> = ({ rows = 5, cols = 5, className = "" }) => (
  <div className={`w-full overflow-hidden rounded-xl border border-slate-200 bg-white ${className}`}>
    <div className="grid gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: cols }).map((_, idx) => (
        <Skeleton key={idx} className="h-3 w-20 bg-slate-200" />
      ))}
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className="grid items-center gap-3 px-4 py-3.5"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, cIdx) => (
            <div key={cIdx} className="space-y-1.5">
              <Skeleton
                className={`h-3.5 bg-slate-200/80 ${
                  cIdx === 0 ? "w-4/5" : cIdx === cols - 1 ? "ml-auto w-16" : "w-3/5"
                }`}
              />
              {cIdx === 0 && <Skeleton className="h-2.5 w-1/2 bg-slate-100" />}
            </div>
          ))}
        </div>
      ))}
    </div>
  </div>
);

export const CardListSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 gap-3">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <div className="flex items-start gap-3 flex-1">
          <Skeleton className="mt-1 h-4 w-4 rounded bg-slate-200 shrink-0" />
          <div className="space-y-2 flex-1 max-w-xl">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-48 bg-slate-200" />
              <Skeleton className="h-4 w-14 rounded-full bg-slate-100" />
              <Skeleton className="h-4 w-16 rounded-full bg-slate-100" />
            </div>
            <Skeleton className="h-3 w-72 bg-slate-100" />
          </div>
        </div>
        <div className="flex items-center gap-2 self-end md:self-center">
          <Skeleton className="h-8 w-20 rounded-lg bg-slate-200/80" />
          <Skeleton className="h-8 w-16 rounded-lg bg-slate-200/80" />
          <Skeleton className="h-8 w-20 rounded-lg bg-slate-200/80" />
        </div>
      </div>
    ))}
  </div>
);

export const KpiGridSkeleton: React.FC<{
  count?: number;
  compact?: boolean;
  colsClass?: string;
}> = ({ count = 6, compact = false, colsClass = "grid-cols-2 md:grid-cols-3 lg:grid-cols-6" }) => (
  <div className={`grid gap-2.5 ${colsClass}`}>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className={`rounded-xl border border-slate-200 bg-white ${
          compact ? "px-3 py-2 flex items-center justify-between" : "p-3.5 space-y-2"
        }`}
      >
        <Skeleton className={compact ? "h-2.5 w-14 bg-slate-200" : "h-3 w-20 bg-slate-200"} />
        <Skeleton className={compact ? "h-5 w-8 bg-slate-200" : "h-6 w-12 bg-slate-200"} />
      </div>
    ))}
  </div>
);

export const AnalysisSkeleton: React.FC = () => (
  <div className="space-y-4">
    <KpiGridSkeleton count={4} colsClass="grid-cols-2 md:grid-cols-4" />
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-48 bg-slate-200" />
        <Skeleton className="h-7 w-28 rounded-lg bg-slate-100" />
      </div>
      <div className="grid grid-cols-6 gap-3 items-end h-36 pt-4">
        {[65, 90, 45, 80, 55, 70].map((h, i) => (
          <Skeleton key={i} className="w-full rounded-t-md bg-slate-200/80" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
    <TableSkeleton rows={4} cols={5} />
  </div>
);

export const FormModalSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="space-y-4 p-5">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="space-y-2">
          <Skeleton className="h-3 w-24 bg-slate-200" />
          <Skeleton className="h-9 w-full rounded-md bg-slate-100" />
        </div>
      ))}
    </div>
    <div className="flex justify-end gap-2 pt-2">
      <Skeleton className="h-9 w-24 rounded-lg bg-slate-200" />
      <Skeleton className="h-9 w-32 rounded-lg bg-slate-200" />
    </div>
  </div>
);

export const CodingWorkspaceSkeleton: React.FC = () => (
  <div className="h-screen w-screen bg-slate-950 text-slate-200 flex flex-col overflow-hidden">
    {/* Header Bar */}
    <div className="h-14 border-b border-slate-800 bg-slate-900 px-4 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3">
        <Skeleton className="h-7 w-7 rounded-lg bg-slate-800" />
        <Skeleton className="h-4 w-44 bg-slate-800" />
        <Skeleton className="h-5 w-16 rounded-full bg-slate-800" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-7 w-28 rounded-lg bg-slate-800" />
        <Skeleton className="h-7 w-24 rounded-lg bg-slate-800" />
      </div>
    </div>
    {/* Split Pane Body */}
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-px bg-slate-800 overflow-hidden">
      {/* Left Problem Statement Skeleton */}
      <div className="lg:col-span-5 bg-slate-950 p-6 space-y-4 overflow-hidden">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-52 bg-slate-800" />
          <Skeleton className="h-5 w-14 rounded-full bg-slate-800" />
        </div>
        <div className="space-y-2 pt-2">
          <Skeleton className="h-3.5 w-full bg-slate-900" />
          <Skeleton className="h-3.5 w-11/12 bg-slate-900" />
          <Skeleton className="h-3.5 w-4/5 bg-slate-900" />
        </div>
        <Skeleton className="h-32 w-full rounded-xl bg-slate-900" />
        <Skeleton className="h-24 w-full rounded-xl bg-slate-900" />
      </div>
      {/* Right Editor + Console Skeleton */}
      <div className="lg:col-span-7 bg-slate-950 flex flex-col overflow-hidden">
        <div className="h-10 border-b border-slate-800 px-4 flex items-center justify-between bg-slate-900/60">
          <Skeleton className="h-5 w-20 bg-slate-800" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-16 rounded bg-slate-800" />
            <Skeleton className="h-6 w-16 rounded bg-slate-800" />
          </div>
        </div>
        <div className="flex-1 p-5 space-y-2.5">
          {[45, 70, 55, 85, 60, 75, 40, 30].map((w, idx) => (
            <Skeleton key={idx} className="h-3.5 bg-slate-900" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="h-44 border-t border-slate-800 bg-slate-900/50 p-4 space-y-2">
          <div className="flex gap-2">
            <Skeleton className="h-6 w-16 rounded bg-slate-800" />
            <Skeleton className="h-6 w-16 rounded bg-slate-800" />
            <Skeleton className="h-6 w-24 rounded bg-slate-800" />
          </div>
          <Skeleton className="h-24 w-full rounded-lg bg-slate-900" />
        </div>
      </div>
    </div>
  </div>
);

export const ExamPageSkeleton: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex flex-col">
    <div className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-8 rounded-lg bg-slate-200" />
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-48 bg-slate-200" />
          <Skeleton className="h-3 w-28 bg-slate-100" />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-24 rounded-lg bg-slate-200" />
        <Skeleton className="h-8 w-28 rounded-lg bg-slate-200" />
      </div>
    </div>
    <div className="max-w-6xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex justify-between">
          <Skeleton className="h-5 w-32 bg-slate-200" />
          <Skeleton className="h-5 w-20 bg-slate-100" />
        </div>
        <Skeleton className="h-5 w-full bg-slate-200" />
        <Skeleton className="h-5 w-4/5 bg-slate-200" />
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit">
        <Skeleton className="h-4 w-36 bg-slate-200" />
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 15 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  </div>
);
