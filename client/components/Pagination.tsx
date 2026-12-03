"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

interface Props {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  label?: string;
}

// 1 … 4 5 [6] 7 8 … 56 — the current page, two either side, and the ends.
const pageList = (page: number, pages: number): (number | "gap")[] => {
  const shown = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter((p) => p >= 1 && p <= pages));
  const sorted = [...shown].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
};

const btn = "grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-40";
const idle = "border-[#e1e3e8] bg-white text-[#555b68] hover:border-[#f15a24]/50 hover:text-[#dc4e1b]";

// Shared table footer: where you are in the list and a way to every page.
export default function Pagination({ page, pages, total, pageSize, onChange, label = "records" }: Props) {
  if (!total) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const go = (p: number) => {
    if (p < 1 || p > pages || p === page) return;
    onChange(p);
    // The dashboard scrolls its content area, not the window.
    document.querySelector(".dashboard-content")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 border-t border-[#eef0f3] bg-[#fbfbfc] px-4 py-3 sm:flex-row">
      <p className="text-xs text-[#747987]">
        Showing <span className="font-bold text-[#262a34]">{from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")}</span> of{" "}
        <span className="font-bold text-[#262a34]">{total.toLocaleString("en-IN")}</span> {label}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => go(1)} disabled={page === 1} aria-label="First page" className={`${btn} ${idle} hidden sm:grid`}><ChevronsLeft size={15} /></button>
          <button type="button" onClick={() => go(page - 1)} disabled={page === 1} aria-label="Previous page" className={`${btn} ${idle}`}><ChevronLeft size={15} /></button>
          <span className="px-2 text-xs font-semibold text-[#555b68] sm:hidden">Page {page} of {pages}</span>
          <div className="hidden items-center gap-1 sm:flex">
            {pageList(page, pages).map((p, i) => p === "gap"
              ? <span key={`gap-${i}`} className="px-1 text-sm text-[#9096a2]">…</span>
              : (
                <button key={p} type="button" onClick={() => go(p)} aria-label={`Page ${p}`} aria-current={p === page ? "page" : undefined}
                  className={`${btn} ${p === page ? "border-[#f15a24] bg-[#f15a24] text-white" : idle}`}>
                  {p}
                </button>
              ))}
          </div>
          <button type="button" onClick={() => go(page + 1)} disabled={page === pages} aria-label="Next page" className={`${btn} ${idle}`}><ChevronRight size={15} /></button>
          <button type="button" onClick={() => go(pages)} disabled={page === pages} aria-label="Last page" className={`${btn} ${idle} hidden sm:grid`}><ChevronsRight size={15} /></button>
        </div>
      )}
    </nav>
  );
}
