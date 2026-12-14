"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm({ configurado }: { configurado: boolean }) {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (!senha.trim()) {
      setErro("Digite a senha do louvor.");
      return;
    }
    setEnviando(true);
    setErro("");
    try {
      const res = await fetch("/api/louvor/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      setErro(res.status === 503 ? "O acesso ainda não foi configurado no site." : "Senha incorreta. Tente de novo.");
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="Igreja Batista Farol" className="h-14 w-auto mx-auto mb-8" />
        <p className="text-center text-xs tracking-[0.2em] text-[#FFB63D] mb-2">MINISTÉRIO DE LOUVOR</p>
        <h1 className="text-center text-2xl font-semibold mb-8">Kits de ensaio</h1>
        <form onSubmit={entrar} className="flex flex-col gap-3">
          <label htmlFor="senha" className="text-sm text-[#F2EDE4]/70">Senha</label>
          <input
            id="senha"
            type="password"
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            value={senha}
            onChange={(e) => {
              setSenha(e.target.value);
              if (erro) setErro("");
            }}
            className="h-14 rounded-xl bg-white/5 border border-white/15 px-4 text-lg outline-none focus:border-[#FFB63D]"
            disabled={!configurado}
          />
          {erro && <p className="text-sm text-[#FF8A7A]" role="alert">{erro}</p>}
          {!configurado && <p className="text-sm text-[#FF8A7A]">O acesso ainda não foi configurado no site.</p>}
          <button
            type="submit"
            disabled={enviando || !configurado}
            className="h-14 mt-2 rounded-xl bg-[#FFB63D] text-[#1A1714] font-semibold text-lg active:scale-[0.98] transition disabled:opacity-60"
          >
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
