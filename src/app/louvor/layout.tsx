import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "../globals.css";

// Layout próprio do app do louvor: tela cheia, escura, sem o chatbot e o banner de cookies do site.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Louvor · IB Farol",
  description: "Kits de ensaio do ministério de louvor da Igreja Batista Farol.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Louvor IB Farol" },
  icons: { icon: "/icon-192x192.png", apple: "/icon-192x192.png" },
};

export const viewport: Viewport = {
  themeColor: "#14110F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function LouvorLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" style={{ colorScheme: "dark" }}>
      {/* Cores em style: o globals.css pinta o body do site de claro fora das camadas do Tailwind. */}
      <body className={`${poppins.variable} antialiased font-sans`} style={{ backgroundColor: "#14110F", color: "#F2EDE4" }}>
        {children}
      </body>
    </html>
  );
}
