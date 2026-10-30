import { Badge } from "@/components/ui/badge";
import { formatStayDuration, type StayDates } from "@/lib/stay-duration";

export function StayDurationBadge({ stay }: { stay: StayDates }) {
  return <Badge variant="softInfo" title="Mois de 30 jours. Sans heure d’entrée enregistrée, précision limitée aux jours.">{formatStayDuration(stay)}</Badge>;
}