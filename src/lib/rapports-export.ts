import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export type Cell = string | number;

export type RapportExport = {
  /** Nom de fichier sans extension */
  fichier: string;
  /** Titre affiché dans le PDF / la feuille Excel */
  titre: string;
  /** Sous-titre (période, filtres) */
  sousTitre?: string;
  header: Cell[];
  body: Cell[][];
  /** Ligne de total mise en évidence */
  total?: Cell[];
  /** Lignes complémentaires (indicateurs) : [libellé, valeur] */
  indicateurs?: Cell[][];
};

function horodatage() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

function toMatrix(r: RapportExport): Cell[][] {
  const rows: Cell[][] = [r.header, ...r.body];
  if (r.total) rows.push(r.total);
  if (r.indicateurs?.length) {
    rows.push([]);
    rows.push(...r.indicateurs);
  }
  return rows;
}

export function exportRapportCsv(r: RapportExport) {
  const rows = toMatrix(r);
  const csv = rows
    .map((row) =>
      row
        .map((c) => {
          const s = String(c ?? "");
          return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(";"),
    )
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${r.fichier}_${horodatage()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRapportXlsx(r: RapportExport) {
  const entete: Cell[][] = [[r.titre]];
  if (r.sousTitre) entete.push([r.sousTitre]);
  entete.push([]);
  const data = [...entete, ...toMatrix(r)];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = r.header.map((_, i) => ({
    wch: Math.min(40, Math.max(10, ...data.map((row) => String(row[i] ?? "").length))),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Rapport");
  XLSX.writeFile(wb, `${r.fichier}_${horodatage()}.xlsx`);
}

export function exportRapportPdf(r: RapportExport) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text(r.titre, 14, 14);
  doc.setFontSize(9);
  if (r.sousTitre) doc.text(r.sousTitre, 14, 20);
  doc.text(`Généré le ${new Date().toLocaleString("fr-FR")}`, 14, r.sousTitre ? 25 : 20);

  const body = r.body.map((row) => row.map((c) => String(c ?? "")));
  if (r.total) body.push(r.total.map((c) => String(c ?? "")));
  const lastIndex = body.length - 1;

  autoTable(doc, {
    head: [r.header.map((c) => String(c ?? ""))],
    body,
    startY: r.sousTitre ? 30 : 25,
    styles: { fontSize: 6.5, cellPadding: 1 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    alternateRowStyles: { fillColor: [239, 246, 255] },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      const raw = data.row.raw as unknown as string[] | undefined;
      const first = String(raw?.[0] ?? "");
      if (r.total && data.row.index === lastIndex) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = [219, 234, 254];
      } else if (first.startsWith("▸")) {
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  if (r.indicateurs?.length) {
    // @ts-expect-error lastAutoTable est injecté par jspdf-autotable
    const y = (doc.lastAutoTable?.finalY ?? 40) + 8;
    autoTable(doc, {
      head: [["Indicateur", "Valeur"]],
      body: r.indicateurs.map((row) => row.map((c) => String(c ?? ""))),
      startY: y,
      styles: { fontSize: 8, cellPadding: 1.5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      tableWidth: 90,
    });
  }

  doc.save(`${r.fichier}_${horodatage()}.pdf`);
}
