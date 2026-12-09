import { Package } from "lucide-react";

/** Simbolo da etiqueta "Aguardando peça": vale para qualquer status. */
export function PartsIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <Package
      className={`inline-block shrink-0 align-[-2px] ${className}`}
      strokeWidth={2.5}
      aria-label="Aguardando peça"
    />
  );
}

/** Selo branco que se destaca em cima de qualquer cor de status. */
export function PartsBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded bg-white font-bold uppercase tracking-wide text-gray-900 shadow-sm ring-1 ring-black/10 ${
        compact ? "px-1 py-px text-[9px]" : "px-1.5 py-0.5 text-[11px]"
      }`}
    >
      <PartsIcon className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
      {compact ? "Peça" : "Aguardando peça"}
    </span>
  );
}
