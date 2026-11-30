import fs from "fs";
import os from "os";
import path from "path";
import { CHURCH_CONSTANTS, SecretaryAction } from "@/lib/churchKnowledge";

export type ChatbotContactKind =
  | "SCHEDULE_COUNSELING"
  | "MESSAGE_PASTOR"
  | "CHAT_INTERACTION";

export type ChatbotContactRecord = {
  id: string;
  timestampIso: string;
  dateDisplay: string;
  kind: ChatbotContactKind;
  name?: string;
  contact?: string;
  subjectOrModality?: string;
  preferredTime?: string;
  messageOrSummary: string;
  assistantReplyPreview?: string;
};

export type ChatbotReportState = {
  lastSentSundayKey: string | null;
  lastSentAtIso: string | null;
  contacts: ChatbotContactRecord[];
};

export type WeeklyReportEmailPayload = {
  Tipo: string;
  Periodo: string;
  Data_Envio: string;
  Resumo_Semanal: string;
  Pedidos_de_Aconselhamento: string;
  Mensagens_e_Pedidos_de_Oracao: string;
  Duvidas_e_Conversas_no_Chat: string;
  _subject: string;
  _template: string;
  _captcha: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __ibfarolChatbotReportState: ChatbotReportState | undefined;
}

const DEFAULT_STATE: ChatbotReportState = {
  lastSentSundayKey: null,
  lastSentAtIso: null,
  contacts: [],
};

export function getBrazilDateInfo(now: Date = new Date()): {
  dateKey: string;
  dateDisplay: string;
  isSunday: boolean;
  mostRecentSundayKey: string;
} {
  const timeZone = "America/Sao_Paulo";

  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const dateDisplay = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);

  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(now);

  const isSunday = weekdayShort === "Sun";

  const [y, m, d] = dateKey.split("-").map(Number);
  const localMidnightUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayIndex = localMidnightUtc.getUTCDay(); // 0 = Sunday
  const sundayUtc = new Date(localMidnightUtc.getTime() - dayIndex * 86400000);
  const mostRecentSundayKey = sundayUtc.toISOString().slice(0, 10);

  return {
    dateKey,
    dateDisplay,
    isSunday,
    mostRecentSundayKey,
  };
}

function getStorageFilePaths(): string[] {
  const paths: string[] = [];
  try {
    paths.push(path.join(process.cwd(), ".data", "chatbot-contacts.json"));
  } catch {
    // ignore
  }
  try {
    paths.push(path.join(os.tmpdir(), "ibfarol-chatbot-contacts.json"));
  } catch {
    // ignore
  }
  return paths;
}

function readStateFromDisk(): ChatbotReportState | null {
  for (const filePath of getStorageFilePaths()) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw) as ChatbotReportState;
        if (parsed && Array.isArray(parsed.contacts)) {
          return {
            lastSentSundayKey: parsed.lastSentSundayKey || null,
            lastSentAtIso: parsed.lastSentAtIso || null,
            contacts: parsed.contacts,
          };
        }
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

function writeStateToDisk(state: ChatbotReportState): void {
  for (const filePath of getStorageFilePaths()) {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), "utf8");
      return;
    } catch {
      // Fall back to next path (e.g. os.tmpdir() on serverless read-only root)
    }
  }
}

export function loadChatbotReportState(): ChatbotReportState {
  const diskState = readStateFromDisk();
  if (diskState) {
    globalThis.__ibfarolChatbotReportState = diskState;
    return diskState;
  }
  if (globalThis.__ibfarolChatbotReportState) {
    return globalThis.__ibfarolChatbotReportState;
  }
  globalThis.__ibfarolChatbotReportState = {
    ...DEFAULT_STATE,
    contacts: [],
  };
  return globalThis.__ibfarolChatbotReportState;
}

export function saveChatbotReportState(state: ChatbotReportState): void {
  // Keep at most 500 most recent contact entries to prevent unbounded growth
  const trimmed: ChatbotReportState = {
    ...state,
    contacts: state.contacts.slice(-500),
  };
  globalThis.__ibfarolChatbotReportState = trimmed;
  writeStateToDisk(trimmed);
}

