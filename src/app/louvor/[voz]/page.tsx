import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { louvorAutenticado } from "@/lib/louvor/auth";
import { musicasDaVoz, nomeDaVoz } from "@/lib/louvor/data";
import SairButton from "../_components/SairButton";

export default async function MusicasDaVozPage({ params }: { params: Promise<{ voz: string }> }) {
  const { voz } = await params;
  if (!(await louvorAutenticado())) redirect("/louvor");
  const nome = nomeDaVoz(voz);
  if (!nome) notFound();
  const musicas = musicasDaVoz(voz);

  return (
    <main className="min-h-dvh px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10 max-w-xl mx-auto flex flex-col">
      <Link href="/louvor?trocar=1" className="self-start -ml-2 px-2 py-2 text-sm text-[#F2EDE4]/70 hover:text-white">
        <span aria-hidden="true">‹</span> Trocar voz
      </Link>
      <span className="self-start mt-4 mb-2 rounded-full bg-[#FFB63D]/15 text-[#FFB63D] text-sm px-3 py-1">{nome}</span>
      <h1 className="text-3xl font-semibold mb-6">Músicas</h1>
      {musicas.length === 0 ? (
        <p className="text-[#F2EDE4]/60">Ainda não há músicas com parte de {nome.toLowerCase()}.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {musicas.map((m) => (
            <li key={m.slug}>
              <Link
                href={`/louvor/${voz}/${m.slug}`}
                className="flex items-center gap-4 min-h-20 px-5 py-4 rounded-2xl border border-white/12 bg-white/[0.03] hover:bg-white/[0.06] active:scale-[0.98] transition"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-lg font-medium leading-snug">{m.title}</span>
                  <span className="block text-sm text-[#F2EDE4]/55 mt-0.5">
                    {m.artist} · Tom {m.key} · {m.bpm} bpm
                  </span>
                </span>
                <span className="shrink-0 w-11 h-11 rounded-full bg-[#FFB63D] text-[#1A1714] flex items-center justify-center" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" /></svg>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-10 text-center">
        <SairButton />
      </div>
    </main>
  );
}
