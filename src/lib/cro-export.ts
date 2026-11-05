import { Document, Packer, Paragraph, TextRun, AlignmentType } from "docx";
import jsPDF from "jspdf";

export type CroExportTemps = {
  date_operatoire: string; type_intervention: string; diagnostic_preop: string; indication: string;
  chirurgien: string; aide_operatoire: string; anesthesiste: string; type_anesthesie: string;
  installation: string; abord: string; exploration: string; gestes: string; spo: string; incidents: string; conclusion: string;
};
export type CroExportPatient = { nom: string; age: string; dossier: string };

const fr = (d: string) => (d ? d.split("-").reverse().join("/") : "…/…/…");
const ord = (n: number) => (n === 1 ? "1er temps" : `${n}e temps`);

function lines(p: CroExportPatient, temps: CroExportTemps[]) {
  const t0 = temps[0];
  const head: [string, string][] = [
    ["Nom du Patient", p.nom], ["Âge", p.age], ["N° dossier", p.dossier],
    ["Diagnostic", t0.diagnostic_preop], ["Indication", temps.map((t) => t.indication || t.type_intervention).filter(Boolean).join(" / ")],
    ["Opérateurs", [t0.chirurgien, t0.aide_operatoire].filter(Boolean).join(", ")],
    ["Anesthésistes", [t0.anesthesiste, t0.type_anesthesie].filter(Boolean).join(" — ")],
  ];
  const blocks = temps.map((t, i) => ({
    title: temps.length > 1 ? `${ord(i + 1)} : ${t.type_intervention}` : "",
    rows: ([["Installation", t.installation], ["Abord", t.abord], ["Exploration", t.exploration], ["Gestes", t.gestes], ["Incidents", t.incidents], ["SPO", t.spo], ["Conclusion", t.conclusion]] as [string, string][]).filter(([, v]) => v.trim()),
  }));
  return { title: `COMPTE RENDU OPÉRATOIRE DU ${fr(t0.date_operatoire)}`, head, blocks };
}

const fname = (p: CroExportPatient, ext: string) => `CRO_${p.nom.replace(/\s+/g, "_")}.${ext}`;

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function downloadCroWord(p: CroExportPatient, temps: CroExportTemps[]) {
  const L = lines(p, temps);
  const kv = (k: string, v: string) => new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: `${k} : `, bold: true }), new TextRun(v || "")] });
  const children: Paragraph[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: L.title, bold: true, size: 28, underline: {} })] }),
    ...L.head.map(([k, v]) => kv(k, v)),
  ];
  for (const b of L.blocks) {
    if (b.title) children.push(new Paragraph({ spacing: { before: 200, after: 100 }, children: [new TextRun({ text: b.title.toUpperCase(), bold: true, underline: {} })] }));
    b.rows.forEach(([k, v]) => children.push(kv(k, v)));
  }
  const doc = new Document({ styles: { default: { document: { run: { font: "Calibri", size: 22 } } } }, sections: [{ children }] });
  download(await Packer.toBlob(doc), fname(p, "docx"));
}

export function downloadCroPdf(p: CroExportPatient, temps: CroExportTemps[]) {
  const L = lines(p, temps);
  const doc = new jsPDF(); const M = 15; const W = doc.internal.pageSize.getWidth() - 2 * M; const H = doc.internal.pageSize.getHeight();
  let y = 20;
  const ensure = (h: number) => { if (y + h > H - 15) { doc.addPage(); y = 20; } };
  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(L.title, doc.internal.pageSize.getWidth() / 2, y, { align: "center" }); y += 10;
  const kv = (k: string, v: string) => {
    doc.setFontSize(10); doc.setFont("helvetica", "bold");
    const kw = doc.getTextWidth(`${k} : `);
    doc.setFont("helvetica", "normal");
    const wrapped = doc.splitTextToSize(v || "", W - kw) as string[];
    ensure(wrapped.length * 5 + 2);
    doc.setFont("helvetica", "bold"); doc.text(`${k} : `, M, y);
    doc.setFont("helvetica", "normal"); wrapped.forEach((l, i) => doc.text(l, M + kw, y + i * 5));
    y += Math.max(1, wrapped.length) * 5 + 2;
  };
  L.head.forEach(([k, v]) => kv(k, v));
  for (const b of L.blocks) {
    if (b.title) { ensure(10); y += 3; doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(b.title.toUpperCase(), M, y); y += 7; }
    b.rows.forEach(([k, v]) => kv(k, v));
  }
  doc.save(fname(p, "pdf"));
}