export function recordChatbotActionContact(action: SecretaryAction): ChatbotContactRecord {
  const now = new Date();
  const { dateDisplay } = getBrazilDateInfo(now);
  const state = loadChatbotReportState();

  let record: ChatbotContactRecord;
  if (action.type === "SCHEDULE_COUNSELING") {
    const { name, contact, modality, preferredTime, reason } = action.payload;
    record = {
      id: `counseling-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestampIso: now.toISOString(),
      dateDisplay,
      kind: "SCHEDULE_COUNSELING",
      name,
      contact,
      subjectOrModality: modality || "A combinar",
      preferredTime: preferredTime || "A combinar",
      messageOrSummary: reason || "Aconselhamento bíblico",
    };
  } else {
    const { name, contact, subject, message } = action.payload;
    record = {
      id: `pastor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestampIso: now.toISOString(),
      dateDisplay,
      kind: "MESSAGE_PASTOR",
      name,
      contact,
      subjectOrModality: subject || "Mensagem via Assistente Virtual IBFarol",
      messageOrSummary: message,
    };
  }

  state.contacts.push(record);
  saveChatbotReportState(state);
  return record;
}

export function recordChatbotInteraction(
  userMessage: string,
  assistantReply: string,
  action: SecretaryAction | null
): ChatbotContactRecord | null {
  if (action) {
    return recordChatbotActionContact(action);
  }

  const cleanUserMsg = userMessage.trim();
  if (!cleanUserMsg) return null;

  const now = new Date();
  const { dateDisplay } = getBrazilDateInfo(now);
  const state = loadChatbotReportState();

  const record: ChatbotContactRecord = {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: now.toISOString(),
    dateDisplay,
    kind: "CHAT_INTERACTION",
    messageOrSummary: cleanUserMsg.slice(0, 350),
    assistantReplyPreview: assistantReply.replace(/\s+/g, " ").trim().slice(0, 200),
  };

  state.contacts.push(record);
  saveChatbotReportState(state);
  return record;
}

export function buildWeeklyReportPayload(
  contactsInput?: ChatbotContactRecord[],
  now: Date = new Date()
): {
  payload: WeeklyReportEmailPayload;
  contactsCount: number;
  counselingCount: number;
  pastorMsgCount: number;
  chatInteractionCount: number;
} {
  const { dateDisplay } = getBrazilDateInfo(now);
  const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  const state = loadChatbotReportState();
  const sourceContacts = contactsInput ?? state.contacts;

  // Merge and deduplicate contacts from last 7 days
  const seenIds = new Set<string>();
  const weeklyContacts = sourceContacts.filter((c) => {
    if (!c || !c.id || seenIds.has(c.id)) return false;
    seenIds.add(c.id);
    const ts = Date.parse(c.timestampIso);
    return Number.isNaN(ts) || ts >= sevenDaysAgoMs;
  });

  const counselingList = weeklyContacts.filter((c) => c.kind === "SCHEDULE_COUNSELING");
  const pastorMsgList = weeklyContacts.filter((c) => c.kind === "MESSAGE_PASTOR");
  const chatList = weeklyContacts.filter((c) => c.kind === "CHAT_INTERACTION");

  const startDateDisplay = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(sevenDaysAgoMs));

  const endDateDisplay = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(now);

  const periodLabel = `${startDateDisplay} a ${endDateDisplay}`;

  const counselingFormatted =
    counselingList.length > 0
      ? counselingList
          .map(
            (c, i) =>
              `${i + 1}. [${c.dateDisplay}] ${c.name || "Visitante"} (${c.contact || "Sem contato"}) — Modalidade: ${
                c.subjectOrModality || "A combinar"
              } | Horário: ${c.preferredTime || "A combinar"} | Motivo: ${c.messageOrSummary}`
          )
          .join("\n")
      : "Nenhuma solicitação de aconselhamento registrada nesta semana.";

  const pastorMsgFormatted =
    pastorMsgList.length > 0
      ? pastorMsgList
          .map(
            (c, i) =>
              `${i + 1}. [${c.dateDisplay}] ${c.name || "Visitante"} (${c.contact || "Sem contato"}) — Assunto: ${
                c.subjectOrModality || "Mensagem"
              } | Mensagem: ${c.messageOrSummary}`
          )
          .join("\n")
      : "Nenhuma mensagem ou pedido de oração registrado nesta semana.";

  const chatFormatted =
    chatList.length > 0
      ? chatList
          .slice(-30)
          .map((c, i) => `${i + 1}. [${c.dateDisplay}] Pergunta/Contato: "${c.messageOrSummary}"`)
          .join("\n")
      : "Nenhuma conversa geral registrada nesta semana.";

  const payload: WeeklyReportEmailPayload = {
    Tipo: "Relatório Semanal Domingos — Assistente Virtual IBFarol",
    Periodo: `Semana de ${periodLabel} (Enviado no Domingo)`,
    Data_Envio: dateDisplay,
    Resumo_Semanal: `Total de ${weeklyContacts.length} contato(s)/interação(ões) na semana: ${counselingList.length} agendamento(s) de Aconselhamento Bíblico, ${pastorMsgList.length} mensagem(ns)/pedido(s) de oração ao Pastor e ${chatList.length} atendimento(s) de dúvidas no chat.`,
    Pedidos_de_Aconselhamento: counselingFormatted,
    Mensagens_e_Pedidos_de_Oracao: pastorMsgFormatted,
    Duvidas_e_Conversas_no_Chat: chatFormatted,
    _subject: `Relatório Semanal (Domingo) — Assistente Virtual IBFarol (${periodLabel})`,
    _template: "table",
    _captcha: "false",
  };

  return {
    payload,
    contactsCount: weeklyContacts.length,
    counselingCount: counselingList.length,
    pastorMsgCount: pastorMsgList.length,
    chatInteractionCount: chatList.length,
  };
}

