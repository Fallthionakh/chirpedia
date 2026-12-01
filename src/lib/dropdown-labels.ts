import { z } from "zod";
import { normalizeLabel } from "@/lib/similarity";

export const dropdownScopeSchema = z.enum(["structure_name", "prescription_presentation", "infusion_solution", "infusion_product", "platre_upper", "platre_lower", "kine_type", "dilatation_type", "platre_intervention", "chirurgien", "responsable_vpa"]);
export type DropdownScope = z.infer<typeof dropdownScopeSchema>;
export const dropdownLabelSchema = z.string().trim().min(1, "Saisissez un libellé.").max(160, "Le libellé est limité à 160 caractères.").refine(v => !!normalizeLabel(v), "Saisissez un libellé valide.");