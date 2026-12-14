export type EventStatus =
  | "scheduled"
  | "canceled"
  | "in_progress"
  | "awaiting_delivery"
  | "awaiting_payment"
  | "completed";

/**
 * color: fundo do cartao/botao.
 * textColor: texto em cima desse fundo (amarelo pede texto escuro).
 * accent: cor do status escrito em fundo claro (amarelo puro some no branco).
 */
export const STATUS_CONFIG: Record<
  EventStatus,
  { label: string; color: string; textColor: string; accent: string; description: string }
> = {
  scheduled: {
    label: "Agendado",
    color: "#0047BB",
    textColor: "#ffffff",
    accent: "#0047BB",
    description: "Agendamento confirmado",
  },
  canceled: {
    label: "Cancelado",
    color: "#F9A8D4",
    textColor: "#831843",
    accent: "#BE185D",
    description: "Agendamento cancelado",
  },
  in_progress: {
    label: "Em execução",
    color: "#F97316",
    textColor: "#ffffff",
    accent: "#EA580C",
    description: "Serviço em andamento",
  },
  awaiting_delivery: {
    label: "Aguardando entrega",
    color: "#FACC15",
    textColor: "#422006",
    accent: "#A16207",
    description: "Serviço pronto, aguardando o cliente buscar",
  },
  awaiting_payment: {
    label: "Entregue, aguardando pagamento",
    color: "#DC2626",
    textColor: "#ffffff",
    accent: "#DC2626",
    description: "Veículo entregue, falta o cliente pagar",
  },
  completed: {
    label: "Finalizado / Entregue",
    color: "#16A34A",
    textColor: "#ffffff",
    accent: "#16A34A",
    description: "Serviço concluído ou veículo entregue",
  },
};

export const STATUS_ORDER: EventStatus[] = [
  "scheduled",
  "in_progress",
  "awaiting_delivery",
  "canceled",
  "completed",
  "awaiting_payment",
];

export function normalizeStatus(status?: string): EventStatus {
  if (status === "canceled") return "canceled";
  if (status === "in_progress") return "in_progress";
  if (status === "awaiting_delivery") return "awaiting_delivery";
  if (status === "awaiting_payment") return "awaiting_payment";
  if (status === "completed") return "completed";
  return "scheduled";
}

export function getEventColor(status?: string): string {
  return STATUS_CONFIG[normalizeStatus(status)].color;
}

export function getEventTextColor(status?: string): string {
  return STATUS_CONFIG[normalizeStatus(status)].textColor;
}

export function getStatusAccent(status?: string): string {
  return STATUS_CONFIG[normalizeStatus(status)].accent;
}

export function getStatusLabel(status?: string): string {
  return STATUS_CONFIG[normalizeStatus(status)].label;
}
