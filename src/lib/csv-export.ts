// Petit utilitaire pour exporter une liste d'objets en CSV téléchargeable.

export type CsvColumn<T> = {
  header: string;
  value: (row: T) => string | number | null | undefined;
};

function escapeCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",;\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadCsv<T>(filename: string, rows: T[], columns: CsvColumn<T>[]) {
  const sep = ";"; // séparateur compatible Excel FR
  const header = columns.map((c) => escapeCell(c.header)).join(sep);
  const body = rows.map((r) => columns.map((c) => escapeCell(c.value(r))).join(sep)).join("\n");
  const csv = "\uFEFF" + header + "\n" + body; // BOM pour accents Excel
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  a.href = url;
  a.download = `${filename}_${ts}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
