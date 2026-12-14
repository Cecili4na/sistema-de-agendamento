import { CircleDot, Droplets, Handshake, Package, type LucideIcon } from "lucide-react";
import type { CalendarEvent } from "../types";

export type EventTagField = "awaitingParts" | "carWash" | "alignment" | "thirdPartyService";

/** Etiquetas do agendamento: valem para qualquer status e podem ser combinadas. */
export const EVENT_TAGS: Array<{
  field: EventTagField;
  label: string;
  shortLabel: string;
  Icon: LucideIcon;
}> = [
  { field: "awaitingParts", label: "Aguardando peça", shortLabel: "Peça", Icon: Package },
  { field: "carWash", label: "Lava jato", shortLabel: "Lava jato", Icon: Droplets },
  { field: "alignment", label: "Alinhamento", shortLabel: "Alinham.", Icon: CircleDot },
  { field: "thirdPartyService", label: "Serviço terceiro", shortLabel: "Terceiro", Icon: Handshake },
];

/** Selos brancos que se destacam em cima de qualquer cor de status. */
export function EventTagBadges({
  event,
  compact = false,
  className = "",
}: {
  event: Partial<Pick<CalendarEvent, EventTagField>>;
  compact?: boolean;
  className?: string;
}) {
  const active = EVENT_TAGS.filter(({ field }) => event[field]);
  if (active.length === 0) return null;

  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {active.map(({ field, label, shortLabel, Icon }) => (
        <span
          key={field}
          className={`inline-flex items-center gap-1 rounded bg-white font-bold uppercase tracking-wide text-gray-900 shadow-sm ring-1 ring-black/10 ${
            compact ? "px-1 py-px text-[9px]" : "px-1.5 py-0.5 text-[11px]"
          }`}
        >
          <Icon
            className={`shrink-0 ${compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"}`}
            strokeWidth={2.5}
            aria-hidden
          />
          {compact ? shortLabel : label}
        </span>
      ))}
    </span>
  );
}
