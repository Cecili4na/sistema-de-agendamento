import { useState } from "react";
import { format, isSameDay, isToday, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus } from "lucide-react";
import type { CalendarEvent } from "../types";
import { getEventColor, normalizeStatus } from "../lib/event-status";

export const AGENDA_START_HOUR = 6;
export const AGENDA_END_HOUR = 18;
const SLOT_MINUTES = 30;
const SLOT_COUNT = ((AGENDA_END_HOUR - AGENDA_START_HOUR) * 60) / SLOT_MINUTES;

interface AgendaGridProps {
  days: Date[];
  events: CalendarEvent[];
  onAdd: (date: Date) => void;
  onSelect: (event: CalendarEvent) => void;
}

function slotIndexOf(date: Date) {
  const minutes = date.getHours() * 60 + date.getMinutes() - AGENDA_START_HOUR * 60;
  return Math.min(Math.max(Math.floor(minutes / SLOT_MINUTES), 0), SLOT_COUNT - 1);
}

function slotDate(day: Date, index: number) {
  const d = startOfDay(day);
  d.setMinutes(AGENDA_START_HOUR * 60 + index * SLOT_MINUTES);
  return d;
}

/**
 * Grade de horarios sem limite de agendamentos: cada faixa de 30 min tem a
 * altura exata dos cartoes empilhados, sem espaco reservado.
 * - Celula vazia: tocar nela cria um agendamento naquele horario.
 * - Celula ocupada: tocar na hora (coluna da esquerda) abre um "+" naquela
 *   linha para adicionar mais um carro no mesmo horario.
 */
export function AgendaGrid({ days, events, onAdd, onSelect }: AgendaGridProps) {
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);

  const buckets = new Map<string, CalendarEvent[]>();
  const busySlots = new Set<number>();
  for (const event of events) {
    const day = days.find((d) => isSameDay(d, event.start));
    if (!day) continue;
    const index = slotIndexOf(event.start);
    const key = `${format(day, "yyyy-MM-dd")}|${index}`;
    const list = buckets.get(key) ?? [];
    list.push(event);
    buckets.set(key, list);
    busySlots.add(index);
  }
  for (const list of buckets.values()) {
    list.sort(
      (a, b) => a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title)
    );
  }

  const add = (date: Date) => {
    setExpandedSlot(null);
    onAdd(date);
  };

  return (
    <div className="rounded-lg border border-gray-200">
      <div
        className="grid"
        style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }}
      >
        <div className="sticky top-0 z-20 rounded-tl-lg border-b border-gray-200 bg-white" />
        {days.map((day, i) => {
          const today = isToday(day);
          return (
            <div
              key={day.toISOString()}
              className={`sticky top-0 z-20 border-b border-l border-gray-200 px-1 py-2 text-center text-sm font-semibold capitalize ${
                today ? "bg-amber-50 text-[#0047BB]" : "bg-white text-gray-800"
              } ${i === days.length - 1 ? "rounded-tr-lg" : ""}`}
            >
              {format(day, "EEE dd/MM", { locale: ptBR })}
            </div>
          );
        })}

        {Array.from({ length: SLOT_COUNT }, (_, index) => {
          const onTheHour = index % 2 === 0;
          const rowBorder = onTheHour ? "border-t border-gray-200" : "border-t border-gray-100";
          const label = format(slotDate(days[0], index), "HH:mm");
          const busy = busySlots.has(index);
          const expanded = expandedSlot === index;

          return [
            busy ? (
              <button
                key={`label-${index}`}
                type="button"
                onClick={() => setExpandedSlot(expanded ? null : index)}
                aria-expanded={expanded}
                aria-label={`${label}: adicionar outro agendamento neste horário`}
                className={`flex flex-col items-end gap-0.5 px-1.5 pt-1.5 text-xs tabular-nums transition-colors ${rowBorder} ${
                  expanded
                    ? "bg-[#0047BB] text-white"
                    : `bg-white hover:bg-blue-50 active:bg-blue-100 ${onTheHour ? "font-medium text-gray-700" : "text-gray-500"}`
                }`}
              >
                {label}
                <Plus className={`h-3.5 w-3.5 ${expanded ? "rotate-45" : "text-[#0047BB]"} transition-transform`} aria-hidden />
              </button>
            ) : (
              <div
                key={`label-${index}`}
                className={`bg-white px-1.5 pt-1.5 text-right text-xs tabular-nums ${rowBorder} ${
                  onTheHour ? "font-medium text-gray-600" : "text-gray-400"
                }`}
              >
                {label}
              </div>
            ),
            ...days.map((day) => {
              const key = `${format(day, "yyyy-MM-dd")}|${index}`;
              const list = buckets.get(key) ?? [];
              const today = isToday(day);
              const cellDate = slotDate(day, index);
              const addLabel = `Novo agendamento em ${format(cellDate, "dd/MM 'às' HH:mm")}`;
              const cellBg = expanded ? "bg-blue-50/70" : today ? "bg-amber-50/60" : "";

              if (list.length === 0) {
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => add(cellDate)}
                    aria-label={addLabel}
                    title={addLabel}
                    className={`group flex min-h-[2.25rem] items-center justify-center border-l border-l-gray-200 ${rowBorder} ${cellBg} hover:bg-blue-50 active:bg-blue-100`}
                  >
                    <Plus
                      className={`h-4 w-4 text-[#0047BB] ${expanded ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`}
                      aria-hidden
                    />
                  </button>
                );
              }

              return (
                <div
                  key={key}
                  className={`flex flex-col gap-1 border-l border-l-gray-200 p-1 ${rowBorder} ${cellBg}`}
                >
                  {list.map((event) => {
                    const canceled = normalizeStatus(event.status) === "canceled";
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => onSelect(event)}
                        className="w-full rounded-md px-2 py-1.5 text-left text-[13px] leading-snug text-white shadow-sm transition-[filter,transform] duration-100 hover:brightness-110 active:scale-[0.98]"
                        style={{ backgroundColor: getEventColor(event.status) }}
                      >
                        <span className="mr-1.5 font-semibold tabular-nums opacity-90">
                          {format(event.start, "HH:mm")}
                        </span>
                        <span className={`break-words ${canceled ? "line-through decoration-white/70" : ""}`}>
                          {event.title}
                        </span>
                        {(event.ticketNumber || event.deliveryTime) && (
                          <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] font-medium text-white/85">
                            {event.ticketNumber && <span>Ficha {event.ticketNumber}</span>}
                            {event.deliveryTime && <span>Entrega {event.deliveryTime}</span>}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {expanded && (
                    <button
                      type="button"
                      onClick={() => add(cellDate)}
                      aria-label={addLabel}
                      className="flex h-9 w-full items-center justify-center gap-1 rounded-md border border-dashed border-[#0047BB] text-sm font-medium text-[#0047BB] hover:bg-blue-100 active:bg-blue-200"
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                      Adicionar
                    </button>
                  )}
                </div>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}
