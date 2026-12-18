import { useState, useEffect } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { DateClickArg } from "@fullcalendar/interaction";
import type { EventClickArg } from "@fullcalendar/core";
import type { EventDropArg } from "@fullcalendar/core";
import ptBrLocale from "@fullcalendar/core/locales/pt-br";
import { Button } from "../components/ui/button";
import { 
  collection, 
  onSnapshot, 
  query, 
  getDoc, 
  doc, 
  Timestamp, 
  updateDoc,
  setDoc 
} from "firebase/firestore";
import { User } from "firebase/auth";
import { db, auth } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { json } from "@remix-run/node";
import { CalendarEvent } from "../types";
import EventFormModal from "../components/EventFormMotal";
import { EventDetailsModal } from "../components/EventDetailsModal";
import { StatusLegend } from "../components/StatusLegend";
import { EventStatus, getEventColor, getEventTextColor, normalizeStatus } from "../lib/event-status";
import { AgendaGrid } from "../components/AgendaGrid";
import { CalendarDays, ChevronLeft, ChevronRight, Columns3, Printer } from "lucide-react";
import { PrintTicketsDialog } from "../components/PrintTicketsDialog";
import { KanbanBoard } from "../components/KanbanBoard";
import { EventTagBadges } from "../components/EventTags";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  isSameDay,
  isSameMonth,
  isWeekend,
  endOfWeek,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";

type AgendaView = "month" | "week" | "day";
type AgendaMode = "agenda" | "board";

const VIEW_LABELS: Record<AgendaView, string> = {
  month: "Mês",
  week: "Semana",
  day: "Dia",
};

function toBusinessDay(date: Date, direction: 1 | -1 = 1) {
  let d = date;
  while (isWeekend(d)) d = addDays(d, direction);
  return d;
}

function weekDays(anchor: Date) {
  const monday = startOfWeek(anchor, { weekStartsOn: 1 });
  return Array.from({ length: 5 }, (_, i) => addDays(monday, i));
}

function viewTitle(view: AgendaView, anchor: Date) {
  if (view === "month") return format(anchor, "MMMM 'de' yyyy", { locale: ptBR });
  if (view === "day") return format(anchor, "EEEE, d 'de' MMMM", { locale: ptBR });
  const days = weekDays(anchor);
  const first = days[0];
  const last = days[days.length - 1];
  return first.getMonth() === last.getMonth()
    ? `${format(first, "d")} – ${format(last, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`
    : `${format(first, "d 'de' MMM", { locale: ptBR })} – ${format(last, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`;
}

/** O quadro mostra os carros do periodo escolhido: o dia, a semana ou o mes. */
function inPeriod(date: Date, view: AgendaView, anchor: Date) {
  if (view === "day") return isSameDay(date, anchor);
  if (view === "month") return isSameMonth(date, anchor);
  return date >= startOfWeek(anchor, { weekStartsOn: 1 }) && date <= endOfWeek(anchor, { weekStartsOn: 1 });
}

interface UserData {
  name: string;
  uid: string;
}

export async function loader() {
  return json({});
}

