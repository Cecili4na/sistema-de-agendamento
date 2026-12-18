import { Timestamp } from "firebase/firestore";

export interface EventFormData {
  title: string;
  clientName?: string | null;
  carModel?: string | null;
  licensePlate?: string | null;
  phone?: string | null;
  cpf?: string | null;
  serviceType?: string | null;
  services?: Array<{
    name: string;
  }>;
  observations?: string | null;
  start: Timestamp;
  end: Timestamp;
  createdBy: {
    uid: string;
    name: string;
  };
}

/** Cliente e carro da ultima visita no Softcom, buscados pela placa. */
export interface SoftcomClient {
  plate: string;
  clientName: string | null;
  phone: string | null;
  cpf: string | null;
  carModel: string | null;
  lastKm: number | null;
  lastVisit: { saleCode: number; date: string } | null;
}

export interface CalendarEvent extends Omit<EventFormData, 'start' | 'end'> {
  id: string;
  start: Date;
  end: Date;
  km?: string | null;
  ticketNumber?: string | null;
  deliveryTime?: string | null;
  awaitingParts?: boolean;
  carWash?: boolean;
  alignment?: boolean;
  thirdPartyService?: boolean;
  mechanic?: string | null;
  status?: "confirmed" | "canceled" | "pending" | "scheduled" | "in_progress" | "awaiting_delivery" | "awaiting_payment" | "completed";
  createdAt: Date;
}