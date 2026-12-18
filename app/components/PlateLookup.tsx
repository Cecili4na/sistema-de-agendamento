import { useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { auth } from "../lib/firebase";
import { Input } from "./ui/input";
import type { SoftcomClient } from "../types";

const PLATE_RE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

function cleanPlate(value: string) {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

function formatDate(isoDay: string) {
  const [y, m, d] = isoDay.split("-");
  return `${d}/${m}/${y}`;
}

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "found"; text: string }
  | { kind: "info"; text: string }
  | { kind: "error"; text: string };

interface PlateLookupProps {
  defaultValue: string;
  /** Preenche o formulario e devolve os nomes dos campos que foram preenchidos. */
  onFound: (client: SoftcomClient) => string[];
}

/**
 * Campo da placa com busca no Softcom: ao completar uma placa valida (ou tocar em Buscar),
 * consulta o cliente e o carro da ultima visita e preenche os campos que estiverem vazios.
 */
export function PlateLookup({ defaultValue, onFound }: PlateLookupProps) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const lastSearched = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const search = async () => {
    const plate = cleanPlate(inputRef.current?.value ?? "");
    if (!PLATE_RE.test(plate)) {
      setStatus({ kind: "error", text: "Digite a placa completa, como ABC1234 ou ABC1D23." });
      return;
    }
    lastSearched.current = plate;
    setStatus({ kind: "loading" });

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setStatus({ kind: "error", text: "Faça login de novo para buscar no Softcom." });
        return;
      }
      const response = await fetch(`/api/cliente-por-placa?placa=${encodeURIComponent(plate)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await response.json()) as { found?: boolean; client?: SoftcomClient | null; error?: string };
      if (lastSearched.current !== plate) return; // a placa mudou enquanto buscava
      if (!response.ok) {
        setStatus({ kind: "error", text: body.error ?? "Não foi possível consultar o Softcom." });
        return;
      }
      if (!body.found || !body.client) {
        setStatus({ kind: "info", text: "Placa não encontrada no Softcom. Preencha os dados à mão." });
        return;
      }

      const client = body.client;
      const filled = onFound(client);
      const visit = client.lastVisit
        ? `Última visita em ${formatDate(client.lastVisit.date)} (OS ${client.lastVisit.saleCode})` +
          (client.lastKm ? `, com ${client.lastKm.toLocaleString("pt-BR")} km` : "") +
          "."
        : "";
      const what = filled.length
        ? ` Preenchido: ${filled.join(", ")}.`
        : " Os campos já estavam preenchidos e não foram trocados.";
      setStatus({ kind: "found", text: `${visit}${what}` });
    } catch {
      if (lastSearched.current === plate) {
        setStatus({ kind: "error", text: "Não foi possível consultar o Softcom. Verifique a internet e tente de novo." });
      }
    }
  };

  return (
    <div>
      <label htmlFor="licensePlate" className="mb-1 block text-sm font-medium">
        Placa
      </label>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id="licensePlate"
          name="licensePlate"
          defaultValue={defaultValue}
          autoComplete="off"
          spellCheck={false}
          className="w-full"
          onChange={(e) => {
            const plate = cleanPlate(e.target.value);
            if (status.kind !== "idle" && status.kind !== "loading") setStatus({ kind: "idle" });
            // Placa completa: busca sozinha, uma vez por placa.
            if (PLATE_RE.test(plate) && plate !== lastSearched.current) void search();
          }}
          onKeyDown={(e) => {
            // Enter busca em vez de salvar o agendamento.
            if (e.key === "Enter") {
              e.preventDefault();
              void search();
            }
          }}
        />
        <button
          type="button"
          onClick={() => void search()}
          disabled={status.kind === "loading"}
          className="flex h-11 shrink-0 items-center gap-2 rounded-lg border border-[#0047BB] px-3 text-sm font-medium text-[#0047BB] hover:bg-blue-50 active:bg-blue-100 disabled:opacity-60"
        >
          {status.kind === "loading" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Search className="h-4 w-4" aria-hidden />
          )}
          Buscar no Softcom
        </button>
      </div>
      <p
        role="status"
        className={`mt-1 min-h-[1.25rem] text-sm ${
          status.kind === "error"
            ? "text-red-600"
            : status.kind === "found"
              ? "text-green-700"
              : "text-gray-500"
        }`}
      >
        {status.kind === "loading"
          ? "Buscando no Softcom..."
          : status.kind === "idle"
            ? "Digite a placa para puxar os dados do cliente."
            : status.text}
      </p>
    </div>
  );
}
