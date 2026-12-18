import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { CalendarEvent } from "../types";
import {
  EventStatus,
  STATUS_CONFIG,
  STATUS_ORDER,
  getEventColor,
  getEventTextColor,
  normalizeStatus,
} from "../lib/event-status";
import { EventTagBadges } from "./EventTags";

interface KanbanBoardProps {
  events: CalendarEvent[];
  onSelect: (event: CalendarEvent) => void;
  onChangeStatus: (event: CalendarEvent, status: EventStatus) => void;
}

const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE_PX = 8;
const EDGE_SCROLL_PX = 80;

/** Quantos cartoes cada raia mostra antes do "Ver mais". Finalizados so precisam dos ultimos. */
const LANE_LIMIT = 8;
const COMPLETED_LIMIT = 3;

interface DragState {
  event: CalendarEvent;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  target: EventStatus | null;
}

function laneAt(x: number, y: number): EventStatus | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-lane]");
  return (el?.dataset.lane as EventStatus | undefined) ?? null;
}

/**
 * Quadro com uma raia por status, na cor do status. Tocar no cartao abre os detalhes;
 * arrastar para outra raia troca o status (mouse: arrasta direto; toque: segura ~0,35 s).
 */
export function KanbanBoard({ events, onSelect, onChangeStatus }: KanbanBoardProps) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [expanded, setExpanded] = useState<Set<EventStatus>>(new Set());
  const dragRef = useRef<DragState | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  const updateDrag = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const startPress = (e: React.PointerEvent<HTMLButtonElement>, event: CalendarEvent) => {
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
      if (isTouch) navigator.vibrate?.(15);
      updateDrag({
        event,
        x: pointerX,
        y: pointerY,
        offsetX: startX - rect.left,
        offsetY: startY - rect.top,
        width: rect.width,
        target: laneAt(pointerX, pointerY),
      });
      // Perto das bordas, rola a pagina (vertical) e o quadro (horizontal).
      const tick = () => {
        if (pointerY < EDGE_SCROLL_PX) window.scrollBy(0, -12);
        else if (pointerY > window.innerHeight - EDGE_SCROLL_PX) window.scrollBy(0, 12);
        const board = boardRef.current;
        if (board) {
          const box = board.getBoundingClientRect();
          if (pointerX < box.left + EDGE_SCROLL_PX) board.scrollBy(-14, 0);
          else if (pointerX > box.right - EDGE_SCROLL_PX) board.scrollBy(14, 0);
        }
        const current = dragRef.current;
        if (current) {
          const target = laneAt(pointerX, pointerY);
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
      if (!active) {
        if (Math.hypot(x - startX, y - startY) <= MOVE_TOLERANCE_PX) return;
        if (isTouch) return cleanup(); // mexeu antes de segurar: e rolagem
        begin();
      }
      const current = dragRef.current;
      if (current) updateDrag({ ...current, x, y, target: laneAt(x, y) });
    };

    const finish = () => {
      const state = dragRef.current;
      if (active) {
        // O clique sintetico chega depois de soltar; ignora ele.
        suppressClickRef.current = true;
        window.setTimeout(() => (suppressClickRef.current = false), 400);
        if (state?.target && state.target !== normalizeStatus(state.event.status)) {
          onChangeStatus(state.event, state.target);
        }
      }
      cleanup();
    };

    const onPointerMove = (ev: PointerEvent) => move(ev.clientX, ev.clientY);

    // Toque (Safari do iPad): com o cartao pego, preventDefault impede a pagina de rolar junto.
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

  const lanes = new Map<EventStatus, CalendarEvent[]>(STATUS_ORDER.map((s) => [s, []]));
  for (const event of events) lanes.get(normalizeStatus(event.status))?.push(event);
  for (const [status, list] of lanes) {
    // Finalizados: os mais recentes primeiro, porque so os ultimos aparecem.
    if (status === "completed") list.sort((a, b) => b.start.getTime() - a.start.getTime());
    else list.sort((a, b) => a.start.getTime() - b.start.getTime());
  }

  const toggleExpanded = (status: EventStatus) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  };

  return (
    <div className="relative">
      <div
        ref={boardRef}
        className="grid auto-cols-[minmax(190px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2"
      >
        {STATUS_ORDER.map((status) => {
          const config = STATUS_CONFIG[status];
          const list = lanes.get(status) ?? [];
          const limit = status === "completed" ? COMPLETED_LIMIT : LANE_LIMIT;
          const isExpanded = expanded.has(status);
          const hidden = Math.max(list.length - limit, 0);
          const visible = isExpanded ? list : list.slice(0, limit);
          const isTarget = drag != null && drag.target === status && normalizeStatus(drag.event.status) !== status;
          return (
            <section
              key={status}
              data-lane={status}
              aria-label={config.label}
              className={`flex min-h-[60vh] flex-col overflow-hidden rounded-lg border-2 transition-shadow ${
                isTarget ? "shadow-lg ring-4 ring-offset-1" : ""
              }`}
              style={{
                borderColor: config.color,
                backgroundColor: `${config.color}1A`,
                ...(isTarget ? { ["--tw-ring-color" as string]: `${config.color}66` } : {}),
              }}
            >
              <header
                className="flex min-h-[4.5rem] items-center justify-between gap-2 px-3 py-2 text-sm font-semibold"
                style={{ backgroundColor: config.color, color: config.textColor }}
              >
                <span className="leading-tight">{config.label}</span>
                <span
                  className="min-w-6 rounded-full px-2 py-0.5 text-center text-xs tabular-nums"
                  style={{ backgroundColor: `${config.textColor}26` }}
                >
                  {list.length}
                </span>
              </header>

              <div className="flex flex-1 flex-col gap-2 p-2">
                {list.length === 0 && (
                  <p className="py-6 text-center text-xs text-gray-500">Nenhum carro</p>
                )}
                {visible.map((event) => {
                  const canceled = status === "canceled";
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
                      className={`w-full cursor-grab select-none rounded-md border-l-4 bg-white px-2.5 py-2 text-left text-[13px] leading-snug shadow-sm transition-[transform,opacity] duration-100 [-webkit-touch-callout:none] hover:shadow active:scale-[0.98] ${
                        drag?.event.id === event.id ? "opacity-30" : ""
                      }`}
                      style={{ borderLeftColor: config.color }}
                    >
                      <EventTagBadges event={event} compact className="mb-1" />
                      <span className="block text-[11px] font-medium capitalize text-gray-500">
                        {format(event.start, "EEE dd/MM · HH:mm", { locale: ptBR })}
                      </span>
                      <span className={`block break-words font-medium text-gray-900 ${canceled ? "line-through" : ""}`}>
                        {event.title}
                      </span>
                      {(event.licensePlate || event.ticketNumber || event.deliveryTime || event.mechanic) && (
                        <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-gray-600">
                          {event.licensePlate && <span>{event.licensePlate}</span>}
                          {event.ticketNumber && <span>Ficha {event.ticketNumber}</span>}
                          {event.deliveryTime && <span>Entrega {event.deliveryTime}</span>}
                          {event.mechanic && <span>Mec. {event.mechanic}</span>}
                        </span>
                      )}
                    </button>
                  );
                })}
                {hidden > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleExpanded(status)}
                    aria-expanded={isExpanded}
                    className="rounded-md border border-dashed bg-white/70 px-2 py-2 text-sm font-medium hover:bg-white"
                    style={{ borderColor: config.color, color: config.accent }}
                  >
                    {isExpanded ? "Ver menos" : `Ver mais (${hidden})`}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 cursor-grabbing rounded-md px-2.5 py-2 text-left text-[13px] leading-snug shadow-xl ring-2 ring-white/70"
          style={{
            left: drag.x - drag.offsetX,
            top: drag.y - drag.offsetY,
            width: drag.width,
            backgroundColor: getEventColor(drag.target ?? drag.event.status),
            color: getEventTextColor(drag.target ?? drag.event.status),
            transform: "rotate(-1.5deg) scale(1.03)",
          }}
        >
          <span className="block text-[11px] font-semibold opacity-90">
            {drag.target ? STATUS_CONFIG[drag.target].label : format(drag.event.start, "HH:mm")}
          </span>
          {drag.event.title}
        </div>
      )}
    </div>
  );
}
