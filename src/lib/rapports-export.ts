import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export type Cell = string | number;

/** Un groupe de pathologies : libellé + lignes détail (1re colonne = affection). */
export type RapportSection = {
  nom: string;
  lignes: Cell[][];
};

export type RapportExport = {
  /** Nom de fichier sans extension */
  fichier: string;
  /** Titre affiché dans le PDF / la feuille Excel */
  titre: string;
  /** Sous-titre (période, filtres) */
  sousTitre?: string;
  header: Cell[];
  /** Corps « à plat » (rétro-compatibilité) — ignoré si `sections` est fourni */
  body: Cell[][];
  /** Structure groupe → affections, avec sous-totaux automatiques */
  sections?: RapportSection[];
  /** Ligne de total général mise en évidence */
  total?: Cell[];
  /** Lignes complémentaires (indicateurs) : [libellé, valeur] */
  indicateurs?: Cell[][];
};

function horodatage() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

const num = (v: Cell | undefined) => (typeof v === "number" ? v : Number(v) || 0);

function sousTotal(nom: string, lignes: Cell[][], nbCols: number): Cell[] {
  const row: Cell[] = [`TOTAL ${nom}`];
  for (let c = 1; c < nbCols; c++) row.push(lignes.reduce((s, l) => s + num(l[c]), 0));
  return row;
}

/** Corps mis en forme « modèle validé » : groupe, détails, sous-total. */
export function corpsAvecSousTotaux(r: RapportExport): Cell[][] {
  if (!r.sections?.length) return r.body;
  const out: Cell[][] = [];
  for (const s of r.sections) {
    out.push([`▸ ${s.nom}`]);
    for (const l of s.lignes) out.push([`    ${l[0]}`, ...l.slice(1)]);
    out.push(sousTotal(s.nom, s.lignes, r.header.length));
  }
  return out;
}

function toMatrix(r: RapportExport): Cell[][] {
  const rows: Cell[][] = [r.header, ...corpsAvecSousTotaux(r)];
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

/**
 * Export Excel reprenant la mise en forme du modèle validé :
 * titre, période, en-tête gris encadré, lignes de groupe centrées,
 * sous-totaux en rouge calculés par formule SUM, total général en gras.
 */
export async function exportRapportXlsx(r: RapportExport) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Rapport");
  const nbCols = r.header.length;

  const colLetter = (i: number) => {
    let n = i + 1, s = "";
    while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - m) / 26); }
    return s;
  };
  const border = { top: { style: "thin" as const }, left: { style: "thin" as const }, bottom: { style: "thin" as const }, right: { style: "thin" as const } };
  const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });

  ws.addRow([r.titre]).getCell(1).font = { size: 20, bold: true };
  if (r.sousTitre) ws.addRow([r.sousTitre]).getCell(1).font = { size: 12, italic: true };
  ws.addRow([]);

  const headerRow = ws.addRow(r.header.map((c) => String(c)));
  headerRow.eachCell((c) => {
    c.font = { bold: true, size: 12 };
    c.fill = fill("FFE7EDF7");
    c.border = border;
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });

  const styleData = (row: import("exceljs").Row) => {
    row.eachCell({ includeEmpty: true }, (c, i) => {
      c.border = border;
      if (i > 1) c.alignment = { horizontal: "center" };
    });
  };

  const sections = r.sections?.length
    ? r.sections
    : [{ nom: "", lignes: r.body }];

  for (const s of sections) {
    if (s.nom) {
      const gr = ws.addRow([`▸ ${s.nom}`]);
      gr.getCell(1).font = { size: 14, bold: true, color: { argb: "FF1D4ED8" } };
      gr.getCell(1).alignment = { horizontal: "left" };
      for (let i = 1; i <= nbCols; i++) {
        gr.getCell(i).fill = fill("FFDDE8FA");
        gr.getCell(i).border = border;
      }
    }
    const first = ws.rowCount + 1;
    for (const l of s.lignes) styleData(ws.addRow([String(l[0] ?? ""), ...l.slice(1).map((c) => num(c))]));
    const last = ws.rowCount;
    if (s.nom) {
      const values: Cell[] = [`TOTAL ${s.nom}`];
      for (let c = 1; c < nbCols; c++) {
        const L = colLetter(c);
        values.push(s.lignes.length ? ({ formula: `SUM(${L}${first}:${L}${last})` } as unknown as Cell) : 0);
      }
      const st = ws.addRow(values);
      st.eachCell({ includeEmpty: true }, (c, i) => {
        c.font = { bold: true, color: { argb: "FFFF0000" } };
        c.fill = fill("FFF3F6FB");
        c.border = border;
        if (i > 1) c.alignment = { horizontal: "center" };
      });
    }
  }

  if (r.total) {
    const tr = ws.addRow([String(r.total[0] ?? "TOTAL"), ...r.total.slice(1).map((c) => num(c))]);
    tr.eachCell({ includeEmpty: true }, (c, i) => {
      c.font = { bold: true, size: 12 };
      c.fill = fill("FFBFD5F5");
      c.border = border;
      if (i > 1) c.alignment = { horizontal: "center" };
    });
  }

  if (r.indicateurs?.length) {
    ws.addRow([]);
    const t = ws.addRow(["Indicateur", "Valeur"]);
    t.eachCell((c) => { c.font = { bold: true }; c.fill = fill("FFE7EDF7"); c.border = border; });
    for (const row of r.indicateurs) {
      const ir = ws.addRow(row.map((c) => c));
      ir.eachCell((c) => (c.border = border));
    }
  }

  ws.getColumn(1).width = 42.4;
  for (let i = 2; i <= nbCols; i++) ws.getColumn(i).width = 7.75;
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: r.sousTitre ? 4 : 3 }];

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${r.fichier}_${horodatage()}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRapportPdf(r: RapportExport) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text(r.titre, 14, 14);
  doc.setFontSize(9);
  if (r.sousTitre) doc.text(r.sousTitre, 14, 20);
  doc.text(`Généré le ${new Date().toLocaleString("fr-FR")}`, 14, r.sousTitre ? 25 : 20);

  const body = corpsAvecSousTotaux(r).map((row) => row.map((c) => String(c ?? "")));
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
        data.cell.styles.fillColor = [221, 232, 250];
      } else if (first.startsWith("TOTAL ")) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = [200, 0, 0];
        data.cell.styles.fillColor = [243, 246, 251];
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
