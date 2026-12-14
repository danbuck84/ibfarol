"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LouvorSong } from "@/lib/louvor/data";

const AMBAR = "#FFB63D";

type Palavra = { text: string; s: number; e: number; minha: boolean; cola: boolean };
type Linha = { section?: string; palavras: Palavra[]; start: number };

function dentro(trechos: [number, number][], t: number) {
  return trechos.some(([a, b]) => t >= a - 0.1 && t <= b + 0.1);
}

// A palavra é "da sua voz" se a voz canta em boa parte dela (respirações curtas não contam como silêncio).
function palavraMinha(trechos: [number, number][], s: number, e: number) {
  const ini = s - 0.15;
  const fim = Math.max(e, s + 0.2) + 0.15;
  let coberto = 0;
  for (const [a, b] of trechos) coberto += Math.max(0, Math.min(b, fim) - Math.max(a, ini));
  return coberto >= 0.3 * (fim - ini);
}

function formatar(t: number) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ---------- Ondas do áudio ----------

function Ondas({
  peaks,
  trechos,
  duracao,
  segundo,
  tempoRef,
  onSeek,
  desenharRef,
}: {
  peaks: number[];
  trechos: [number, number][];
  duracao: number;
  segundo: number;
  tempoRef: React.MutableRefObject<number>;
  onSeek: (t: number) => void;
  desenharRef: React.MutableRefObject<() => void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arrastando = useRef(false);

  const desenhar = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const passo = 3;
    const n = Math.max(20, Math.floor(w / passo));
    const progresso = duracao > 0 ? tempoRef.current / duracao : 0;
    for (let i = 0; i < n; i++) {
      const a = Math.floor((i * peaks.length) / n);
      const b = Math.max(a + 1, Math.floor(((i + 1) * peaks.length) / n));
      let p = 0;
      for (let k = a; k < b; k++) p = Math.max(p, peaks[k]);
      const barH = Math.max(2, (p / 100) * (h - 4));
      const tBar = ((i + 0.5) / n) * duracao;
      const minha = dentro(trechos, tBar);
      const tocado = (i + 0.5) / n <= progresso;
      ctx.fillStyle = minha
        ? tocado ? AMBAR : "rgba(255,182,61,0.38)"
        : tocado ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.22)";
      ctx.fillRect(i * passo, (h - barH) / 2, passo - 1, barH);
    }
    const x = progresso * w;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.min(w - 2, Math.max(0, x - 1)), 0, 2, h);
  }, [peaks, trechos, duracao, tempoRef]);

  useEffect(() => {
    desenharRef.current = desenhar;
    desenhar();
    const c = canvasRef.current;
    if (!c) return;
    const ro = new ResizeObserver(() => desenhar());
    ro.observe(c);
    return () => ro.disconnect();
  }, [desenhar, desenharRef]);

  function posicao(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    onSeek(f * duracao);
  }

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-14 touch-none cursor-pointer"
      aria-label="Ondas do áudio. Toque para ir a um ponto da música."
      role="slider"
      aria-valuemin={0}
      aria-valuemax={Math.round(duracao)}
      aria-valuenow={segundo}
      onPointerDown={(e) => {
        arrastando.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        posicao(e);
      }}
      onPointerMove={(e) => arrastando.current && posicao(e)}
      onPointerUp={() => (arrastando.current = false)}
      onPointerCancel={() => (arrastando.current = false)}
    />
  );
}

// ---------- Metrônomo (Web Audio, sincronizado com o player) ----------

