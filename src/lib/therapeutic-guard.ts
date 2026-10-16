// Règles locales déterministes du gardien thérapeutique (sans IA).
export type GuardLevel = "ok" | "vigilance" | "danger";
export type GuardAlert = { level: GuardLevel; title: string; detail: string; source: "regle" | "ia" };

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Familles d'allergies : mot-clé d'allergie → molécules concernées.
const ALLERGY_CLASSES: { keys: string[]; label: string; molecules: string[] }[] = [
  { keys: ["penicil", "betalactam", "amoxi"], label: "bêta-lactamines (pénicillines)", molecules: ["amoxicilline", "ampicilline", "penicilline", "oxacilline", "cloxacilline", "augmentin", "clavulan", "piperacilline", "benzathine", "extencilline"] },
  { keys: ["cephalo", "ceftri", "cefo"], label: "céphalosporines", molecules: ["ceftriaxone", "cefotaxime", "cefixime", "cefuroxime", "cefazoline", "ceftazidime", "cefalexine", "cefpodoxime"] },
  { keys: ["sulfa", "cotrimox", "bactrim"], label: "sulfamides", molecules: ["cotrimoxazole", "bactrim", "sulfamethoxazole", "sulfadiazine"] },
  { keys: ["aspirin", "ains", "anti-inflam", "ibupro", "diclof"], label: "AINS / aspirine", molecules: ["aspirine", "acide acetylsalicylique", "ibuprofene", "diclofenac", "ketoprofene", "naproxene", "piroxicam", "indometacine"] },
  { keys: ["quinolon", "cipro"], label: "fluoroquinolones", molecules: ["ciprofloxacine", "ofloxacine", "levofloxacine", "norfloxacine"] },
  { keys: ["morphin", "opio", "codein", "tramadol"], label: "opioïdes", molecules: ["morphine", "codeine", "tramadol", "pethidine", "fentanyl", "nalbuphine"] },
  { keys: ["latex"], label: "latex", molecules: [] },
  { keys: ["iode", "povidone", "betadine"], label: "produits iodés", molecules: ["povidone", "betadine", "iode"] },
];

// Paires d'interactions majeures courantes.
const INTERACTIONS: { a: string[]; b: string[]; level: GuardLevel; detail: string }[] = [
  { a: ["gentamicine", "amikacine", "tobramycine"], b: ["vancomycine", "furosemide", "amphotericine"], level: "danger", detail: "Néphro/ototoxicité cumulée : surveiller créatinine et dosages." },
  { a: ["ceftriaxone"], b: ["calcium", "ringer lactate"], level: "danger", detail: "Précipité ceftriaxone-calcium (contre-indiqué chez le nouveau-né, ne pas mélanger)." },
  { a: ["ibuprofene", "diclofenac", "ketoprofene", "aspirine"], b: ["ibuprofene", "diclofenac", "ketoprofene", "aspirine"], level: "danger", detail: "Association de deux AINS : risque digestif et rénal." },
  { a: ["ibuprofene", "diclofenac", "ketoprofene", "aspirine"], b: ["enoxaparine", "heparine", "warfarine", "acenocoumarol"], level: "vigilance", detail: "AINS + anticoagulant : risque hémorragique accru." },
  { a: ["metronidazole"], b: ["warfarine", "acenocoumarol"], level: "vigilance", detail: "Potentialisation des AVK : contrôler l'INR." },
  { a: ["morphine", "tramadol", "codeine", "nalbuphine"], b: ["diazepam", "midazolam", "phenobarbital"], level: "vigilance", detail: "Dépression respiratoire additive (opioïde + sédatif)." },
  { a: ["ciprofloxacine", "levofloxacine"], b: ["azithromycine", "erythromycine", "halofantrine", "ondansetron"], level: "vigilance", detail: "Allongement possible du QT." },
];

const hasAny = (text: string, list: string[]) => list.some((m) => text.includes(m));

export function localGuard(input: { allergies: string; molecules: string[] }): GuardAlert[] {
  const alerts: GuardAlert[] = [];
  const allergies = norm(input.allergies || "");
  const mols = input.molecules.map(norm).filter(Boolean);
  // Allergies
  if (allergies.trim()) {
    for (const m of mols) {
      if (allergies.split(/[,;\n/]+/).some((a) => a.trim().length > 3 && m.includes(a.trim().slice(0, 6)))) {
        alerts.push({ level: "danger", source: "regle", title: "Allergie documentée", detail: `« ${m} » correspond à une allergie notée dans le dossier.` });
        continue;
      }
      for (const c of ALLERGY_CLASSES) {
        if (hasAny(allergies, c.keys) && hasAny(m, c.molecules)) {
          alerts.push({ level: c.label.includes("céphalo") || c.label.includes("bêta") ? "danger" : "danger", source: "regle", title: `Allergie croisée : ${c.label}`, detail: `« ${m} » appartient à une famille allergique du patient.` });
        }
      }
    }
    // Allergie croisée pénicilline → céphalosporine (vigilance)
    if (hasAny(allergies, ["penicil"]) ) {
      for (const m of mols) if (hasAny(m, ALLERGY_CLASSES[1].molecules)) alerts.push({ level: "vigilance", source: "regle", title: "Réactivité croisée possible", detail: `Allergie aux pénicillines : « ${m} » (céphalosporine) à utiliser avec prudence.` });
    }
  }
  // Doublons
  const seen = new Map<string, number>();
  for (const m of mols) { const k = m.split(/\s+/)[0]; seen.set(k, (seen.get(k) ?? 0) + 1); }
  for (const [k, n] of seen) if (n > 1 && k.length > 3) alerts.push({ level: "vigilance", source: "regle", title: "Doublon thérapeutique", detail: `« ${k} » apparaît ${n} fois dans les traitements.` });
  // Interactions
  const done = new Set<string>();
  for (let i = 0; i < mols.length; i++) for (let j = i + 1; j < mols.length; j++) {
    for (const r of INTERACTIONS) {
      if ((hasAny(mols[i], r.a) && hasAny(mols[j], r.b)) || (hasAny(mols[j], r.a) && hasAny(mols[i], r.b))) {
        if (mols[i].split(/\s+/)[0] === mols[j].split(/\s+/)[0]) continue;
        const key = r.detail + mols[i] + mols[j];
        if (done.has(key)) continue; done.add(key);
        alerts.push({ level: r.level, source: "regle", title: "Interaction médicamenteuse", detail: `${mols[i]} + ${mols[j]} — ${r.detail}` });
      }
    }
  }
  return alerts;
}

export function worstLevel(alerts: GuardAlert[]): GuardLevel {
  if (alerts.some((a) => a.level === "danger")) return "danger";
  if (alerts.some((a) => a.level === "vigilance")) return "vigilance";
  return "ok";
}
