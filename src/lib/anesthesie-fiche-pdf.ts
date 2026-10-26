import jsPDF from "jspdf";
import { NFS_FIELDS, parseNfs, nfsUnit, nfsAuto, nfsHighlighted } from "@/lib/nfs";
import autoTable from "jspdf-autotable";
import { LAB_FIELDS } from "@/lib/medical";
import { loadLabReferences, interpretLab, ageJours, type LabReference } from "@/lib/lab-references";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type CellFlag = null | "bas" | "haut" | "critique";

function fmt(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("fr-FR"); } catch { return d; }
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
const v = (x: unknown) => (x === null || x === undefined || x === "" ? "—" : String(x));
const yn = (x: unknown) => (x === true ? "Oui" : x === false ? "Non" : "—");

export async function generateFicheAnesthesiePdf(vpa: Any, patient: Any): Promise<jsPDF> {
  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();

  // En-tête
  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text("FICHE D'ANESTHÉSIE", W / 2, 22, { align: "center" });
  doc.setFontSize(9); doc.setFont("helvetica", "normal");
  const num = vpa.numero_vpa ? `N° ${vpa.numero_vpa}` : "N° —";
  const numLibre = vpa.numero_vpa_libre ? `  ·  Réf. ${vpa.numero_vpa_libre}` : "";
  doc.text(`${num}${numLibre}   ·   Date : ${fmt(vpa.date_fiche || vpa.date_realisation_vpa)}`, W / 2, 28, { align: "center" });

  // Identité
  autoTable(doc, {
    startY: 34,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [["Identité du patient", "", "", ""]],
    body: [
      ["N° dossier", v(patient?.numero_dossier), "Sexe", v(patient?.sexe)],
      ["Nom & prénom", `${v(patient?.prenom)} ${v(patient?.nom)}`, "Âge", calcAge(patient?.date_naissance)],
      ["Profession", v(vpa.profession), "Service", v(vpa.service)],
      ["Date d'entrée", vpa.date_entree_hospitalisation ? fmt(vpa.date_entree_hospitalisation) : "—", "Urgence", yn(vpa.urgence)],
      ["Diagnostic", v(vpa.diagnostic), "Diagnostic d'intervention", v(vpa.diagnostic_intervention || vpa.intervention_prevue)],
      ["Médecin anesthésiste", v(vpa.anesthesiste_nom), "", ""],
    ],
  });

  // Antécédents
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const y1 = (doc as any).lastAutoTable.finalY + 4;
  autoTable(doc, {
    startY: y1,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [["Antécédents", ""]],
    body: [
      ["Médicaux", v(vpa.atcd_medicaux)],
      ["Chirurgicaux", v(vpa.atcd_chirurgicaux)],
      ["Anesthésiques", v(vpa.atcd_anesthesiques)],
      ["Transfusion", v(vpa.atcd_transfusion)],
      ["Grossesse", v(vpa.atcd_grossesse)],
      ["Diabète", yn(vpa.diabete)],
      ["Asthme", yn(vpa.asthme)],
      ["Allergie", `${yn(vpa.allergies ? true : false)}${vpa.allergies_precision ? " — " + vpa.allergies_precision : (vpa.allergies ? " — " + vpa.allergies : "")}`],
      ["Phlébite", v(vpa.atcd_phlebite)],
      ["Affection rénale", v(vpa.atcd_affection_renale)],
      ["Chimiothérapie", v(vpa.atcd_chimiotherapie)],
      ["Autre", v(vpa.atcd_autres)],
      ["Traitement en cours", v(vpa.traitements_en_cours)],
    ],
  });

  // Examen clinique
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const y2 = (doc as any).lastAutoTable.finalY + 4;
  const tags = Array.isArray(vpa.etat_general_tags) && vpa.etat_general_tags.length > 0 ? vpa.etat_general_tags.join(", ") : v(vpa.etat_general);
  autoTable(doc, {
    startY: y2,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [["Examen clinique", "", "", ""]],
    body: [
      ["Poids (kg)", v(vpa.poids), "Taille (cm)", v(vpa.taille)],
      ["Température (°C)", v(vpa.temperature), "ASA", v(vpa.asa)],
      ["État général", tags, "Groupe sanguin", v(vpa.groupe_sanguin)],
      ["Muqueuses", v(vpa.muqueuses), "Pouls", v(vpa.pouls)],
      ["TA systolique", v(vpa.ta_systolique), "TA diastolique", v(vpa.ta_diastolique)],
      ["Appareil respiratoire", v(vpa.appareil_respiratoire), "Appareil circulatoire", v(vpa.appareil_circulatoire)],
      ["Veines", v(vpa.veines), "Appareil digestif", v(vpa.appareil_digestif)],
      ["Bouche", v(vpa.bouche), "Mallampati", v(vpa.mallampati)],
      ["Appareil urinaire", v(vpa.appareil_urinaire), "Dents", v(vpa.dents)],
      ["Prothèse", v(vpa.prothese), "Endocrines", v(vpa.endocrines)],
      ["Colonne vertébrale", v(vpa.colonne_vertebrale), "Système nerveux", v(vpa.systeme_nerveux)],
      ["Psychisme", v(vpa.psychisme), "", ""],
    ],
  });

  // Biologie / imagerie (2 colonnes de paires) — valeurs hors normes surlignées
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const y3 = (doc as any).lastAutoTable.finalY + 4;
  let refs: LabReference[] = [];
  try { refs = await loadLabReferences(); } catch { refs = []; }
  const ctx = { sexe: patient?.sexe as string | null | undefined, ageJours: ageJours(patient?.date_naissance, patient?.tranche_age) };
  const unites: Record<string, string> = (vpa.lab_unites && typeof vpa.lab_unites === "object") ? vpa.lab_unites : {};
  const interpFlag = (examen: string, val: unknown, unite?: string | null): CellFlag => {
    if (val == null || String(val).trim() === "") return null;
    const it = interpretLab(refs, examen, String(val), { ...ctx, unite: unite || null });
    if (!it) return null;
    return it.level === "bas" || it.level === "haut" || it.level === "critique" ? it.level : null;
  };
  const suffix = (f: CellFlag) => (f === "bas" ? " (Bas)" : f === "haut" ? " (Élevé)" : f === "critique" ? " (CRITIQUE)" : "");
  const rows: Array<[string, string, string, string]> = [];
  const rowFlags: Array<[CellFlag, CellFlag]> = [];
  for (let i = 0; i < LAB_FIELDS.length; i += 2) {
    const a = LAB_FIELDS[i];
    const b = LAB_FIELDS[i + 1];
    const fa = interpFlag(a.label, vpa[a.key], unites[a.key]);
    const fb = b ? interpFlag(b.label, vpa[b.key], unites[b.key]) : null;
    const ua = vpa[a.key] && unites[a.key] ? ` ${unites[a.key]}` : ""; const ub = b && vpa[b.key] && unites[b.key] ? ` ${unites[b.key]}` : "";
    rows.push([a.label, `${v(vpa[a.key])}${ua}${suffix(fa)}`, b ? b.label : "", b ? `${v(vpa[b.key])}${ub}${suffix(fb)}` : ""]);
    rowFlags.push([fa, fb]);
  }
  const autres: { libelle: string; valeur: string; unite?: string }[] = Array.isArray(vpa.lab_autres) ? vpa.lab_autres : [];
  for (let i = 0; i < autres.length; i += 2) {
    const a = autres[i]; const b = autres[i + 1];
    const fa = a ? interpFlag(a.libelle, a.valeur, a.unite) : null;
    const fb = b ? interpFlag(b.libelle, b.valeur, b.unite) : null;
    rows.push([a.libelle, `${v(a.valeur)}${a.valeur && a.unite ? ` ${a.unite}` : ""}${suffix(fa)}`, b ? b.libelle : "", b ? `${v(b.valeur)}${b.valeur && b.unite ? ` ${b.unite}` : ""}${suffix(fb)}` : ""]);
    rowFlags.push([fa, fb]);
  }
  autoTable(doc, {
    startY: y3,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [["Examens de laboratoire & imagerie", "", "", ""]],
    body: rows,
    didParseCell: (data) => {
      if (data.section !== "body" || data.row.index >= rowFlags.length) return;
      const ci = data.column.index;
      if (ci !== 1 && ci !== 3) return;
      const flag = rowFlags[data.row.index][ci === 1 ? 0 : 1];
      if (!flag) return;
      data.cell.styles.textColor = flag === "critique" ? [153, 27, 27] : [185, 28, 28];
      data.cell.styles.fillColor = [254, 226, 226];
      if (flag === "critique") data.cell.styles.fontStyle = "bold";
    },
  });
  if (rowFlags.some((p) => p[0] || p[1])) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const yNote = (doc as any).lastAutoTable.finalY + 3;
    doc.setFontSize(7);
    doc.setTextColor(185, 28, 28);
    doc.text("Valeurs surlignées : hors normes selon le référentiel biologique (âge/sexe) — aide à la décision, à confronter au contexte clinique.", 14, yNote);
    doc.setTextColor(0, 0, 0);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (doc as any).lastAutoTable.finalY = yNote;
  }

  // NFS — criticité marquée par l'anesthésiste
  {
    const nfs = parseNfs(vpa.lab_nfs);
    const filled = NFS_FIELDS.filter((fd) => nfs[fd.key]?.valeur);
    if (filled.length) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const yN = (doc as any).lastAutoTable.finalY + 4;
      autoTable(doc, {
        startY: yN, theme: "grid", styles: { fontSize: 8, cellPadding: 1.5 },
        headStyles: { fillColor: [30, 64, 175], textColor: 255 },
        head: [["NFS — Hémogramme", "Résultat", "Unité", "Réf."]],
        body: filled.map((fd) => { const x = nfs[fd.key]; return [`${fd.abbr} — ${fd.label}`, `${x.valeur}${x.critique ? " (CRITIQUE)" : nfsHighlighted(fd, x) ? (nfsAuto(fd, x) === "bas" ? " (Bas)" : " (Élevé)") : ""}`, nfsUnit(fd, x), fd.ref ?? ""]; }),
        didParseCell: (data) => {
          if (data.section !== "body") return;
          const fdd = filled[data.row.index]; const x = nfs[fdd.key];
          if (!nfsHighlighted(fdd, x)) return;
          data.cell.styles.fillColor = [254, 226, 226];
          if (data.column.index === 1) { data.cell.styles.textColor = [153, 27, 27]; data.cell.styles.fontStyle = "bold"; }
        },
      });
    }
  }

  // Plan anesthésique
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const yPlan = (doc as any).lastAutoTable.finalY + 4;
  const planTypes = Array.isArray(vpa.plan_types) ? vpa.plan_types.join(", ") : "—";
  const planGen = Array.isArray(vpa.plan_generale_details) && vpa.plan_generale_details.length ? vpa.plan_generale_details.join(", ") : "—";
  const planLr = Array.isArray(vpa.plan_locoregionale_details) && vpa.plan_locoregionale_details.length ? vpa.plan_locoregionale_details.join(", ") : "—";
  autoTable(doc, {
    startY: yPlan,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [["Plan anesthésique", ""]],
    body: [
      ["Type d'anesthésie prévue", planTypes || "—"],
      ["Détails Anesthésie générale", planGen],
      ["Détails Loco-régionale", planLr],
      ["Technique de ventilation", v(vpa.technique_ventilation)],
      ["Monitoring prévu", v(vpa.monitoring_prevu)],
      ["Prémédication", v(vpa.premedication)],
      ["Antibioprophylaxie", v(vpa.antibioprophylaxie)],
      ["Antibiothérapie", v(vpa.antibiotherapie)],
      ["Besoin produits sanguins", yn(vpa.besoin_produits_sanguins)],
      ["Réanimation postop", yn(vpa.reanimation_postop)],
      ["Admission soins intensifs", yn(vpa.admission_soins_intensifs)],
    ],
  });

  // Conclusion
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const y4 = (doc as any).lastAutoTable.finalY + 4;
  autoTable(doc, {
    startY: y4,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255 },
    head: [["Conclusion", ""]],
    body: [
      ["Décision", v(vpa.decision)],
      ["Motif", v(vpa.motif)],
      ["Recommandations", v(vpa.recommandations)],
    ],
  });

  // Signature
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const y5 = (doc as any).lastAutoTable.finalY + 12;
  doc.setFontSize(9);
  doc.text(`Fait le ${fmt(vpa.date_fiche || new Date().toISOString().slice(0, 10))}`, 14, y5);
  doc.text("Signature du médecin anesthésiste :", W - 90, y5);
  doc.line(W - 90, y5 + 12, W - 14, y5 + 12);

  return doc;
}
