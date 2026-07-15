import { FEATURES, FEATURE_GROUPS, type FeatureAccess } from "@/lib/features-catalog";
import { ROLE_PERMISSIONS, type AppRole, type Permission } from "@/lib/permissions";

export type PermissionMap = Record<string, FeatureAccess>;

export function deriveFromRoles(roles: AppRole[]): PermissionMap {
  const perms = new Set<Permission>();
  for (const r of roles) (ROLE_PERMISSIONS[r] ?? []).forEach((p) => perms.add(p));
  const map: PermissionMap = {};
  for (const f of FEATURES) {
    const canWrite = f.writePerm ? perms.has(f.writePerm) : false;
    const canRead = perms.has(f.readPerm);
    map[f.key] = canWrite ? "write" : canRead ? "read" : "none";
  }
  return map;
}

export function FeaturePermissionsMatrix({
  value,
  onChange,
  roles,
}: {
  value: PermissionMap;
  onChange: (v: PermissionMap) => void;
  roles: AppRole[];
}) {
  const reset = () => onChange(deriveFromRoles(roles));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Définissez pour chaque fonctionnalité : <b>Aucun</b>, <b>Lecture seule</b> ou <b>Éditeur</b>. Les valeurs par défaut proviennent des rôles.
        </p>
        <button type="button" onClick={reset} className="rounded-md border px-2.5 py-1 text-xs hover:bg-muted">
          Réinitialiser aux rôles
        </button>
      </div>

      <div className="max-h-[55vh] overflow-y-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted/60 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">Fonctionnalité</th>
              <th className="w-20 px-2 py-2 text-center">Aucun</th>
              <th className="w-24 px-2 py-2 text-center">Lecture</th>
              <th className="w-24 px-2 py-2 text-center">Éditeur</th>
            </tr>
          </thead>
          <tbody>
            {FEATURE_GROUPS.map((g) => (
              <FeatureGroup key={g} group={g} value={value} onChange={onChange} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FeatureGroup({ group, value, onChange }: { group: string; value: PermissionMap; onChange: (v: PermissionMap) => void }) {
  const items = FEATURES.filter((f) => f.group === group);
  return (
    <>
      <tr className="bg-muted/30">
        <td colSpan={4} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</td>
      </tr>
      {items.map((f) => {
        const current = value[f.key] ?? "none";
        const hasWrite = !!f.writePerm;
        return (
          <tr key={f.key} className="border-t">
            <td className="px-3 py-2">{f.label}</td>
            {(["none", "read", "write"] as FeatureAccess[]).map((lvl) => (
              <td key={lvl} className="px-2 py-2 text-center">
                <input
                  type="radio"
                  name={`feat-${f.key}`}
                  checked={current === lvl}
                  disabled={lvl === "write" && !hasWrite}
                  onChange={() => onChange({ ...value, [f.key]: lvl })}
                />
              </td>
            ))}
          </tr>
        );
      })}
    </>
  );
}
