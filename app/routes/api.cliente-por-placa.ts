import { json, type LoaderFunctionArgs } from "@remix-run/node";
import { verifyFirebaseIdToken } from "../lib/firebase-auth.server";
import { findClientByPlate, normalizePlate } from "../lib/softcom.server";

/**
 * GET /api/cliente-por-placa?placa=ABC1D23
 * So para quem esta logado na agenda (token do Firebase no cabecalho Authorization).
 * Le o Softcom e devolve o cliente e o carro da ultima visita com essa placa.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const headers = { "Cache-Control": "no-store" };
  const token = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  const uid = token ? await verifyFirebaseIdToken(token) : null;
  if (!uid) return json({ error: "Faça login de novo para buscar no Softcom." }, { status: 401, headers });

  const plate = normalizePlate(new URL(request.url).searchParams.get("placa") ?? "");
  if (!plate) return json({ error: "Placa inválida. Use o formato ABC1234 ou ABC1D23." }, { status: 400, headers });

  try {
    const client = await findClientByPlate(plate);
    return json({ found: client != null, client }, { headers });
  } catch (error) {
    console.error("[cliente-por-placa] falha no Softcom", { plate, error: String(error) });
    return json({ error: "Não foi possível consultar o Softcom agora. Tente de novo." }, { status: 502, headers });
  }
}
