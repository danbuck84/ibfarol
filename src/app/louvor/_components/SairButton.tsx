"use client";

import { useRouter } from "next/navigation";

export default function SairButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/louvor/sair", { method: "POST" });
        router.replace("/louvor");
        router.refresh();
      }}
      className="text-sm text-[#F2EDE4]/45 underline underline-offset-4 hover:text-[#F2EDE4]/80"
    >
      Sair
    </button>
  );
}
