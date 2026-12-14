import { louvorAutenticado } from "@/lib/louvor/auth";
import { audioDisponivel } from "@/lib/louvor/data";
import { lerAudio } from "@/lib/louvor/media";

// Entrega o MP3 de uma voz só para quem entrou com a senha do louvor.
// Aceita pedidos parciais (Range), que o Safari do iPhone exige para tocar e avançar o áudio.
export async function GET(request: Request, { params }: { params: Promise<{ musica: string; voz: string }> }) {
  const { musica, voz } = await params;
  if (!(await louvorAutenticado())) {
    return new Response("Entre com a senha do louvor.", { status: 401 });
  }
  if (!audioDisponivel(musica, voz)) {
    return new Response("Áudio não encontrado.", { status: 404 });
  }
  const bytes = await lerAudio(musica, voz);
  if (!bytes) {
    return new Response("Áudio não encontrado.", { status: 404 });
  }

  const size = bytes.byteLength;
  const headers: Record<string, string> = {
    "Content-Type": "audio/mpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=604800",
  };
  const range = request.headers.get("range");
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (m && (m[1] || m[2])) {
    let start: number, end: number;
    if (m[1]) {
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    } else {
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const chunk = bytes.slice(start, end + 1);
    return new Response(chunk, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(chunk.byteLength) },
    });
  }
  return new Response(bytes, { status: 200, headers: { ...headers, "Content-Length": String(size) } });
}
