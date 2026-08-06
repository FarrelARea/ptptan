"use client";

import { Download } from "lucide-react";

export type CsvColumn = { key: string; header: string };
export type CsvRow = Record<string, string | number | boolean | null | undefined>;

export function CsvButton({
  filename,
  columns,
  rows,
  label = "Export CSV",
  className = "",
}: {
  filename: string;
  columns: CsvColumn[];
  rows: CsvRow[];
  label?: string;
  className?: string;
}) {
  const handleClick = () => {
    const esc = (v: string | number | boolean | null | undefined) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      columns.map((c) => c.header).join(","),
      ...rows.map((r) => columns.map((c) => esc(r[c.key])).join(",")),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={rows.length === 0}
      className={`inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:border-accent/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      <Download className="h-4 w-4" />
      {label}
    </button>
  );
}
