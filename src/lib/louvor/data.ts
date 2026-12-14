// Dados do app do louvor, gerados por scripts/louvor/build.py (não edite os JSON à mão).
import index from "@/data/louvor/index.json";
import todas from "@/data/louvor/all";

export type LouvorWord = [text: string, start: number, end: number];
export type LouvorLine = { w: LouvorWord[]; section?: string; only?: string[] };
export type LouvorVoiceData = { audio: string; peaks: number[]; active: [number, number][] };
export type LouvorSong = {
  slug: string;
  title: string;
  artist: string;
  key: string;
  bpm: number;
  meter: number;
  beat: { bpm: number; offset: number; downbeat: number; meter: number };
  duration: number;
  voices: Record<string, LouvorVoiceData>;
  lines: LouvorLine[];
};
export type LouvorSongSummary = { slug: string; title: string; artist: string; key: string; bpm: number; voices: string[] };

// Ordem alfabética, como aparece na tela "Qual é a sua voz?".
export const VOZES: { slug: string; nome: string }[] = [
  { slug: "baritono", nome: "Barítono" },
  { slug: "contralto", nome: "Contralto" },
  { slug: "melodia-feminina", nome: "Melodia feminina" },
  { slug: "melodia-masculina", nome: "Melodia masculina" },
  { slug: "soprano", nome: "Soprano" },
];

const SONGS = todas as Record<string, LouvorSong>;

export const MUSICAS = index as LouvorSongSummary[];

export function nomeDaVoz(slug: string) {
  return VOZES.find((v) => v.slug === slug)?.nome;
}

export function musicasDaVoz(voz: string) {
  return MUSICAS.filter((m) => m.voices.includes(voz));
}

export function getMusica(slug: string) {
  return SONGS[slug];
}

export function audioDisponivel(musica: string, voz: string) {
  return Boolean(SONGS[musica]?.voices[voz]);
}
