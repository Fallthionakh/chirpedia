export type ConsigneAction = {
  text: string;
  done_at: string | null;
  done_by: string | null;
  done_nom: string | null;
};

type Source = {
  contenu: string;
  statut: string;
  actions?: unknown;
  done_at?: string | null;
  done_nom?: string | null;
};

export function splitConsigneActions(contenu: string): ConsigneAction[] {
  return contenu.split(/\r?\n/).map((text) => text.trim()).filter(Boolean)
    .map((text) => ({ text, done_at: null, done_by: null, done_nom: null }));
}

export function readConsigneActions(source: Source): ConsigneAction[] {
  const saved = Array.isArray(source.actions) ? source.actions : [];
  const actions = saved.length ? saved.filter((a): a is ConsigneAction =>
    typeof a === "object" && a !== null && typeof a.text === "string")
    : splitConsigneActions(source.contenu);
  return actions.map((a) => ({
    text: a.text,
    done_at: a.done_at ?? (source.statut === "faite" ? source.done_at ?? sourceDateFallback : null),
    done_by: a.done_by ?? null,
    done_nom: a.done_nom ?? (source.statut === "faite" ? source.done_nom ?? null : null),
  }));
}

// A legacy completed action without a timestamp remains completed, without inventing a date.
const sourceDateFallback = "";

export function actionIsDone(action: ConsigneAction): boolean {
  return action.done_at !== null;
}

export function setConsigneCompletion(
  actions: ConsigneAction[], indices: number[], done: boolean,
  actor: { at: string; id: string; name: string | null },
): ConsigneAction[] {
  const chosen = new Set(indices);
  return actions.map((a, index) => !chosen.has(index) || actionIsDone(a) === done ? a : {
    ...a,
    done_at: done ? actor.at : null,
    done_by: done ? actor.id : null,
    done_nom: done ? actor.name : null,
  });
}

export function consigneIsComplete(actions: ConsigneAction[]): boolean {
  return actions.length > 0 && actions.every(actionIsDone);
}