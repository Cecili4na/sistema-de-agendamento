import { useEffect, useMemo, useState } from "react";
import { format, isSameDay } from "date-fns";
import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import type { CalendarEvent } from "../types";
import { getEventColor, normalizeStatus } from "../lib/event-status";
import { printTickets } from "../lib/print-tickets";

interface PrintTicketsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  events: CalendarEvent[];
  initialDate: Date;
}

/** Escolhe os agendamentos de um dia e imprime as fichas, duas por folha deitada. */
export function PrintTicketsDialog({ isOpen, onClose, events, initialDate }: PrintTicketsDialogProps) {
  const [day, setDay] = useState(() => format(initialDate, "yyyy-MM-dd"));
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const dayEvents = useMemo(() => {
    const date = new Date(`${day}T00:00`);
    if (Number.isNaN(date.getTime())) return [];
    return events
      .filter((event) => isSameDay(event.start, date))
      .sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [events, day]);

  // Ao abrir, volta para o dia que está na agenda.
  useEffect(() => {
    if (isOpen) setDay(format(initialDate, "yyyy-MM-dd"));
  }, [isOpen, initialDate]);

  // Começa sem nenhuma marcada; ao trocar de dia ou reabrir, desmarca tudo de novo.
  useEffect(() => {
    setSelected(new Set());
  }, [day, isOpen]);

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const chosen = dayEvents.filter((e) => selected.has(e.id));
  const sheets = Math.ceil(chosen.length / 2);

  const handlePrint = () => {
    printTickets(chosen);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl bg-white sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Imprimir fichas</DialogTitle>
        </DialogHeader>

        {/* So o meio rola: o titulo e os botoes de imprimir e voltar ficam sempre visiveis. */}
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1">
          <p className="text-sm text-gray-600">
            Cada ficha ocupa meia folha deitada: cabem duas por folha. Na impressora, deixe a orientação em paisagem.
          </p>

          <div>
            <label htmlFor="print-day" className="mb-1 block text-sm font-medium">
              Dia
            </label>
            <input
              id="print-day"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className="flex h-11 w-full rounded-lg border border-input bg-background px-3 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0047BB]"
            />
          </div>

          {dayEvents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">
              Nenhum agendamento neste dia.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600">
                  {chosen.length} de {dayEvents.length} marcadas
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="font-medium text-[#0047BB] hover:underline"
                    onClick={() => setSelected(new Set(dayEvents.map((e) => e.id)))}
                  >
                    Marcar todas
                  </button>
                  <button
                    type="button"
                    className="font-medium text-[#0047BB] hover:underline"
                    onClick={() => setSelected(new Set())}
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <ul className="divide-y rounded-lg border">
                {dayEvents.map((event) => {
                  const canceled = normalizeStatus(event.status) === "canceled";
                  return (
                    <li key={event.id}>
                      <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50">
                        <input
                          type="checkbox"
                          checked={selected.has(event.id)}
                          onChange={() => toggle(event.id)}
                          className="h-5 w-5 shrink-0 accent-[#0047BB]"
                        />
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: getEventColor(event.status) }}
                          aria-hidden
                        />
                        <span className="w-12 shrink-0 text-sm tabular-nums text-gray-500">
                          {format(event.start, "HH:mm")}
                        </span>
                        <span className={`min-w-0 flex-1 text-sm ${canceled ? "text-gray-400 line-through" : ""}`}>
                          {event.title}
                          {event.ticketNumber && <span className="ml-2 text-gray-500">Ficha {event.ticketNumber}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t pt-4">
          <Button
            type="button"
            onClick={handlePrint}
            disabled={chosen.length === 0}
            className="flex-1 rounded-full bg-blue-600 hover:bg-blue-700"
          >
            <Printer className="mr-2 h-4 w-4" aria-hidden />
            {chosen.length === 0
              ? "Imprimir"
              : `Imprimir ${chosen.length} ${chosen.length === 1 ? "ficha" : "fichas"} (${sheets} ${sheets === 1 ? "folha" : "folhas"})`}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} className="rounded-full">
            Voltar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
