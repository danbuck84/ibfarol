import { NextResponse } from "next/server";
import { LOUVOR_COOKIE } from "@/lib/louvor/auth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(LOUVOR_COOKIE);
  return res;
}
