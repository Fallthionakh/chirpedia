import type { jsPDF } from "jspdf";

export type GardePdfRow = {
  agent_id: string;
  date_garde: string;
  creneau: string;
  statut: string;
  motif?: string | null;
};

export type JourSpecialPdf = {
  date_jour: string;
  type: string;
  libelle: string;
};

export const GARDE_WEEKDAYS = ["LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"];

const INK: [number, number, number] = [28, 48, 56];
const TEAL: [number, number, number] = [25, 111, 116];
const NAVY: [number, number, number] = [25, 65, 78];
const GRID: [number, number, number] = [197, 211, 216];
const NIGHT: [number, number, number] = [239, 246, 248];
const WEEKEND: [number, number, number] = [248, 250, 251];
const WEEKEND_NIGHT: [number, number, number] = [233, 242, 245];

/** Groupes du lundi au dimanche ; les cases hors du mois restent vides. */
export function buildCalendarWeeks(days: string[]): (string | null)[][] {
  if (!days.length) return [];
  const firstDay = new Date(`${days[0]}T00:00:00Z`).getUTCDay();
  const mondayOffset = (firstDay + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: mondayOffset }, () => null),
    ...days,
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
}

function assignedNames(date: string, creneau: string, gardes: GardePdfRow[], names: Record<string, string>): string[] {
  return gardes
    .filter((garde) => garde.date_garde === date && garde.creneau === creneau)
    .map((garde) => {
      const label = names[garde.agent_id] ?? "Agent supprimé";
      return garde.statut === "absent" ? `${label} (ABSENT)` : label;
    });
}

function specialLabels(date: string, specialDays: JourSpecialPdf[]): string[] {
  return specialDays
    .filter((jour) => jour.date_jour === date)
    .map((jour) => `${jour.type === "ferie" ? "Férié" : "Grève"}${jour.libelle ? ` : ${jour.libelle}` : ""}`);
}

/** Deux lignes par semaine : jour puis nuit, comme le calendrier papier du service. */
export function buildGardePdfBody(
  days: string[],
  gardes: GardePdfRow[],
  names: Record<string, string>,
  specialDays: JourSpecialPdf[] = [],
): string[][] {
  return buildCalendarWeeks(days).flatMap((week) => [
    week.map((date) => date ? [
      String(Number(date.slice(8, 10))),
      ...specialLabels(date, specialDays),
      "JOUR · 8H/16H",
      ...assignedNames(date, "8H/16H", gardes, names),
    ].join("\n") : ""),
    week.map((date) => date ? [
      "NUIT · 16H/8H",
      ...assignedNames(date, "16H/8H", gardes, names),
    ].join("\n") : ""),
  ]);
}

function drawHospitalHeader(doc: jsPDF, monthName: string) {
  const center = 105;
  doc.setFillColor(...TEAL);
  doc.roundedRect(7, 6, 196, 1.4, 0.7, 0.7, "F");

  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("RÉPUBLIQUE DU SÉNÉGAL", center, 11, { align: "center" });
  doc.setFont("helvetica", "italic");
  doc.setFontSize(6.8);
  doc.setTextColor(...TEAL);
  doc.text("Un Peuple · Un But · Une Foi", center, 15, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...INK);
  doc.text("Ministère de la Santé et de l'Hygiène Publique", center, 19, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.text("HÔPITAL RÉGIONAL EL HADJI AMADOU SAKHIR NIEBE DE TAMBACOUNDA", center, 23, { align: "center" });
  doc.setFontSize(8.2);
  doc.setTextColor(...TEAL);
  doc.text("SERVICE DE CHIRURGIE PÉDIATRIQUE", center, 27.5, { align: "center" });

  doc.setDrawColor(...GRID);
  doc.setLineWidth(0.2);
  doc.line(7, 30.5, 203, 30.5);
  doc.setTextColor(...NAVY);
  doc.setFontSize(11);
  doc.text("CALENDRIER DE GARDE DES INFIRMIERS", center, 36, { align: "center" });

  const monthWidth = Math.min(76, Math.max(42, doc.getTextWidth(monthName) + 12));
  doc.setFillColor(231, 243, 244);
  doc.roundedRect(center - monthWidth / 2, 39, monthWidth, 6.5, 3.25, 3.25, "F");
  doc.setFontSize(7.5);
  doc.setTextColor(...TEAL);
  doc.text(monthName, center, 43.4, { align: "center" });
}

function drawFooter(doc: jsPDF, page: number, pageCount: number) {
  doc.setDrawColor(...GRID);
  doc.setLineWidth(0.15);
  doc.line(7, 288.5, 203, 288.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.2);
  doc.setTextColor(92, 110, 117);
  doc.text("CHIRPEDIA · Nuit : de 16 h à 8 h le lendemain", 7, 293);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...NAVY);
  doc.text(`PAGE ${page} / ${pageCount}`, 203, 293, { align: "right" });
}

export async function downloadGardeCalendarPdf({
  monthName,
  monthKey,
  days,
  gardes,
  names,
  specialDays,
}: {
  monthName: string;
  monthKey: string;
  days: string[];
  gardes: GardePdfRow[];
  names: Record<string, string>;
  specialDays: JourSpecialPdf[];
}) {
  const { jsPDF: JsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setProperties({
    title: `Calendrier de garde des infirmiers ${monthName}`,
    subject: "Service de chirurgie pédiatrique",
    creator: "CHIRPEDIA",
  });

  autoTable(doc, {
    startY: 49,
    head: [GARDE_WEEKDAYS],
    body: buildGardePdfBody(days, gardes, names, specialDays),
    theme: "grid",
    margin: { top: 49, right: 7, bottom: 22, left: 7 },
    tableWidth: 196,
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 6.4,
      textColor: INK,
      lineColor: GRID,
      lineWidth: 0.12,
      cellPadding: 1.25,
      valign: "top",
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontSize: 7.2,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
      minCellHeight: 7.5,
      cellPadding: 1,
    },
    columnStyles: Object.fromEntries(GARDE_WEEKDAYS.map((_, index) => [index, { cellWidth: 28 }])),
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index >= 5) {
        data.cell.styles.fillColor = [32, 79, 91];
      }
      if (data.section !== "body") return;
      const isNight = data.row.index % 2 === 1;
      const isWeekend = data.column.index >= 5;
      data.cell.styles.fillColor = isNight
        ? (isWeekend ? WEEKEND_NIGHT : NIGHT)
        : (isWeekend ? WEEKEND : [255, 255, 255]);
    },
    didDrawPage: () => drawHospitalHeader(doc, monthName),
  });

  let signatureY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 255) + 12;
  if (signatureY > 270) {
    doc.addPage();
    drawHospitalHeader(doc, monthName);
    signatureY = 58;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...NAVY);
  const signatures = [
    { label: "LE SURVEILLANT DE SERVICE", center: 42 },
    { label: "LE CHEF DE SERVICE", center: 105 },
    { label: "LE CSSI", center: 168 },
  ];
  for (const signature of signatures) {
    doc.text(signature.label, signature.center, signatureY, { align: "center" });
    doc.setDrawColor(...GRID);
    doc.setLineWidth(0.2);
    doc.line(signature.center - 23, signatureY + 13, signature.center + 23, signatureY + 13);
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    drawFooter(doc, page, pageCount);
  }
  doc.save(`calendrier-garde-${monthKey}.pdf`);
}
