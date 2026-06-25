import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

function fmt(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("fr-FR"); } catch { return d; }
}
function fmtDT(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleString("fr-FR"); } catch { return d; }
}
function calcAge(dn?: string | null) {
  if (!dn) return "—";
  const d = new Date(dn); const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  if (a < 2) {
    const mois = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    return `${mois} mois`;
  }
  return `${a} ans`;
}

const STATUT: Record<string, string> = {
  nouvelle: "Nouvelle", rdv_non_fixe: "RDV non fixé", rdv_fixe: "RDV fixé",
  exams_attente: "Examens en attente", exams_disponibles: "Examens disponibles",
  vpa_en_cours: "VPA en cours", validee: "VPA validée", non_validee: "VPA non validée",
  reportee: "VPA reportée", annulee: "Annulée",
};

export function generateVpaSummaryPdf(vpa: Any, patient: Any, items: Any[]): jsPDF {
  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();

  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text("RÉSUMÉ — VISITE PRÉ-ANESTHÉSIQUE (VPA)", W / 2, 24, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 28, W - 14, 28);

  // Patient
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  const nom = patient ? `${patient.prenom} ${patient.nom}` : "—";
  autoTable(doc, {
    startY: 32,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 1 },
    body: [
      ["Patient :", nom, "N° dossier :", patient?.numero_dossier ?? "—"],
      ["Âge :", calcAge(patient?.date_naissance), "Sexe :", patient?.sexe ?? "—"],
      ["Poids (kg) :", String(vpa.poids ?? vpa.poids_demande ?? patient?.poids ?? "—"), "Statut :", STATUT[vpa.statut] ?? vpa.statut],
    ],
  });

  // Demande
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Y1 = (doc as any).lastAutoTable.finalY + 4;
  doc.setFont("helvetica", "bold"); doc.text("Demande du chirurgien", 14, Y1);
  autoTable(doc, {
    startY: Y1 + 2,
    theme: "grid",
    styles: { fontSize: 9 },
    body: [
      ["Diagnostic", vpa.diagnostic ?? "—"],
      ["Intervention prévue", vpa.intervention_prevue ?? "—"],
      ["Niveau d'urgence", vpa.niveau_urgence ?? "—"],
      ["Date de la demande", fmt(vpa.created_at)],
      ["Date souhaitée", fmt(vpa.date_intervention_souhaitee)],
      ["Observations chirurgien", vpa.observations_chirurgien ?? "—"],
    ],
  });

  // RDV
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Y2 = (doc as any).lastAutoTable.finalY + 4;
  doc.setFont("helvetica", "bold"); doc.text("Rendez-vous", 14, Y2);
  autoTable(doc, {
    startY: Y2 + 2,
    theme: "grid",
    styles: { fontSize: 9 },
    body: [
      ["Date RDV", `${fmt(vpa.rdv_date)} ${vpa.rdv_heure ? String(vpa.rdv_heure).slice(0, 5) : ""}`],
      ["Lieu", vpa.rdv_lieu ?? "—"],
      ["Médecin anesthésiste-réanimateur", vpa.anesthesiste_nom ?? "—"],
      ["Statut RDV", vpa.rdv_statut ?? "—"],
      ["Consignes", vpa.rdv_consignes ?? "—"],
    ],
  });

  // Examens
  if (items && items.length) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Y3 = (doc as any).lastAutoTable.finalY + 4;
    doc.setFont("helvetica", "bold"); doc.text("Examens complémentaires", 14, Y3);
    autoTable(doc, {
      startY: Y3 + 2,
      head: [["Examen", "Demandé", "Dispo.", "Date", "Observation"]],
      body: items.map((it) => [
        it.libelle,
        it.demande ? "Oui" : "Non",
        it.resultat_disponible ? "Oui" : "Non",
        fmt(it.date_realisation),
        it.observation ?? "",
      ]),
      styles: { fontSize: 8 },
    });
  }

  // Réalisation
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Y4 = (doc as any).lastAutoTable.finalY + 4;
  doc.setFont("helvetica", "bold"); doc.text("Réalisation de la VPA", 14, Y4);
  autoTable(doc, {
    startY: Y4 + 2,
    theme: "grid",
    styles: { fontSize: 9 },
    body: [
      ["Date réalisation", fmt(vpa.date_realisation_vpa)],
      ["ASA", vpa.asa ?? "—"],
      ["Risque anesthésique", vpa.risque_anesthesique ?? "—"],
      ["Mallampati", vpa.mallampati ? String(vpa.mallampati) : "—"],
      ["Intubation difficile", vpa.intubation_difficile == null ? "—" : vpa.intubation_difficile ? "Oui" : "Non"],
      ["Type anesthésie", Array.isArray(vpa.type_anesthesie) ? vpa.type_anesthesie.join(", ") : "—"],
      ["Allergies", vpa.allergies ?? "—"],
      ["Antécédents médicaux", vpa.atcd_medicaux ?? "—"],
      ["Antécédents chirurgicaux", vpa.atcd_chirurgicaux ?? "—"],
      ["Antécédents anesthésiques", vpa.atcd_anesthesiques ?? "—"],
      ["Observations cliniques", vpa.observations_cliniques ?? "—"],
    ],
  });

  // Décision
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Y5 = (doc as any).lastAutoTable.finalY + 4;
  doc.setFont("helvetica", "bold"); doc.text("Décision", 14, Y5);
  autoTable(doc, {
    startY: Y5 + 2,
    theme: "grid",
    styles: { fontSize: 9 },
    body: [
      ["Décision", vpa.decision ?? "—"],
      ["Motif (catégorie)", vpa.motif_categorie ?? "—"],
      ["Motif détaillé", vpa.motif ?? "—"],
      ["Nouvelle date proposée", fmt(vpa.nouvelle_date_proposee)],
      ["Recommandations", vpa.recommandations ?? "—"],
      ["Consultée par chirurgien le", fmtDT(vpa.consulte_par_chirurgien_le)],
    ],
  });

  return doc;
}
