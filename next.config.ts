import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

// Cabeçalhos de proteção aplicados a todas as páginas.
// Mantidos mínimos de propósito para não afetar mapa, YouTube, Drive e Analytics.
const securityHeaders = [
  // Impede que outro site exiba o batistafarol.org dentro de um iframe (clickjacking).
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Impede o navegador de "adivinhar" o tipo de um arquivo.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Envia só o domínio (não a página inteira) ao abrir links externos.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  // Os MP3 do app do louvor (scripts/louvor/cache) nunca entram no pacote do servidor:
  // na Netlify eles vêm do Netlify Blobs.
  outputFileTracingExcludes: {
    "/api/louvor/**": ["./scripts/louvor/cache/**/*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
