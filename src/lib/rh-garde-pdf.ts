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
      "JOUR",
      "8H/16H",
      ...assignedNames(date, "8H/16H", gardes, names),
    ].join("\n") : ""),
    week.map((date) => date ? [
      "NUIT",
      "16H/8H",
      ...assignedNames(date, "16H/8H", gardes, names),
    ].join("\n") : ""),
  ]);
}

function drawHospitalHeader(doc: jsPDF, monthName: string) {
  const center = 105;
  doc.setTextColor(25, 25, 25);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("RÉPUBLIQUE DU SÉNÉGAL", center, 9, { align: "center" });
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.text("Un Peuple - Un But - Une Foi", center, 13.5, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("Ministère de la Santé et de l'Hygiène Publique", center, 18, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.text("HOPITAL REGIONAL EL HADJI AMADOU SAKHIR NIEBE DE TAMBACOUNDA", center, 22.5, { align: "center" });
  doc.setFontSize(9);
  doc.text("SERVICE DE CHIRURGIE PÉDIATRIQUE", center, 28, { align: "center" });
  doc.setLineWidth(0.25);
  doc.line(72, 31.5, 138, 31.5);
  doc.setFontSize(11.5);
  doc.text(`CALENDRIER DE GARDE DES INFIRMIERS ${monthName}`, center, 38, { align: "center" });
  doc.setLineWidth(0.2);
  doc.line(7, 42, 203, 42);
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
    startY: 46,
    head: [GARDE_WEEKDAYS],
    body: buildGardePdfBody(days, gardes, names, specialDays),
    theme: "grid",
    margin: { top: 46, right: 7, bottom: 20, left: 7 },
    tableWidth: 196,
    styles: {
      font: "helvetica",
      fontSize: 6.2,
      textColor: [25, 25, 25],
      lineColor: [45, 45, 45],
      lineWidth: 0.15,
      cellPadding: 1.1,
      valign: "top",
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [235, 235, 235],
      textColor: [20, 20, 20],
      fontSize: 7.2,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
      minCellHeight: 7,
    },
    columnStyles: Object.fromEntries(GARDE_WEEKDAYS.map((_, index) => [index, { cellWidth: 28 }])),
    didParseCell: (data) => {
      if (data.section === "body" && data.row.index % 2 === 1) {
        data.cell.styles.fillColor = [250, 250, 250];
      }
    },
    didDrawPage: () => drawHospitalHeader(doc, monthName),
  });

  let signatureY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 255) + 11;
  if (signatureY > 280) {
    doc.addPage();
    drawHospitalHeader(doc, monthName);
    signatureY = 54;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.text("LE SURVEILLANT DE SERVICE", 35, signatureY, { align: "center" });
  doc.text("LE CHEF DE SERVICE", 105, signatureY, { align: "center" });
  doc.text("LE CSSI", 175, signatureY, { align: "center" });
  doc.save(`calendrier-garde-${monthKey}.pdf`);
}
