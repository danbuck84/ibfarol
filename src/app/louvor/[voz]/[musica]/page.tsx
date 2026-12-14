import { notFound, redirect } from "next/navigation";
import { louvorAutenticado } from "@/lib/louvor/auth";
import { getMusica, nomeDaVoz } from "@/lib/louvor/data";
import Player from "../../_components/Player";

export default async function MusicaPage({ params }: { params: Promise<{ voz: string; musica: string }> }) {
  const { voz, musica } = await params;
  if (!(await louvorAutenticado())) redirect("/louvor");
  const song = getMusica(musica);
  const nome = nomeDaVoz(voz);
  if (!song || !nome || !song.voices[voz]) notFound();
  return <Player song={song} voz={voz} nomeDaVoz={nome} />;
}
