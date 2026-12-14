import crypto from "crypto";
import { cookies } from "next/headers";

// Acesso ao app do louvor (/louvor).
// A senha NÃO fica no código (o repositório é público): vem da variável de ambiente LOUVOR_SENHA,
// definida na Netlify e, para testar no computador, em .env.local.
// LOUVOR_SEGREDO (opcional, recomendado) assina o cookie de sessão. Trocar a senha ou o segredo
// derruba todas as sessões abertas.

export const LOUVOR_COOKIE = "louvor_sessao";
export const LOUVOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 dias: entra uma vez e esquece

function sha256(value: string) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function signingKey() {
  const senha = process.env.LOUVOR_SENHA ?? "";
  return process.env.LOUVOR_SEGREDO || `louvor:${senha}`;
}

export function louvorConfigurado() {
  return Boolean(process.env.LOUVOR_SENHA);
}

export function senhaConfere(tentativa: string) {
  const senha = process.env.LOUVOR_SENHA;
  if (!senha || typeof tentativa !== "string" || tentativa.length > 200) return false;
  return crypto.timingSafeEqual(sha256(tentativa.trim().toLowerCase()), sha256(senha.trim().toLowerCase()));
}

export function tokenDeSessao() {
  return crypto.createHmac("sha256", signingKey()).update("louvor-sessao-v1").digest("base64url");
}

export function tokenValido(token: string | undefined) {
  if (!token || !louvorConfigurado()) return false;
  const esperado = Buffer.from(tokenDeSessao());
  const recebido = Buffer.from(token);
  return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
}

export async function louvorAutenticado() {
  const store = await cookies();
  return tokenValido(store.get(LOUVOR_COOKIE)?.value);
}