function useMetronomo(audioRef: React.RefObject<HTMLAudioElement | null>, beat: LouvorSong["beat"], ligado: boolean, tocando: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const ultimoRef = useRef<number | null>(null);

  const preparar = useCallback(() => {
    if (!ctxRef.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new AC();
    }
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    // No iPhone, faz o clique tocar mesmo com a chave de silencioso ligada (Safari 16.4+).
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {}
    return ctxRef.current;
  }, []);

  const reiniciar = useCallback(() => {
    ultimoRef.current = null;
  }, []);

  useEffect(() => {
    if (!ligado || !tocando) {
      ultimoRef.current = null;
      return;
    }
    const ctx = preparar();
    const periodo = 60 / beat.bpm;
    const meter = beat.meter || 4;
    const id = window.setInterval(() => {
      const a = audioRef.current;
      if (!a || a.paused) return;
      const agora = a.currentTime;
      const primeiro = Math.ceil((agora - beat.downbeat) / periodo - 1e-6);
      let k = ultimoRef.current === null || primeiro > ultimoRef.current + 1 || primeiro < ultimoRef.current - 1
        ? primeiro
        : ultimoRef.current + 1;
      const horizonte = agora + 0.15;
      for (; beat.downbeat + k * periodo <= horizonte; k++) {
        const t = beat.downbeat + k * periodo;
        ultimoRef.current = k;
        if (t < 0) continue;
        const quando = Math.max(ctx.currentTime, ctx.currentTime + (t - agora) / (a.playbackRate || 1));
        const forte = ((k % meter) + meter) % meter === 0;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.value = forte ? 1760 : 1100;
        g.gain.setValueAtTime(0.0001, quando);
        g.gain.exponentialRampToValueAtTime(forte ? 0.9 : 0.5, quando + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, quando + 0.05);
        osc.connect(g).connect(ctx.destination);
        osc.start(quando);
        osc.stop(quando + 0.06);
      }
    }, 25);
    return () => window.clearInterval(id);
  }, [ligado, tocando, beat, audioRef, preparar]);

  return { preparar, reiniciar };
}

// ---------- Player ----------