export default function Dashboard() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [eventToEdit, setEventToEdit] = useState<CalendarEvent | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [view, setView] = useState<AgendaView>("week");
  const [anchor, setAnchor] = useState<Date | null>(null);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [mode, setMode] = useState<AgendaMode>("agenda");

  // Data e visao inicial so no cliente, para nao divergir do HTML do servidor.
  useEffect(() => {
    const isPhone = window.innerWidth <= 768;
    setView(isPhone ? "day" : "week");
    setAnchor(toBusinessDay(new Date()));
  }, []);

  const navigate = (direction: 1 | -1) => {
    if (!anchor) return;
    if (view === "month") setAnchor(addMonths(anchor, direction));
    else if (view === "week") setAnchor(addWeeks(anchor, direction));
    else setAnchor(toBusinessDay(addDays(anchor, direction), direction));
  };

  const openNewAppointment = (date: Date) => {
    setSelectedDate(date);
    setIsModalOpen(true);
  };

  const openDetails = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setIsViewModalOpen(true);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!user) {
        window.location.href = "/";
        return;
      }

      try {
        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);

        if (!userDoc.exists()) {
          await setDoc(userDocRef, {
            name: user.displayName || user.email?.split('@')[0] || 'Usuário',
            email: user.email,
            createdAt: Timestamp.now()
          });
        }

        const fetchedUserDoc = await getDoc(userDocRef);
        if (fetchedUserDoc.exists()) {
          setUserData({
            uid: user.uid,
            name: fetchedUserDoc.data().name
          });
        }
      } catch (error) {
        console.error("Error fetching/creating user data:", error);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // So assina os eventos depois que o login estiver carregado; antes disso
    // o Firestore recusa a leitura (regra exige request.auth) e o listener morre.
    let unsubscribeEvents: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribeEvents?.();
      unsubscribeEvents = null;
      if (!user) return;

      const q = query(collection(db, "events"));
      unsubscribeEvents = onSnapshot(
        q,
        (querySnapshot) => {
          const eventsData = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              ...data,
              start: data.start.toDate(),
              end: data.end.toDate(),
            };
          }) as CalendarEvent[];
          setEvents(eventsData);
        },
        (error) => {
          console.error("Erro ao carregar agendamentos:", error);
        }
      );
    });

    return () => {
      unsubscribeEvents?.();
      unsubscribeAuth();
    };
  }, []);

  // No mes, tocar num dia abre a agenda daquele dia, onde da para ver e
  // adicionar varios agendamentos por horario.
  const handleDateClick = (arg: DateClickArg) => {
    setAnchor(toBusinessDay(arg.date));
    setView("day");
  };

  const handleEventClick = (info: EventClickArg) => {
    const event = events.find(event => event.id === info.event.id);
    setSelectedEvent(event || null);
    setIsViewModalOpen(true);
  };

  const handleEditEvent = (event: CalendarEvent) => {
    setEventToEdit(event);
    setIsEditModalOpen(true);
    setIsViewModalOpen(false);
  };

  // Quadro: troca o status ao soltar o cartao em outra raia.
  const changeStatus = async (event: CalendarEvent, status: EventStatus) => {
    try {
      await updateDoc(doc(db, "events", event.id), { status });
    } catch (error) {
      console.error("Erro ao trocar status:", error);
      alert("Não foi possível trocar o status. Tente de novo.");
    }
  };

  // Arrastar na grade de Semana/Dia: mantem a duracao original.
  const moveEvent = async (event: CalendarEvent, newStart: Date) => {
    const duration = event.end.getTime() - event.start.getTime() || 60 * 60 * 1000;
    const previous = events;
    setEvents((list) =>
      list.map((e) =>
        e.id === event.id ? { ...e, start: newStart, end: new Date(newStart.getTime() + duration) } : e
      )
    );
    try {
      await updateDoc(doc(db, "events", event.id), {
        start: Timestamp.fromDate(newStart),
        end: Timestamp.fromDate(new Date(newStart.getTime() + duration)),
      });
    } catch (error) {
      console.error("Erro ao mover agendamento:", error);
      setEvents(previous);
      alert("Não foi possível mudar o horário. Tente de novo.");
    }
  };

  const handleEventDrop = async (dropInfo: EventDropArg) => {
    try {
      const event = events.find(e => e.id === dropInfo.event.id);
      if (!event) return;

      const newStart = dropInfo.event.start;
      const newEnd = dropInfo.event.end;

      if (!newStart) {
        dropInfo.revert();
        return;
      }

      await updateDoc(doc(db, "events", event.id), {
        start: Timestamp.fromDate(newStart),
        end: Timestamp.fromDate(newEnd || new Date(newStart.getTime() + 60 * 60 * 1000))
      });
    } catch (error) {
      console.error("Erro ao mover evento:", error);
      dropInfo.revert();
    }
  };

  const handleLogout = () => {
    auth.signOut();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-gray-100">
      <nav className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <div className="flex-shrink-0 flex items-center">
                <img 
                  className="h-8 w-auto sm:h-10" 
                  src="/laps-logo.png" 
                  alt="LAPS" 
                />
                <h1 className="ml-3 text-xl font-semibold text-[#0047BB] hidden sm:block">
                  Agenda LAPS
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {userData && (
                <span className="text-sm text-gray-600 hidden sm:block">
                  Olá, {userData.name}
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintOpen(true)}
                aria-label="Imprimir fichas"
                className="gap-2"
              >
                <Printer className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Imprimir fichas</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                Sair
              </Button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 py-4 sm:py-8">
        <div className="bg-white rounded-lg shadow-lg">
          <div className="p-2 sm:p-6">
            <div className="mb-4 flex justify-center sm:justify-start">
              <div className="inline-flex rounded-lg bg-gray-100 p-1" role="group" aria-label="Modo de exibição">
                {(
                  [
                    ["agenda", "Agenda", CalendarDays],
                    ["board", "Quadro", Columns3],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMode(value)}
                    aria-pressed={mode === value}
                    className={`flex h-10 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors ${
                      mode === value ? "bg-white text-[#0047BB] shadow-sm" : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {mode === "agenda" && <StatusLegend />}
            {anchor && (
              <>
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="text-center text-xl font-semibold first-letter:uppercase text-gray-900 sm:text-left">
                    {viewTitle(view, anchor)}
                  </h2>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <div className="flex">
                      <button
                        type="button"
                        onClick={() => navigate(-1)}
                        aria-label="Anterior"
                        className="flex h-10 w-11 items-center justify-center rounded-l-md bg-[#2c3e50] text-white hover:bg-[#1e2b37] active:bg-[#1a252f]"
                      >
                        <ChevronLeft className="h-5 w-5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(1)}
                        aria-label="Próximo"
                        className="flex h-10 w-11 items-center justify-center rounded-r-md border-l border-white/15 bg-[#2c3e50] text-white hover:bg-[#1e2b37] active:bg-[#1a252f]"
                      >
                        <ChevronRight className="h-5 w-5" aria-hidden />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAnchor(toBusinessDay(new Date()))}
                      className="h-10 rounded-md bg-[#2c3e50] px-4 text-sm text-white hover:bg-[#1e2b37] active:bg-[#1a252f]"
                    >
                      Hoje
                    </button>
                    <div className="flex" role="group" aria-label="Visualização">
                      {(Object.keys(VIEW_LABELS) as AgendaView[]).map((v, i, all) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setView(v)}
                          aria-pressed={view === v}
                          className={`h-10 px-4 text-sm text-white ${i === 0 ? "rounded-l-md" : "border-l border-white/15"} ${
                            i === all.length - 1 ? "rounded-r-md" : ""
                          } ${view === v ? "bg-[#1a252f]" : "bg-[#2c3e50] hover:bg-[#1e2b37]"}`}
                        >
                          {VIEW_LABELS[v]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {mode === "board" ? (
                  <KanbanBoard
                    events={events.filter((event) => inPeriod(event.start, view, anchor))}
                    onSelect={openDetails}
                    onChangeStatus={changeStatus}
                  />
                ) : view === "month" ? (
                  <FullCalendar
                    key={format(anchor, "yyyy-MM")}
                    plugins={[dayGridPlugin, interactionPlugin]}
                    initialView="dayGridMonth"
                    initialDate={anchor}
                    headerToolbar={false}
                    locale={ptBrLocale}
                    weekends={false}
                    dateClick={handleDateClick}
                    events={events.map((event) => {
                      const color = getEventColor(event.status);
                      return {
                        ...event,
                        backgroundColor: color,
                        borderColor: color,
                        textColor: getEventTextColor(event.status),
                      };
                    })}
                    editable={true}
                    eventDrop={handleEventDrop}
                    eventClick={handleEventClick}
                    height="auto"
                    dayMaxEvents={false}
                    eventContent={(eventInfo) => (
                      <div className="flex min-w-0 flex-wrap items-center gap-1 px-1 text-xs">
                        <EventTagBadges event={eventInfo.event.extendedProps} compact />
                        <span
                          className={`truncate ${
                            normalizeStatus(eventInfo.event.extendedProps.status) === "canceled" ? "line-through" : ""
                          }`}
                        >
                          {eventInfo.event.title}
                        </span>
                      </div>
                    )}
                  />
                ) : (
                  <AgendaGrid
                    days={view === "week" ? weekDays(anchor) : [anchor]}
                    events={events}
                    onAdd={openNewAppointment}
                    onSelect={openDetails}
                    onMove={moveEvent}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </main>

      <EventFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        selectedDate={selectedDate}
        userData={userData}
      />

      <EventDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        selectedEvent={selectedEvent ? events.find((e) => e.id === selectedEvent.id) ?? selectedEvent : null}
        onEdit={handleEditEvent}
      />

      {anchor && (
        <PrintTicketsDialog
          isOpen={isPrintOpen}
          onClose={() => setIsPrintOpen(false)}
          events={events}
          initialDate={anchor}
        />
      )}

      <EventFormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        selectedDate={eventToEdit ? eventToEdit.start : null}
        userData={userData}
        eventToEdit={eventToEdit}
      />
    </div>
  );
}