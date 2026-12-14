import { NextResponse } from "next/server";
import { LOUVOR_COOKIE, LOUVOR_COOKIE_MAX_AGE, louvorConfigurado, senhaConfere, tokenDeSessao } from "@/lib/louvor/auth";

export async function POST(request: Request) {
  if (!louvorConfigurado()) {
    return NextResponse.json({ ok: false, erro: "nao-configurado" }, { status: 503 });
  }
  let senha = "";
  try {
    const body = await request.json();
    senha = typeof body?.senha === "string" ? body.senha : "";
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!senhaConfere(senha)) {
    // Pequena espera para atrapalhar quem tenta adivinhar a senha em sequência.
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LOUVOR_COOKIE, tokenDeSessao(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: LOUVOR_COOKIE_MAX_AGE,
  });
  return res;
}
