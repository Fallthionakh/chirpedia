import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Un séjour supprimé (doublon annulé, erreur de saisie) ne doit jamais occuper un lit
// ni compter comme hospitalisation en cours. Toute lecture des séjours « en cours »
// (date_sortie vide) doit donc écarter aussi les séjours supprimés.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "integrations" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("lectures des séjours en cours", () => {
  it("écartent toujours les séjours supprimés", () => {
    const marker = '.is("date_sortie", null)';
    const offenders: string[] = [];
    let found = 0;
    for (const file of sourceFiles(join(__dirname, "..", "src"))) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (!line.includes(marker)) return;
        found += 1;
        // La requête peut s'étaler sur quelques lignes autour du filtre.
        const statement = lines.slice(Math.max(0, i - 4), i + 5).join("\n");
        if (!statement.includes('"deleted_at"')) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(found).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });
});
