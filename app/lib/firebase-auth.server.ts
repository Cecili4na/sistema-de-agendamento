import { createPublicKey, createVerify, type JsonWebKey } from "node:crypto";

/**
 * Confere no servidor o token de login do Firebase (ID token) enviado pela agenda,
 * sem precisar de conta de servico: as chaves publicas do Google bastam.
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
 */
const PROJECT_ID = "agedalaps";
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let keysCache: { keys: Map<string, JsonWebKey>; expiresAt: number } | null = null;

async function publicKeys(): Promise<Map<string, JsonWebKey>> {
  if (keysCache && keysCache.expiresAt > Date.now()) return keysCache.keys;
  const response = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Chaves do Google indisponíveis (${response.status})`);
  const body = (await response.json()) as { keys: Array<JsonWebKey & { kid: string }> };
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  keysCache = {
    keys: new Map(body.keys.map((key) => [key.kid, key])),
    expiresAt: Date.now() + maxAge * 1000,
  };
  return keysCache.keys;
}

function decodePart<T>(part: string): T {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as T;
}

/** Devolve o uid do usuario logado, ou null se o token for invalido ou vencido. */
export async function verifyFirebaseIdToken(token: string): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = decodePart<{ alg?: string; kid?: string }>(parts[0]);
    const payload = decodePart<{ aud?: string; iss?: string; sub?: string; exp?: number; iat?: number }>(parts[1]);
    if (header.alg !== "RS256" || !header.kid) return null;

    const jwk = (await publicKeys()).get(header.kid);
    if (!jwk) return null;
    const signatureOk = createVerify("RSA-SHA256")
      .update(`${parts[0]}.${parts[1]}`)
      .verify(createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"));
    if (!signatureOk) return null;

    const now = Math.floor(Date.now() / 1000);
    if (payload.aud !== PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) return null;
    if (!payload.sub || !payload.exp || payload.exp <= now) return null;
    if (payload.iat && payload.iat > now + 300) return null;
    return payload.sub;
  } catch {
    return null;
  }
}
