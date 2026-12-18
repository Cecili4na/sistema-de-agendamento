import type { SoftcomClient } from "../types";

/**
 * Consulta ao Softcom (SQL Server da loja), so leitura, a partir do servidor.
 * A chave fica no servidor (variavel SOFTCOM_SQL_API_KEY) e nunca vai para o navegador.
 * Usa o proxy da Vercel em Sao Paulo, o mesmo do appBuscaLaps: o tunel do Softcom
 * nao responde de forma confiavel a chamadas vindas de fora do Brasil.
 */
const DEFAULT_SQL_URL = "https://softcom-proxy-vercel.vercel.app/run_sql";
const TRANSIENT_STATUS = new Set([502, 503, 504, 522, 524]);
const MAX_ATTEMPTS = 3;

/** Placa sem espaco nem hifen, maiuscula. Aceita a antiga (ABC1234) e a Mercosul (ABC1D23). */
export function normalizePlate(value: string): string | null {
  const plate = value.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate) ? plate : null;
}

async function runSql<T>(sql: string): Promise<T[]> {
  const key = process.env.SOFTCOM_SQL_API_KEY?.trim();
  if (!key) throw new Error("SOFTCOM_SQL_API_KEY não configurada no servidor.");
  const url = process.env.SOFTCOM_SQL_URL?.trim() || DEFAULT_SQL_URL;

  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify({ sql }),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) {
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("Resposta inesperada do Softcom.");
      return data as T[];
    }
    if (!TRANSIENT_STATUS.has(response.status) || attempt >= MAX_ATTEMPTS) {
      throw new Error(`Softcom respondeu ${response.status}`);
    }
    await new Promise((done) => setTimeout(done, attempt * 400));
  }
}


type Row = {
  CodigoVenda: number;
  DataVenda: string | null;
  Marca: string | null;
  Modelo: string | null;
  Km: number | null;
  Nome: string | null;
  Telefone: string | null;
  Documento: string | null;
};

function formatCpf(value: string | null): string | null {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (digits.length === 14) return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return null;
}

function carName(brand: string | null, model: string | null): string | null {
  const m = model?.trim();
  if (!m) return null;
  const b = brand?.trim();
  return b && !m.toUpperCase().startsWith(b.toUpperCase()) ? `${b} ${m}` : m;
}

/** Cliente e carro da venda mais recente (nao cancelada) com essa placa. */
export async function findClientByPlate(plate: string): Promise<SoftcomClient | null> {
  // A placa ja foi validada por normalizePlate: so letras e numeros, sem risco de injecao.
  const rows = await runSql<Row>(`
SELECT TOP 1
  v.[Código da Venda]                                   AS CodigoVenda,
  CONVERT(varchar(10), v.[Data da Venda], 23)           AS DataVenda,
  LTRIM(RTRIM(v.Veiculo_Marca))                          AS Marca,
  LTRIM(RTRIM(v.Veiculo_Modelo))                         AS Modelo,
  v.Veiculo_Km                                           AS Km,
  LTRIM(RTRIM(c.[Nome do Cliente]))                      AS Nome,
  COALESCE(NULLIF(LTRIM(RTRIM(c.[Fone Resid])), ''), NULLIF(LTRIM(RTRIM(c.fonecob)), '')) AS Telefone,
  LTRIM(RTRIM(c.CGC))                                    AS Documento
FROM [Cadastro de Vendas] v
LEFT JOIN [Cadastro de Clientes] c ON c.[Código do Cliente] = v.[Nome do Cliente]
WHERE v.Cancelado = 0
  AND REPLACE(REPLACE(UPPER(LTRIM(RTRIM(COALESCE(v.Veiculo_Placa, '')))), ' ', ''), '-', '') = N'${plate}'
ORDER BY v.[Data da Venda] DESC, v.[Código da Venda] DESC`);

  const row = rows[0];
  if (!row) return null;
  const name = row.Nome?.trim();
  return {
    plate,
    clientName: name && name.toUpperCase() !== "CONSUMIDOR" ? name : null,
    phone: row.Telefone?.trim() || null,
    cpf: formatCpf(row.Documento),
    carModel: carName(row.Marca, row.Modelo),
    lastKm: row.Km && row.Km > 0 ? row.Km : null,
    lastVisit: row.DataVenda ? { saleCode: row.CodigoVenda, date: row.DataVenda } : null,
  };
}
