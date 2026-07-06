import jsPDF from "jspdf";
import { formatDate } from "@/lib/medical";

export type RdvTicket = {
  id: string;
  date_rdv: string;
  heure_rdv: string | null;
  motif: string | null;
  type: string;
  patient: { prenom: string; nom: string; numero_dossier: string } | null;
};

const CLINIQUE = "CHIRPED — Service de chirurgie pédiatrique";

/** Dessine un ticket 60×50 mm à la position (x, y) sur un doc jsPDF déjà créé. */
function drawTicket(doc: jsPDF, r: RdvTicket, x: number, y: number, w = 60, h = 50) {
  // cadre pointillé pour aider à découper
  doc.setDrawColor(180);
  doc.setLineDashPattern([1, 1], 0);
  doc.rect(x, y, w, h);
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(0);

  const pad = 3;
  let cy = y + pad + 3;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(CLINIQUE, x + pad, cy);
  cy += 3.5;

  doc.setDrawColor(30, 64, 175);
  doc.line(x + pad, cy, x + w - pad, cy);
  doc.setDrawColor(0);
  cy += 3;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const nom = r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—";
  doc.text(doc.splitTextToSize(nom, w - 2 * pad), x + pad, cy);
  cy += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  if (r.patient) {
    doc.text(`N° ${r.patient.numero_dossier}`, x + pad, cy);
    cy += 3.5;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  const dateStr = `${formatDate(r.date_rdv)}${r.heure_rdv ? "  " + r.heure_rdv.slice(0, 5) : ""}`;
  doc.text(dateStr, x + pad, cy + 1);
  cy += 5.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Type : ${r.type}`, x + pad, cy);
  cy += 3.5;

  if (r.motif) {
    const motif = doc.splitTextToSize(`Motif : ${r.motif}`, w - 2 * pad);
    doc.text(motif, x + pad, cy);
  }

  doc.setFontSize(6);
  doc.setTextColor(120);
  doc.text("Merci de vous présenter 15 min avant.", x + pad, y + h - pad);
  doc.setTextColor(0);
}

/** PDF ticket unique 60×50 mm. */
export function genererTicketRdv(r: RdvTicket): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: [60, 50], orientation: "landscape" });
  drawTicket(doc, r, 0, 0, 60, 50);
  return doc;
}

export function telechargerTicketRdv(r: RdvTicket) {
  const doc = genererTicketRdv(r);
  const nom = r.patient ? `${r.patient.prenom}_${r.patient.nom}` : "rdv";
  doc.save(`ticket_${nom}_${r.date_rdv}.pdf`);
}

export function imprimerTicketRdv(r: RdvTicket) {
  const doc = genererTicketRdv(r);
  const url = doc.output("bloburl");
  const w = window.open(url as unknown as string, "_blank");
  if (w) w.addEventListener("load", () => w.print());
}

/** PDF planche A4 de tickets 60×50 mm, 3 colonnes × 5 lignes (marges pour découpe). */
export function genererPlancheTickets(rdvs: RdvTicket[]): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = 210;
  const pageH = 297;
  const tw = 60;
  const th = 50;
  const cols = 3;
  const rows = 5;
  const totalW = cols * tw;
  const totalH = rows * th;
  const ox = (pageW - totalW) / 2;
  const oy = (pageH - totalH) / 2;

  rdvs.forEach((r, i) => {
    const perPage = cols * rows;
    if (i > 0 && i % perPage === 0) doc.addPage();
    const idx = i % perPage;
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    drawTicket(doc, r, ox + col * tw, oy + row * th, tw, th);
  });
  return doc;
}

export function telechargerPlancheTickets(rdvs: RdvTicket[], suffix = "") {
  const doc = genererPlancheTickets(rdvs);
  doc.save(`planche_rdv${suffix ? "_" + suffix : ""}.pdf`);
}

export function imprimerPlancheTickets(rdvs: RdvTicket[]) {
  const doc = genererPlancheTickets(rdvs);
  const url = doc.output("bloburl");
  const w = window.open(url as unknown as string, "_blank");
  if (w) w.addEventListener("load", () => w.print());
}
