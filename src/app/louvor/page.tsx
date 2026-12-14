import { louvorAutenticado, louvorConfigurado } from "@/lib/louvor/auth";
import { VOZES, musicasDaVoz } from "@/lib/louvor/data";
import LoginForm from "./_components/LoginForm";
import VoicePicker from "./_components/VoicePicker";

export default async function LouvorPage() {
  if (!(await louvorAutenticado())) {
    return <LoginForm configurado={louvorConfigurado()} />;
  }
  const vozes = VOZES.map((v) => ({ ...v, total: musicasDaVoz(v.slug).length })).filter((v) => v.total > 0);
  return <VoicePicker vozes={vozes} />;
}
