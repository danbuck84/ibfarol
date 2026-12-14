"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

export const VOZ_STORAGE_KEY = "louvor-voz";

type Voz = { slug: string; nome: string; total: number };

export default function VoicePicker({ vozes }: { vozes: Voz[] }) {
  const router = useRouter();
  const salva = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(VOZ_STORAGE_KEY),
    () => null,
  );

  useEffect(() => {
    const v = localStorage.getItem(VOZ_STORAGE_KEY);
    const trocando = new URLSearchParams(window.location.search).has("trocar");
    // Quem já escolheu a voz vai direto para as músicas dela; "Trocar voz" volta para cá.
    if (v && !trocando && vozes.some((x) => x.slug === v)) {
      router.replace(`/louvor/${v}`);
    }
  }, [router, vozes]);

  return (
    <main className="min-h-dvh px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-10 max-w-xl mx-auto">
      <p className="text-xs tracking-[0.2em] text-[#FFB63D] mb-3">LOUVOR · IB FAROL</p>
      <h1 className="text-3xl font-semibold mb-8">Qual é a sua voz?</h1>
      <ul className="flex flex-col gap-3">
        {vozes.map((v) => (
          <li key={v.slug}>
            <Link
              href={`/louvor/${v.slug}`}
              onClick={() => localStorage.setItem(VOZ_STORAGE_KEY, v.slug)}
              className={`flex items-center justify-between h-16 px-5 rounded-2xl border transition active:scale-[0.98] ${
                salva === v.slug ? "border-[#FFB63D] bg-[#FFB63D]/10" : "border-white/12 bg-white/[0.03] hover:bg-white/[0.06]"
              }`}
            >
              <span className="text-lg font-medium">{v.nome}</span>
              <span className="text-sm text-[#F2EDE4]/55">
                {v.total} {v.total === 1 ? "música" : "músicas"} <span aria-hidden="true">›</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