export default function Player({ song, voz, nomeDaVoz }: { song: LouvorSong; voz: string; nomeDaVoz: string }) {
  const dadosVoz = song.voices[voz];
  const trechos = dadosVoz.active;

  const linhas = useMemo<Linha[]>(
    () =>
      song.lines
        .filter((l) => !l.only || l.only.includes(voz))
        .map((l) => ({
          section: l.section,
          start: l.w[0][1],
          palavras: l.w.map(([text, s, e]) => ({ text, s, e, minha: palavraMinha(trechos, s, e), cola: text.endsWith("-") })),
        })),
    [song.lines, voz, trechos],
  );
  const inicios = useMemo(() => linhas.flatMap((l) => l.palavras.map((p) => p.s)).sort((a, b) => a - b), [linhas]);

  const audioRef = useRef<HTMLAudioElement>(null);
  const tempoRef = useRef(0);
  const desenharRef = useRef<() => void>(() => {});
  const listaRef = useRef<HTMLDivElement>(null);
  const linhaRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const toqueManualRef = useRef(0);

  const [tocando, setTocando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [limiar, setLimiar] = useState(-1); // início da última palavra já cantada
  const [linhaAtual, setLinhaAtual] = useState(-1);
  const [segundo, setSegundo] = useState(0);
  const [duracao, setDuracao] = useState(song.duration);
  const [metronomo, setMetronomo] = useState(false);

  const { preparar, reiniciar } = useMetronomo(audioRef, song.beat, metronomo, tocando);

  const atualizar = useCallback(
    (t: number) => {
      tempoRef.current = t;
      let lo = 0;
      let hi = inicios.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (inicios[mid] <= t) lo = mid + 1;
        else hi = mid;
      }
      const novoLimiar = lo > 0 ? inicios[lo - 1] : -1;
      setLimiar((v) => (v === novoLimiar ? v : novoLimiar));
      let li = -1;
      for (let i = 0; i < linhas.length; i++) if (linhas[i].start <= t + 0.25) li = i;
      setLinhaAtual((v) => (v === li ? v : li));
      const sec = Math.floor(t);
      setSegundo((v) => (v === sec ? v : sec));
      desenharRef.current();
    },
    [inicios, linhas],
  );

  // Laço de animação enquanto toca.
  useEffect(() => {
    if (!tocando) return;
    let raf = 0;
    const tick = () => {
      const a = audioRef.current;
      if (a) atualizar(a.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [tocando, atualizar]);

  // Rola a letra para manter a linha atual no alto da tela (pausa se a pessoa rolou com o dedo).
  useEffect(() => {
    if (linhaAtual < 0) return;
    if (Date.now() - toqueManualRef.current < 4000) return;
    const el = linhaRefs.current[linhaAtual];
    const box = listaRef.current;
    if (!el || !box) return;
    box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight * 0.3), behavior: "smooth" });
  }, [linhaAtual]);

  // Nome da música na tela de bloqueio do celular.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.title,
      artist: `${nomeDaVoz} · Louvor IB Farol`,
      artwork: [{ src: "/icon-512x512.png", sizes: "512x512", type: "image/png" }],
    });
  }, [song.title, nomeDaVoz]);

  const irPara = useCallback(
    (t: number) => {
      const a = audioRef.current;
      if (!a) return;
      const d = Number.isFinite(a.duration) ? a.duration : duracao;
      a.currentTime = Math.min(Math.max(0, t), Math.max(0, d - 0.05));
      reiniciar();
      atualizar(a.currentTime);
    },
    [atualizar, duracao, reiniciar],
  );

  const alternar = useCallback(async () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      if (metronomo) preparar();
      try {
        await a.play();
      } catch {
        setErro("Não foi possível tocar o áudio. Tente de novo.");
      }
    } else {
      a.pause();
    }
  }, [metronomo, preparar]);

  // Atalhos no computador: espaço toca/pausa, setas voltam/avançam 5 s.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        void alternar();
      } else if (e.code === "ArrowLeft") irPara(tempoRef.current - 5);
      else if (e.code === "ArrowRight") irPara(tempoRef.current + 5);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alternar, irPara]);

  const proximaEntrada = useMemo(() => {
    if (dentro(trechos, segundo + 0.5)) return null;
    const prox = trechos.find(([a]) => a > segundo + 0.5);
    return prox ? Math.ceil(prox[0] - segundo) : null;
  }, [trechos, segundo]);

  return (
    <div className="h-dvh flex flex-col max-w-2xl mx-auto">
      <audio
        ref={audioRef}
        src={dadosVoz.audio}
        preload="metadata"
        onPlay={() => setTocando(true)}
        onPause={() => setTocando(false)}
        onEnded={() => setTocando(false)}
        onWaiting={() => setCarregando(true)}
        onPlaying={() => setCarregando(false)}
        onCanPlay={() => setCarregando(false)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setDuracao(e.currentTarget.duration)}
        onSeeked={(e) => atualizar(e.currentTarget.currentTime)}
        onTimeUpdate={(e) => !tocando && atualizar(e.currentTarget.currentTime)}
        onError={() => setErro("Não foi possível carregar o áudio. Verifique a conexão.")}
      />

      <header className="shrink-0 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3 border-b border-white/10">
        <Link href={`/louvor/${voz}`} className="inline-block -ml-2 px-2 py-2 text-sm text-[#F2EDE4]/70 hover:text-white">
          <span aria-hidden="true">‹</span> Músicas
        </Link>
        <h1 className="text-2xl font-semibold leading-tight mt-1">{song.title}</h1>
        <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
          <span className="rounded-full bg-[#FFB63D]/15 text-[#FFB63D] px-3 py-1">{nomeDaVoz}</span>
          <span className="rounded-full bg-white/8 px-3 py-1">Tom {song.key}</span>
          <span className="rounded-full bg-white/8 px-3 py-1">{song.meter}/4</span>
        </div>
      </header>

      <div
        ref={listaRef}
        className="relative flex-1 overflow-y-auto overscroll-contain px-5 pt-6 pb-[45vh]"
        onTouchMove={() => (toqueManualRef.current = Date.now())}
        onWheel={() => (toqueManualRef.current = Date.now())}
      >
        {linhas.map((l, i) => (
          <div key={i}>
            {l.section && (
              <p className={`text-[11px] tracking-[0.18em] uppercase text-white/35 mb-2 ${i === 0 ? "" : "mt-8"}`}>{l.section}</p>
            )}
            <p
              ref={(el) => {
                linhaRefs.current[i] = el;
              }}
              onClick={() => {
                toqueManualRef.current = 0;
                irPara(l.start - 0.4);
                if (audioRef.current?.paused) void alternar();
              }}
              className="py-1.5 text-[22px] sm:text-2xl leading-snug font-medium cursor-pointer select-none"
            >
              {l.palavras.map((p, j) => {
                const cantada = p.s <= limiar;
                const cor = p.minha
                  ? cantada ? "text-[#FFB63D]" : "text-[#FFB63D]/40"
                  : cantada ? "text-white" : "text-white/30";
                const espaco = p.cola || j === l.palavras.length - 1 ? "" : " ";
                return (
                  <span key={j} className={`${cor} transition-colors duration-150`}>
                    {p.text}
                    {espaco}
                  </span>
                );
              })}
            </p>
          </div>
        ))}
      </div>

      <footer className="shrink-0 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#14110F]">
        <div className="flex items-center justify-between text-xs text-white/55 mb-1 h-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-[#FFB63D]" aria-hidden="true" /> sua voz
          </span>
          {erro ? (
            <span className="text-[#FF8A7A]">{erro}</span>
          ) : proximaEntrada !== null && proximaEntrada > 0 ? (
            <span>Sua voz entra em {proximaEntrada < 60 ? `${proximaEntrada} s` : formatar(proximaEntrada)}</span>
          ) : null}
        </div>
        <Ondas peaks={dadosVoz.peaks} trechos={trechos} duracao={duracao} segundo={segundo} tempoRef={tempoRef} onSeek={irPara} desenharRef={desenharRef} />
        <div className="flex justify-between text-xs text-white/55 tabular-nums mt-1">
          <span>{formatar(segundo)}</span>
          <span>{formatar(duracao)}</span>
        </div>
        <div className="grid grid-cols-[1fr_auto_auto_auto_1fr] items-center gap-4 mt-2">
          <button
            type="button"
            onClick={() => {
              if (!metronomo) preparar();
              setMetronomo((m) => !m);
            }}
            aria-pressed={metronomo}
            aria-label={metronomo ? "Desligar metrônomo" : "Ligar metrônomo"}
            className={`justify-self-start flex flex-col items-center gap-0.5 min-w-14 py-1.5 px-2 rounded-xl border transition ${
              metronomo ? "border-[#FFB63D] bg-[#FFB63D]/15 text-[#FFB63D]" : "border-white/15 text-white/70"
            }`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 3h6l4 18H5L9 3Z" />
              <path d="M12 16 17 6" />
              <path d="M7.5 16h9" />
            </svg>
            <span className="text-[11px] leading-none tabular-nums">{song.bpm} bpm</span>
          </button>
          <button type="button" onClick={() => irPara(tempoRef.current - 5)} aria-label="Voltar 5 segundos" className="w-11 h-11 rounded-full flex items-center justify-center text-white/80 hover:bg-white/10">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" />
              <path d="M4 4v4.5h4.5" />
              <text x="12" y="15.5" fontSize="7.5" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="sans-serif">5</text>
            </svg>
          </button>
          <button
            type="button"
            onClick={() => void alternar()}
            aria-label={tocando ? "Pausar" : "Tocar"}
            className="w-16 h-16 rounded-full bg-[#FFB63D] text-[#1A1714] flex items-center justify-center active:scale-95 transition"
          >
            {carregando && tocando ? (
              <span className="w-6 h-6 border-[3px] border-[#1A1714]/30 border-t-[#1A1714] rounded-full animate-spin" aria-hidden="true" />
            ) : tocando ? (
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" /></svg>
            )}
          </button>
          <button type="button" onClick={() => irPara(tempoRef.current + 5)} aria-label="Avançar 5 segundos" className="w-11 h-11 rounded-full flex items-center justify-center text-white/80 hover:bg-white/10">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.4-5.7L20 8.5" />
              <path d="M20 4v4.5h-4.5" />
              <text x="12" y="15.5" fontSize="7.5" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="sans-serif">5</text>
            </svg>
          </button>
          <span />
        </div>
      </footer>
    </div>
  );
}
