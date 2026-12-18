import { useEffect, useRef, useState } from "react";
import { format, isSameDay, isToday, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus } from "lucide-react";
import type { CalendarEvent } from "../types";
import { getEventColor, getEventTextColor, normalizeStatus } from "../lib/event-status";
import { EventTagBadges } from "./EventTags";

export const AGENDA_START_HOUR = 6;
export const AGENDA_END_HOUR = 18;
const SLOT_MINUTES = 30;
const SLOT_COUNT = ((AGENDA_END_HOUR - AGENDA_START_HOUR) * 60) / SLOT_MINUTES;

interface AgendaGridProps {
  days: Date[];
  events: CalendarEvent[];
  onAdd: (date: Date) => void;
  onSelect: (event: CalendarEvent) => void;
  onMove: (event: CalendarEvent, newStart: Date) => void;
}

const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE_PX = 8;
const EDGE_SCROLL_PX = 80;

interface DragState {
  event: CalendarEvent;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  target: string | null;
}

function cellKeyAt(x: number, y: number) {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
  return el?.dataset.cell ?? null;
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
export function AgendaGrid({ days, events, onAdd, onSelect, onMove }: AgendaGridProps) {
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  const updateDrag = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const dropAt = (state: DragState) => {
    if (!state.target) return;
    const [dayKey, indexText] = state.target.split("|");
    const day = days.find((d) => format(d, "yyyy-MM-dd") === dayKey);
    if (!day) return;
    // Mantem os minutos dentro da faixa (ex.: 06:15 -> 08:15).
    const offset = (state.event.start.getHours() * 60 + state.event.start.getMinutes()) % SLOT_MINUTES;
    const newStart = slotDate(day, Number(indexText));
    newStart.setMinutes(newStart.getMinutes() + offset);
    if (newStart.getTime() !== state.event.start.getTime()) onMove(state.event, newStart);
  };

  /**
   * Mouse: arrasta assim que move alguns pixels.
   * Toque: segura o cartao ~0,35 s para pegar; mexer antes disso rola a pagina.
   */
  const startPress = (
    e: React.PointerEvent<HTMLButtonElement>,
    event: CalendarEvent
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const isTouch = e.pointerType !== "mouse";
    const rect = e.currentTarget.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    let pointerX = startX;
    let pointerY = startY;
    let active = false;
    let frame = 0;

    const begin = () => {
      active = true;
      setExpandedSlot(null);
      if (isTouch) navigator.vibrate?.(15);
      updateDrag({
        event,
        x: pointerX,
        y: pointerY,
        offsetX: startX - rect.left,
        offsetY: startY - rect.top,
        width: rect.width,
        target: cellKeyAt(pointerX, pointerY),
      });
      const tick = () => {
        if (pointerY < EDGE_SCROLL_PX) window.scrollBy(0, -12);
        else if (pointerY > window.innerHeight - EDGE_SCROLL_PX) window.scrollBy(0, 12);
        const current = dragRef.current;
        if (current) {
          const target = cellKeyAt(pointerX, pointerY);
          if (target !== current.target) updateDrag({ ...current, target });
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const timer = isTouch ? window.setTimeout(begin, LONG_PRESS_MS) : 0;

    const move = (x: number, y: number) => {
      pointerX = x;
      pointerY = y;
      const moved = Math.hypot(x - startX, y - startY) > MOVE_TOLERANCE_PX;
      if (!active) {
        if (!moved) return;
        if (isTouch) return cleanup(); // mexeu antes de segurar: e rolagem
        begin();
      }
      const current = dragRef.current;
      if (current) updateDrag({ ...current, x, y, target: cellKeyAt(x, y) });
    };

    const finish = () => {
      const state = dragRef.current;
      if (active) {
        // O clique sintetico chega depois do toque/soltar; ignora ele.
        suppressClickRef.current = true;
        window.setTimeout(() => (suppressClickRef.current = false), 400);
        if (state) dropAt(state);
      }
      cleanup();
    };

    // Mouse: eventos de ponteiro.
    const onPointerMove = (ev: PointerEvent) => move(ev.clientX, ev.clientY);

    // Toque (Safari do iPad): eventos de toque, que continuam chegando mesmo
    // quando o navegador cancelaria os de ponteiro. Com o cartao pego,
    // preventDefault impede a pagina de rolar junto com o dedo.
    const onTouchMove = (ev: TouchEvent) => {
      const touch = ev.touches[0];
      if (!touch) return;
      if (active) ev.preventDefault();
      move(touch.clientX, touch.clientY);
    };

    const onContextMenu = (ev: Event) => {
      if (active) ev.preventDefault();
    };

    function cleanup() {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cleanup);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", finish);
      document.removeEventListener("touchcancel", cleanup);
      window.removeEventListener("contextmenu", onContextMenu);
      cleanupRef.current = null;
      if (dragRef.current) updateDrag(null);
    }

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    if (isTouch) {
      document.addEventListener("touchmove", onTouchMove, { passive: false });
      document.addEventListener("touchend", finish);
      document.addEventListener("touchcancel", cleanup);
    } else {
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", cleanup);
    }
    window.addEventListener("contextmenu", onContextMenu);
  };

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
                const isTarget = drag?.target === key;
                return (
                  <button
                    key={key}
                    data-cell={key}
                    type="button"
                    onClick={() => add(cellDate)}
                    aria-label={addLabel}
                    title={addLabel}
                    className={`group flex min-h-[2.25rem] items-center justify-center border-l border-l-gray-200 ${rowBorder} ${
                      isTarget ? "bg-blue-100 outline outline-2 -outline-offset-2 outline-[#0047BB]" : `${cellBg} hover:bg-blue-50 active:bg-blue-100`
                    }`}
                  >
                    <Plus
                      className={`h-4 w-4 text-[#0047BB] ${expanded ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`}
                      aria-hidden
                    />
                  </button>
                );
              }

              const isTarget = drag?.target === key;
              return (
                <div
                  key={key}
                  data-cell={key}
                  className={`flex flex-col gap-1 border-l border-l-gray-200 p-1 ${rowBorder} ${
                    isTarget ? "bg-blue-100 outline outline-2 -outline-offset-2 outline-[#0047BB]" : cellBg
                  }`}
                >
                  {list.map((event) => {
                    const canceled = normalizeStatus(event.status) === "canceled";
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onPointerDown={(e) => startPress(e, event)}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          onSelect(event);
                        }}
                        onContextMenu={(e) => e.preventDefault()}
                        className={`w-full cursor-grab select-none rounded-md px-2 py-1.5 text-left text-[13px] leading-snug shadow-sm transition-[filter,transform,opacity] duration-100 [-webkit-touch-callout:none] hover:brightness-110 active:scale-[0.98] ${
                          drag?.event.id === event.id ? "opacity-30" : ""
                        }`}
                        style={{ backgroundColor: getEventColor(event.status), color: getEventTextColor(event.status) }}
                      >
                        <EventTagBadges event={event} className="mb-1" />
                        {event.start.getMinutes() % SLOT_MINUTES !== 0 && (
                          <span className="mr-1.5 font-semibold tabular-nums opacity-90">
                            {format(event.start, "HH:mm")}
                          </span>
                        )}
                        <span className={`break-words ${canceled ? "line-through" : ""}`}>
                          {event.title}
                        </span>
                        {(event.ticketNumber || event.deliveryTime || event.mechanic) && (
                          <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] font-medium opacity-85">
                            {event.ticketNumber && <span>Ficha {event.ticketNumber}</span>}
                            {event.deliveryTime && <span>Entrega {event.deliveryTime}</span>}
                            {event.mechanic && <span>Mec. {event.mechanic}</span>}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Espaco livre abaixo dos cartoes: tocar cria outro agendamento nesse horario. */}
                  {!expanded && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!suppressClickRef.current) add(cellDate);
                      }}
                      aria-label={addLabel}
                      title={addLabel}
                      className="group flex min-h-6 w-full flex-1 items-center justify-center rounded-md hover:bg-blue-50 active:bg-blue-100"
                    >
                      <Plus className="h-4 w-4 text-[#0047BB] opacity-0 group-hover:opacity-60" aria-hidden />
                    </button>
                  )}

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

      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 cursor-grabbing rounded-md px-2 py-1.5 text-left text-[13px] leading-snug shadow-xl ring-2 ring-white/70"
          style={{
            left: drag.x - drag.offsetX,
            top: drag.y - drag.offsetY,
            width: drag.width,
            backgroundColor: getEventColor(drag.event.status),
            color: getEventTextColor(drag.event.status),
            transform: "rotate(-1.5deg) scale(1.03)",
          }}
        >
          <span className="mr-1.5 font-semibold tabular-nums">
            {drag.target ? labelForTarget(drag.target, drag.event) : format(drag.event.start, "HH:mm")}
          </span>
          <EventTagBadges event={drag.event} compact className="my-0.5" />
          {drag.event.title}
        </div>
      )}
    </div>
  );
}

function labelForTarget(target: string, event: CalendarEvent) {
  const index = Number(target.split("|")[1]);
  const offset = (event.start.getHours() * 60 + event.start.getMinutes()) % SLOT_MINUTES;
  const minutes = AGENDA_START_HOUR * 60 + index * SLOT_MINUTES + offset;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
