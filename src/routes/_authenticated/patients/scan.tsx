import { upperName } from "@/lib/patient-name";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Camera, Loader2, UserCheck, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { extraireDossierPhoto, type DossierExtrait } from "@/lib/dossier-scan.functions";
import { BackButton } from "@/components/BackButton";

export const Route = createFileRoute("/_authenticated/patients/scan")({
  head: () => ({ meta: [
    { title: "Numériser un dossier patient — CHIRPEDIA" },
    { name: "description", content: "Photographier un dossier papier et créer patient et consultation." },
    { property: "og:title", content: "Numériser un dossier patient — CHIRPEDIA" },
    { property: "og:description", content: "Extraire et vérifier les informations d’un dossier papier photographié." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ScanPage,
});

const TRANCHES = ["0_28j", "29j_35m", "3_6a", "7_11a", "12_15a", "0j_15a", "inconnu"];
type Match = { id: string; prenom: string; nom: string; numero_dossier: string; date_naissance: string | null; telephone_parent: string | null };

// Réduit la photo (max 1600 px, JPEG) pour éviter les envois trop lourds qui font planter la page.
const toBase64 = async (f: File): Promise<{ base64: string; mime: string }> => {
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const url = c.toDataURL("image/jpeg", 0.82);
    return { base64: url.split(",")[1] ?? "", mime: "image/jpeg" };
  } catch {
    const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
    return { base64: url.split(",")[1] ?? "", mime: f.type || "image/jpeg" };
  }
};

function ScanPage() {
  const navigate = useNavigate();
  const extract = useServerFn(extraireDossierPhoto);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<DossierExtrait | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [chosen, setChosen] = useState<string | "new">("new");

  // Si le téléphone recharge la page (mémoire), on récupère la photo déjà réduite.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("scan-photo");
      if (saved && !file) {
        const bin = atob(saved.split(",")[1] ?? "");
        const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        setFile(new File([arr], "dossier.jpg", { type: "image/jpeg" })); setPreview(saved);
      }
    } catch { /* ignore */ }
  }, []);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast.error("Photo trop lourde.");
    setData(null); setMatches([]);
    const img = await toBase64(f);
    const url = `data:${img.mime};base64,${img.base64}`;
    const bin = atob(img.base64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    setFile(new File([arr], "dossier.jpg", { type: img.mime })); setPreview(url);
    try { sessionStorage.setItem("scan-photo", url); } catch { /* quota */ }
  };

  const analyse = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const b64 = (preview ?? "").split(",")[1];
      const img = b64 && preview?.startsWith("data:") ? { mime: file.type || "image/jpeg", base64: b64 } : await toBase64(file);
      const d = await extract({ data: img });
      setData(d);
      await findMatches(d);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const findMatches = async (d: DossierExtrait) => {
    const p = d.patient; const found = new Map<string, Match>();
    const cols = "id,prenom,nom,numero_dossier,date_naissance,telephone_parent";
    const add = (rows: Match[] | null) => rows?.forEach((r) => found.set(r.id, r));
    if (p.numero_dossier) add((await supabase.from("patients").select(cols).is("deleted_at", null).or(`numero_dossier.eq.${p.numero_dossier},ancien_numero_dossier.eq.${p.numero_dossier}`).limit(5)).data as Match[]);
    if (p.nom && p.prenom) add((await supabase.from("patients").select(cols).is("deleted_at", null).ilike("nom", p.nom.trim()).ilike("prenom", `%${p.prenom.trim().split(" ")[0]}%`).limit(10)).data as Match[]);
    if (p.telephone_parent) add((await supabase.from("patients").select(cols).is("deleted_at", null).eq("telephone_parent", p.telephone_parent.trim()).limit(5)).data as Match[]);
    const list = [...found.values()];
    setMatches(list); setChosen(list[0]?.id ?? "new");
  };

  const setP = (k: keyof DossierExtrait["patient"], v: string) => setData((d) => d && { ...d, patient: { ...d.patient, [k]: v || null } });
  const setC = (k: keyof DossierExtrait["consultation"], v: string) => setData((d) => d && { ...d, consultation: { ...d.consultation, [k]: k === "poids" ? (v ? Number(v) : null) : v || null } });

  const valider = async () => {
    if (!data || !file) return;
    const p = data.patient; const c = data.consultation;
    if (chosen === "new" && (!p.nom || !p.prenom)) return toast.error("Nom et prénom sont obligatoires.");
    setBusy(true);
    try {
      const uid = (await supabase.auth.getUser()).data.user?.id;
      let patientId = chosen;
      if (chosen === "new") {
        const { data: ins, error } = await supabase.from("patients").insert({
          nom: upperName(p.nom!.trim()), prenom: upperName(p.prenom!.trim()), sexe: p.sexe === "M" || p.sexe === "F" ? p.sexe : "I",
          date_naissance: p.date_naissance || null,
          tranche_age: TRANCHES.includes(p.tranche_age ?? "") ? p.tranche_age : (p.date_naissance ? null : "inconnu"), adresse: p.adresse,
          telephone_parent: p.telephone_parent, ancien_numero_dossier: p.numero_dossier, created_by: uid,
        } as any).select("id").single();
        if (error) throw new Error("Patient non enregistré : " + error.message);
        patientId = ins.id;
      }
      const hasConsult = c.motif || c.diagnostic_principal || c.plaintes || c.examen_clinique || c.conduite_a_tenir;
      if (hasConsult) {
        const { error } = await supabase.from("consultations").insert({
          patient_id: patientId, date_consultation: c.date_consultation || new Date().toISOString().slice(0, 10),
          motif: c.motif, plaintes: c.plaintes, examen_clinique: c.examen_clinique,
          diagnostic_principal: c.diagnostic_principal, conduite_a_tenir: c.conduite_a_tenir, poids: c.poids, created_by: uid,
        } as any);
        if (error) throw new Error("Consultation non enregistrée : " + error.message);
      }
      const path = `${patientId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("patient-documents").upload(path, file, { contentType: file.type || undefined });
      if (upErr) toast.error("Photo non enregistrée dans les documents : " + upErr.message);
      else { const { error: dErr } = await (supabase.from("patient_documents") as any).insert({
        patient_id: patientId, type: "Dossier papier numérisé", categorie: "image", titre: "Photo du dossier papier",
        storage_path: path, mime_type: file.type || null, taille: file.size, created_by: uid,
      }); if (dErr) toast.error("Photo non rangée dans les documents : " + dErr.message); }
      try { sessionStorage.removeItem("scan-photo"); } catch { /* ignore */ }
      toast.success("Dossier enregistré");
      navigate({ to: "/patients/$id", params: { id: patientId } });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const inp = "w-full rounded-md border bg-background px-2 py-1.5 text-sm";
  const F = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block text-xs font-medium text-muted-foreground">{label}<div className="mt-1">{children}</div></label>;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center gap-3"><BackButton fallback="/patients" /><h1 className="text-xl font-bold">Numériser un dossier patient</h1></div>
      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm text-muted-foreground hover:bg-accent">
            <Camera className="h-8 w-8" /> Prendre / choisir une photo
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {preview && <img src={preview} alt="Dossier" className="w-full rounded-md border" />}
          <button disabled={!file || busy} onClick={analyse} className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
            {busy && !data ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Extraire les informations
          </button>
        </div>
        {data && (
          <div className="space-y-4 rounded-xl border bg-card p-4">
            <section className="space-y-2">
              <h2 className="font-semibold">Patient existant ?</h2>
              {matches.length === 0 && <p className="text-sm text-muted-foreground">Aucun patient correspondant : un nouveau dossier sera créé.</p>}
              {matches.map((m) => (
                <label key={m.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <input type="radio" checked={chosen === m.id} onChange={() => setChosen(m.id)} />
                  <UserCheck className="h-4 w-4 text-primary" /> {m.prenom} {m.nom} — N° {m.numero_dossier} {m.date_naissance ? `· né(e) ${m.date_naissance}` : ""}
                </label>
              ))}
              {matches.length > 0 && (
                <label className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <input type="radio" checked={chosen === "new"} onChange={() => setChosen("new")} /><UserPlus className="h-4 w-4" /> Créer un nouveau patient
                </label>
              )}
            </section>
            {chosen === "new" && (
              <section className="grid gap-3 sm:grid-cols-2">
                <h2 className="font-semibold sm:col-span-2">Informations patient</h2>
                <F label="Prénom *"><input className={inp} value={data.patient.prenom ?? ""} onChange={(e) => setP("prenom", upperName(e.target.value))} /></F>
                <F label="Nom *"><input className={inp} value={data.patient.nom ?? ""} onChange={(e) => setP("nom", upperName(e.target.value))} /></F>
                <F label="Sexe"><SearchableSelect className={inp} value={data.patient.sexe ?? ""} onChange={(e) => setP("sexe", e.target.value)}><option value="">—</option><option value="M">Masculin</option><option value="F">Féminin</option></SearchableSelect></F>
                <F label="Date de naissance"><input type="date" className={inp} value={data.patient.date_naissance ?? ""} onChange={(e) => setP("date_naissance", e.target.value)} /></F>
                <F label="Tranche d'âge"><SearchableSelect className={inp} value={data.patient.tranche_age ?? ""} onChange={(e) => setP("tranche_age", e.target.value)}><option value="">—</option><option value="0_28j">0–28 jours</option><option value="29j_35m">29 j – 35 mois</option><option value="3_6a">3–6 ans</option><option value="7_11a">7–11 ans</option><option value="12_15a">12–15 ans</option><option value="inconnu">Inconnu</option></SearchableSelect></F>
                <F label="Téléphone"><input className={inp} value={data.patient.telephone_parent ?? ""} onChange={(e) => setP("telephone_parent", e.target.value)} /></F>
                <F label="Adresse"><input className={inp} value={data.patient.adresse ?? ""} onChange={(e) => setP("adresse", e.target.value)} /></F>
                <F label="N° du dossier papier"><input className={inp} value={data.patient.numero_dossier ?? ""} onChange={(e) => setP("numero_dossier", e.target.value)} /></F>
              </section>
            )}
            <section className="grid gap-3 sm:grid-cols-2">
              <h2 className="font-semibold sm:col-span-2">Consultation</h2>
              <F label="Date"><input type="date" className={inp} value={data.consultation.date_consultation ?? ""} onChange={(e) => setC("date_consultation", e.target.value)} /></F>
              <F label="Poids (kg)"><input type="number" className={inp} value={data.consultation.poids ?? ""} onChange={(e) => setC("poids", e.target.value)} /></F>
              <F label="Motif"><input className={inp} value={data.consultation.motif ?? ""} onChange={(e) => setC("motif", e.target.value)} /></F>
              <F label="Diagnostic principal"><input className={inp} value={data.consultation.diagnostic_principal ?? ""} onChange={(e) => setC("diagnostic_principal", e.target.value)} /></F>
              {(["plaintes", "examen_clinique", "conduite_a_tenir"] as const).map((k) => (
                <div key={k} className="sm:col-span-2"><F label={{ plaintes: "Plaintes / histoire", examen_clinique: "Examen clinique", conduite_a_tenir: "Conduite à tenir" }[k]}>
                  <textarea rows={3} className={inp} value={data.consultation[k] ?? ""} onChange={(e) => setC(k, e.target.value)} /></F></div>
              ))}
            </section>
            <button disabled={busy} onClick={valider} className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Valider et enregistrer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
