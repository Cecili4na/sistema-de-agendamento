import type { CalendarEvent } from "../types";

/**
 * Fichas de atendimento para imprimir: a folha vai deitada (paisagem) e cada ficha ocupa
 * metade dela, então cabem duas por folha. Uma ficha sozinha fica na metade esquerda.
 * O tamanho do papel (ofício ou A4) vem da impressora; a ficha se ajusta à altura.
 */

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function field(label: string, value: unknown, wide = false): string {
  return `<div class="field${wide ? " wide" : ""}"><strong>${label}:</strong> ${escapeHtml(value)}</div>`;
}

function ticketHtml(event: CalendarEvent): string {
  const services = (event.services ?? []).filter((s) => s.name?.trim());
  const servicesBlock = services.length
    ? `<div class="box">
        <h3>Serviços</h3>
        <ul>${services.map((s) => `<li>${escapeHtml(s.name)}</li>`).join("")}</ul>
      </div>`
    : "";

  const lines = Array.from({ length: 40 }, () => '<div class="line"></div>').join("");

  return `
    <section class="ticket">
      <div class="box header">
        <div class="title-row">
          <img src="/laps-logo.png" alt="LAPS" />
          <h1>FICHA DE ATENDIMENTO</h1>
        </div>
        <div class="date-row">
          <strong>Data: ____/____/________</strong>
          <strong>Hora: ____:____</strong>
        </div>
      </div>

      <div class="box fields">
        ${field("Cliente", event.clientName, true)}
        ${field("Carro", event.carModel)}
        ${field("Placa", event.licensePlate)}
        ${field("Telefone", event.phone)}
        ${field("CPF", event.cpf)}
        ${field("Km", event.km)}
        ${field("Nº da ficha", event.ticketNumber)}
        ${field("Entrega", event.deliveryTime)}
        ${field("Mecânico", event.mechanic)}
      </div>

      ${servicesBlock}

      <div class="box">
        <h3>Observações</h3>
        <p>${escapeHtml(event.observations || "Nenhuma observação adicional.")}</p>
      </div>

      <div class="box extra">
        <h3>Informações adicionais</h3>
        <div class="lines">${lines}</div>
      </div>
    </section>`;
}

const STYLES = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  @page { size: landscape; margin: 7mm; }
  html, body { font-family: Arial, sans-serif; font-size: 10.5px; line-height: 1.3; color: #000; }
  .sheet {
    display: flex;
    height: 100vh;
    overflow: hidden;
    break-after: page;
    page-break-after: always;
  }
  .sheet:last-child { break-after: auto; page-break-after: auto; }
  .half { width: 50%; height: 100%; display: flex; }
  .half:first-child { padding-right: 6mm; border-right: 1px dashed #999; }
  .half:last-child { padding-left: 6mm; }
  .ticket { display: flex; flex-direction: column; gap: 2.5mm; width: 100%; height: 100%; }
  .box { border: 1px solid #000; padding: 2mm 2.5mm; }
  .box h3 { font-size: 11px; margin-bottom: 1mm; }
  .box ul { padding-left: 5mm; }
  .box p { white-space: pre-wrap; overflow-wrap: anywhere; }
  .title-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2mm; }
  .title-row img { height: 11mm; max-width: 28mm; object-fit: contain; }
  .title-row h1 { font-size: 14px; text-align: right; }
  .date-row { display: flex; justify-content: space-between; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2mm 4mm; }
  .field { overflow-wrap: anywhere; }
  .field.wide { grid-column: 1 / -1; }
  .extra { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .lines { flex: 1; min-height: 0; overflow: hidden; }
  .line { height: 6.5mm; border-bottom: 1px solid #bbb; }
`;

export function ticketsDocument(events: CalendarEvent[]): string {
  const sheets: string[] = [];
  for (let i = 0; i < events.length; i += 2) {
    const left = ticketHtml(events[i]);
    const right = events[i + 1] ? ticketHtml(events[i + 1]) : "";
    sheets.push(`<div class="sheet"><div class="half">${left}</div><div class="half">${right}</div></div>`);
  }
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <base href="${escapeHtml(window.location.origin)}/" />
  <title>Fichas de atendimento</title>
  <style>${STYLES}</style>
</head>
<body>${sheets.join("")}</body>
</html>`;
}

/** Abre a impressão das fichas, duas por folha deitada. */
export function printTickets(events: CalendarEvent[]): void {
  if (events.length === 0) return;

  const printWindow = window.open("", "_blank", "width=1000,height=700");
  if (!printWindow) {
    alert("Por favor, habilite pop-ups para imprimir");
    return;
  }

  printWindow.document.open();
  printWindow.document.write(ticketsDocument(events));
  printWindow.document.close();

  // Espera o logo carregar para ele não sair em branco na folha.
  const images = Array.from(printWindow.document.images);
  Promise.all(
    images.map((img) =>
      img.complete ? Promise.resolve() : new Promise<void>((done) => {
        img.onload = () => done();
        img.onerror = () => done();
      })
    )
  ).then(() => {
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  });
}
