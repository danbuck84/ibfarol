import { NextRequest, NextResponse } from "next/server";
import {
  ChatbotContactRecord,
  dispatchWeeklyReportToPastor,
  getBrazilDateInfo,
  loadChatbotReportState,
} from "@/lib/chatbotReportStore";

export async function GET(req: NextRequest) {
  try {
    const force = req.nextUrl.searchParams.get("force") === "1";
    const statusOnly = req.nextUrl.searchParams.get("status") === "1";

    if (statusOnly) {
      const state = loadChatbotReportState();
      const dateInfo = getBrazilDateInfo();
      return NextResponse.json({
        ...dateInfo,
        lastSentSundayKey: state.lastSentSundayKey,
        lastSentAtIso: state.lastSentAtIso,
        storedContactsCount: state.contacts.length,
      });
    }

    const result = await dispatchWeeklyReportToPastor({ force });
    return NextResponse.json(result);
  } catch (err) {
    console.error("Weekly report GET error:", err);
    return NextResponse.json(
      { sent: false, reason: "internal_error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const force = Boolean(body?.force) || req.nextUrl.searchParams.get("force") === "1";
    const extraContacts: ChatbotContactRecord[] = Array.isArray(body?.contacts)
      ? body.contacts
      : [];

    const result = await dispatchWeeklyReportToPastor({
      force,
      extraContacts,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Weekly report POST error:", err);
    return NextResponse.json(
      { sent: false, reason: "internal_error" },
      { status: 500 }
    );
  }
}
