import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { CONTEXT_FIELDS, CLOSURE_FIELDS, MONITOR_FIELDS, chartPoints, dateTimeLabel, durationMinutes, monitoringTotals, type MonitoringData, type MonitoringSource } from "./anesthetic-monitoring";

export function generateMonitoringPdf(data: MonitoringData, source: MonitoringSource, status: string) {
  const doc = new jsPDF({ orientation: "landscape" });
  const width = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold"); doc.setFontSize(15);
  doc.text("CHIRPEDIA — Surveillance anesthésique peropératoire", 14, 16);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10);
  doc.text(`${source.patientName} | Dossier : ${source.dossier} | ${status === "terminee" ? "Terminée" : "En cours"}`, 14, 24);
  let y = 30;
  const table = (title: string, head: string[], body: string[][]) => {
    if (y > 165) { doc.addPage(); y = 16; }
    doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text(title, 14, y);
    autoTable(doc, { startY: y + 3, head: [head], body, margin: { top: 14, bottom: 16 }, styles: { fontSize: 8, cellPadding: 2, overflow: "linebreak" }, headStyles: { fillColor: [35, 90, 140] }, rowPageBreak: "avoid" });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  };
  table("Patient et équipe", ["Champ", "Valeur", "Champ", "Valeur"], Array.from({ length: Math.ceil(CONTEXT_FIELDS.length / 2) }, (_, i) => {
    const a = CONTEXT_FIELDS[i * 2]; const b = CONTEXT_FIELDS[i * 2 + 1];
    return [a[1], data.context[a[0]] || "—", b?.[1] || "", b ? data.context[b[0]] || "—" : ""];
  }));
  const points = chartPoints(data);
  if (points.length) {
    doc.addPage(); y = 16; doc.setFontSize(11); doc.text("Courbe hémodynamique — bpm / mmHg", 14, y);
    const left = 25, top = 28, cw = width - 45, ch = 62;
    const max = Math.max(150, ...points.flatMap(p => [p.pulse, p.systolic, p.diastolic].filter((v): v is number => typeof v === "number")));
    const ceiling = Math.ceil(max / 50) * 50;
    doc.setFontSize(7);
    for (let v = 0; v <= ceiling; v += 50) { const gy = top + ch - v / ceiling * ch; doc.setDrawColor(210); doc.line(left, gy, left + cw, gy); doc.text(String(v), 14, gy + 1); }
    const series = [["pulse", "Pouls (X)", [35, 90, 140]], ["systolic", "TA systolique", [170, 50, 50]], ["diastolic", "TA diastolique", [30, 120, 85]]] as const;
    series.forEach(([key, label, color], si) => {
      doc.setDrawColor(color[0], color[1], color[2]); doc.setTextColor(color[0], color[1], color[2]); doc.text(label, left + si * 70, top + ch + 17);
      let previous: { x: number; y: number } | null = null;
      points.forEach((p, i) => { const value = p[key]; if (typeof value !== "number") { previous = null; return; }
        const x = left + i / Math.max(1, points.length - 1) * cw, py = top + ch - value / ceiling * ch;
        if (previous) doc.line(previous.x, previous.y, x, py);
        if (key === "pulse") { doc.line(x - 1, py - 1, x + 1, py + 1); doc.line(x - 1, py + 1, x + 1, py - 1); } else doc.circle(x, py, 0.8);
        previous = { x, y: py };
      });
    });
    doc.setTextColor(0); const stride = Math.max(1, Math.ceil(points.length / 8));
    points.forEach((p, i) => { if (i % stride === 0 || i === points.length - 1) doc.text(p.time, left + i / Math.max(1, points.length - 1) * cw, top + ch + 7, { align: "center" }); }); y = 125;
  }
  const sorted = [...data.points].sort((a, b) => a.time.localeCompare(b.time));
  table("Constantes et pertes (valeurs par intervalle, non cumulées)", ["Date / heure", ...MONITOR_FIELDS.slice(0, 10).map(f => `${f[1]} (${f[2]})`)], sorted.length ? sorted.map(p => [dateTimeLabel(p.time), ...MONITOR_FIELDS.slice(0, 10).map(f => p[f[0]] || "—")]) : [["—", ...MONITOR_FIELDS.slice(0, 10).map(() => "")]]);
  table("Ventilation", ["Date / heure", ...MONITOR_FIELDS.slice(10).map(f => `${f[1]} (${f[2]})`)], sorted.length ? sorted.map(p => [dateTimeLabel(p.time), ...MONITOR_FIELDS.slice(10).map(f => p[f[0]] || "—")]) : [["—", ...MONITOR_FIELDS.slice(10).map(() => "")]]);
  table("Agents, perfusions et événements", ["Date / heure", "Type", "Agent / événement", "Dose", "Voie", "Volume (ml)", "Observations"], data.events.length ? [...data.events].sort((a,b) => a.time.localeCompare(b.time)).map(e => [dateTimeLabel(e.time), { agent: "Agent", perfusion: "Perfusion", observation: "Observation" }[e.kind], e.name, e.dose, e.route, e.volume, e.note]) : [["—", "", "", "", "", "", ""]]);
  const total = monitoringTotals(data);
  table("Bilan et clôture", ["Champ", "Valeur"], [
    ["Apports / pertes sanguines / diurèse (ml)", `${total.intake} / ${total.blood} / ${total.urine}`], ["Balance liquidienne (ml)", String(total.balance)],
    ["Durée anesthésie / intervention (min)", `${durationMinutes(data.closure.anesthesiaStart, data.closure.anesthesiaEnd) ?? "—"} / ${durationMinutes(data.closure.surgeryStart, data.closure.surgeryEnd) ?? "—"}`],
    ...CLOSURE_FIELDS.map(f => [f[1], f[2] === "datetime-local" ? dateTimeLabel(data.closure[f[0]]) : data.closure[f[0]] || "—"]),
  ]);
  for (let i = 1; i <= doc.getNumberOfPages(); i++) { doc.setPage(i); doc.setFontSize(8); doc.setFont("helvetica", "normal"); doc.text(`${source.dossier} — ${source.patientName}`, 14, 202); doc.text(`${i} / ${doc.getNumberOfPages()}`, width - 14, 202, { align: "right" }); }
  return doc;
}