export async function dispatchWeeklyReportToPastor(
  options: {
    force?: boolean;
    extraContacts?: ChatbotContactRecord[];
  } = {}
): Promise<{
  sent: boolean;
  reason: string;
  sundayKey: string;
  reportPayload?: WeeklyReportEmailPayload;
  stats?: {
    contactsCount: number;
    counselingCount: number;
    pastorMsgCount: number;
    chatInteractionCount: number;
  };
}> {
  const now = new Date();
  const { dateKey, isSunday } = getBrazilDateInfo(now);
  const state = loadChatbotReportState();

  // Merge any extra client-side contacts into server state first
  if (Array.isArray(options.extraContacts) && options.extraContacts.length > 0) {
    const existingIds = new Set(state.contacts.map((c) => c.id));
    let added = false;
    for (const item of options.extraContacts) {
      if (item && item.id && !existingIds.has(item.id)) {
        state.contacts.push(item);
        existingIds.add(item.id);
        added = true;
      }
    }
    if (added) {
      saveChatbotReportState(state);
    }
  }

  if (!options.force) {
    if (!isSunday) {
      return {
        sent: false,
        reason: "not_sunday",
        sundayKey: dateKey,
      };
    }

    if (state.lastSentSundayKey === dateKey) {
      return {
        sent: false,
        reason: "already_sent_this_sunday",
        sundayKey: dateKey,
      };
    }
  }

  const {
    payload,
    contactsCount,
    counselingCount,
    pastorMsgCount,
    chatInteractionCount,
  } = buildWeeklyReportPayload(state.contacts, now);

  try {
    await fetch(`https://formsubmit.co/ajax/${CHURCH_CONSTANTS.pastorEmail}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Origin: "https://batistafarol.org",
        Referer: "https://batistafarol.org/",
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error("Failed to send weekly report server-side:", err);
  }

  state.lastSentSundayKey = dateKey;
  state.lastSentAtIso = now.toISOString();
  // Clear all recorded messages/contacts immediately after sending the Sunday report
  state.contacts = [];
  saveChatbotReportState(state);

  return {
    sent: true,
    reason: options.force ? "forced_dispatch" : "sunday_scheduled_dispatch",
    sundayKey: dateKey,
    reportPayload: payload,
    stats: {
      contactsCount,
      counselingCount,
      pastorMsgCount,
      chatInteractionCount,
    },
  };
}
