import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../components/ui/dialog";
import { Button } from "../components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../components/ui/alert-dialog";
import { CalendarEvent } from "../types";
import { useState } from "react";
import { Printer, Edit, Trash2 } from "lucide-react";
import { EVENT_TAGS, type EventTagField } from "./EventTags";
import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import {
  EventStatus,
  STATUS_CONFIG,
  STATUS_ORDER,
  getEventColor,
  getStatusAccent,
  getStatusLabel,
  normalizeStatus,
} from "../lib/event-status";
import { cn } from "../lib/utils";
import { printTickets } from "../lib/print-tickets";

interface EventDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedEvent: CalendarEvent | null;
  onEdit?: (event: CalendarEvent) => void;
}

export function EventDetailsModal({ isOpen, onClose, selectedEvent, onEdit }: EventDetailsModalProps) {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isRemoveDialogOpen, setIsRemoveDialogOpen] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const currentStatus = normalizeStatus(selectedEvent?.status);

  const handleStatusChange = async (status: EventStatus) => {
    if (!selectedEvent || status === currentStatus) return;

    setIsUpdatingStatus(true);
    try {
      await updateDoc(doc(db, "events", selectedEvent.id), { status });
    } catch (error) {
      console.error("Erro ao atualizar status:", error);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleToggleTag = async (field: EventTagField) => {
    if (!selectedEvent) return;
    setIsUpdatingStatus(true);
    try {
      await updateDoc(doc(db, "events", selectedEvent.id), {
        [field]: !selectedEvent[field],
      });
    } catch (error) {
      console.error("Erro ao atualizar etiqueta:", error);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleRemoveEvent = async () => {
    if (!selectedEvent) return;
    setIsRemoving(true);
    try {
      await deleteDoc(doc(db, "events", selectedEvent.id));
      setIsRemoveDialogOpen(false);
      onClose();
    } catch (error) {
      console.error("Erro ao excluir agendamento:", error);
      alert("Não foi possível excluir o agendamento. Tente de novo.");
    } finally {
      setIsRemoving(false);
    }
  };

  const handleCancelEvent = async () => {
    if (!selectedEvent) return;
    try {
      await updateDoc(doc(db, "events", selectedEvent.id), {
        status: "canceled"
      });
      onClose();
      setIsDeleteDialogOpen(false);
    } catch (error) {
      console.error("Erro ao cancelar evento:", error);
    }
  };

  const handlePrint = () => {
    if (!selectedEvent) return;
    printTickets([selectedEvent]);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="bg-white rounded-2xl sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes do Agendamento</DialogTitle>
          </DialogHeader>
          
          {selectedEvent && (
            <div className="space-y-4">
              <div
                className="rounded-lg border p-3"
                style={{
                  backgroundColor: `${getEventColor(selectedEvent.status)}15`,
                  borderColor: getEventColor(selectedEvent.status),
                }}
              >
                <h3 className="text-sm font-medium text-gray-500">Status atual</h3>
                <p
                  className="mt-1 font-semibold"
                  style={{ color: getStatusAccent(selectedEvent.status) }}
                >
                  {getStatusLabel(selectedEvent.status)}
                </p>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium text-gray-500">Alterar cor / status</h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {STATUS_ORDER.map((status) => {
                    const config = STATUS_CONFIG[status];
                    const isActive = currentStatus === status;

                    return (
                      <button
                        key={status}
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={() => handleStatusChange(status)}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-left text-sm font-medium transition-opacity disabled:opacity-50",
                          isActive ? "ring-2 ring-offset-2" : "opacity-90 hover:opacity-100"
                        )}
                        style={{
                          backgroundColor: config.color,
                          borderColor: config.color,
                          color: config.textColor,
                          ...(isActive ? { ringColor: config.color } : {}),
                        }}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full bg-white/30"
                          aria-hidden
                        />
                        {config.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium text-gray-500">
                  Etiquetas (toque para marcar ou desmarcar)
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {EVENT_TAGS.map(({ field, label, Icon }) => (
                    <button
                      key={field}
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleToggleTag(field)}
                      aria-pressed={!!selectedEvent[field]}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg border-2 px-3 py-2 text-left text-sm font-medium transition-colors disabled:opacity-50",
                        selectedEvent[field]
                          ? "border-gray-900 bg-gray-900 text-white"
                          : "border-dashed border-gray-300 text-gray-600 hover:border-gray-400"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-medium text-gray-500">Título</h3>
                <p className="mt-1">{selectedEvent.title}</p>
              </div>

              {selectedEvent.clientName && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Cliente</h3>
                  <p className="mt-1">{selectedEvent.clientName}</p>
                </div>
              )}

              {selectedEvent.carModel && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Modelo do Carro</h3>
                  <p className="mt-1">{selectedEvent.carModel}</p>
                </div>
              )}

              {selectedEvent.licensePlate && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Placa</h3>
                  <p className="mt-1">{selectedEvent.licensePlate}</p>
                </div>
              )}

              {selectedEvent.phone && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Telefone</h3>
                  <p className="mt-1">{selectedEvent.phone}</p>
                </div>
              )}

              {selectedEvent.cpf && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">CPF</h3>
                  <p className="mt-1">{selectedEvent.cpf}</p>
                </div>
              )}

              {selectedEvent.ticketNumber && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Nº da ficha</h3>
                  <p className="mt-1">{selectedEvent.ticketNumber}</p>
                </div>
              )}

              {selectedEvent.deliveryTime && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Horário de entrega</h3>
                  <p className="mt-1">{selectedEvent.deliveryTime}</p>
                </div>
              )}

              {selectedEvent.mechanic && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Mecânico</h3>
                  <p className="mt-1">{selectedEvent.mechanic}</p>
                </div>
              )}

              {selectedEvent.km && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Quilometragem</h3>
                  <p className="mt-1">{selectedEvent.km}</p>
                </div>
              )}

              {selectedEvent.serviceType && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Tipo de Serviço</h3>
                  <p className="mt-1">{selectedEvent.serviceType}</p>
                </div>
              )}

              {selectedEvent.services && selectedEvent.services.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Serviços</h3>
                  <ul className="mt-1 list-disc pl-5">
                    {selectedEvent.services.map((service, index) => (
                      <li key={index}>{service.name}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedEvent.observations && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Observações</h3>
                  <p className="mt-1">{selectedEvent.observations}</p>
                </div>
              )}

              <div>
                <h3 className="text-sm font-medium text-gray-500">Criado por</h3>
                <p className="mt-1">{selectedEvent.createdBy.name}</p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-gray-500">Data e Hora</h3>
                <p className="mt-1">
                  {selectedEvent.start.toLocaleDateString('pt-BR', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>

              {currentStatus === "canceled" && (
                <div className="rounded-lg border border-pink-200 bg-pink-50 p-3">
                  <p className="font-medium text-pink-700">Este agendamento foi cancelado</p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex flex-col gap-3 mt-4 sm:flex-col sm:space-x-0">
            <div className="flex w-full justify-between">
              {selectedEvent && currentStatus !== "canceled" ? (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setIsDeleteDialogOpen(true)}
                  className="rounded-full"
                >
                  Cancelar Agendamento
                </Button>
              ) : selectedEvent && currentStatus === "canceled" ? (
                <Button
                  type="button"
                  variant="default"
                  onClick={() => handleStatusChange("scheduled")}
                  className="rounded-full bg-green-600 hover:bg-green-700"
                >
                  Reativar Agendamento
                </Button>
              ) : (
                <div />
              )}
              {selectedEvent && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsRemoveDialogOpen(true)}
                  className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Excluir
                </Button>
              )}
            </div>
            
            <div className="flex justify-evenly w-full gap-3">
              <Button
                type="button"
                variant="default"
                onClick={() => onEdit && onEdit(selectedEvent!)}
                className="rounded-full bg-blue-600 hover:bg-blue-700 flex-1"
              >
                <Edit className="w-4 h-4 mr-2" />
                Editar
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handlePrint}
                className="rounded-full flex-1"
              >
                <Printer className="w-4 h-4 mr-2" />
                Imprimir
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja cancelar este agendamento?</AlertDialogTitle>
            <AlertDialogDescription>
              O agendamento ficará marcado como cancelado e aparecerá em rosa e riscado no calendário. Você também pode alterar o status pelos botões de cor acima.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Voltar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleCancelEvent} 
              className="bg-red-400 hover:bg-red-400 rounded-full"
            >
              Confirmar Cancelamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isRemoveDialogOpen} onOpenChange={setIsRemoveDialogOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este agendamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedEvent?.title ? `"${selectedEvent.title}" ` : "O agendamento "}
              será apagado de vez e sai da agenda. Não dá para desfazer. Se for só uma desistência, use "Cancelar Agendamento" para manter o registro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleRemoveEvent();
              }}
              disabled={isRemoving}
              className="bg-red-600 hover:bg-red-700 rounded-full"
            >
              {isRemoving ? "Excluindo..." : "Excluir de vez"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
