import crypto from "crypto";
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

type EncryptedDiskEnvelope = {
  version: 1;
  algorithm: "aes-256-gcm";
  iv: string;
  authTag: string;
  ciphertext: string;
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

/**
 * Derives a 256-bit (32-byte) key for AES-256-GCM encryption at rest.
 */
function getEncryptionKey(): Buffer {
  const secretMaterial =
    process.env.CHATBOT_ENCRYPTION_KEY ||
    process.env.OPENROUTER_API_KEY ||
    process.env.NVIDIA_API_KEY ||
    "ibfarol-default-server-vault-key-2026";
  return crypto
    .createHash("sha256")
    .update(`ibfarol-aes-256-gcm::${secretMaterial}`)
    .digest();
}

function encryptState(state: ChatbotReportState): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(state);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  const envelope: EncryptedDiskEnvelope = {
    version: 1,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  };

  return JSON.stringify(envelope);
}

function decryptState(rawContent: string): ChatbotReportState | null {
  try {
    const parsed = JSON.parse(rawContent);

    // Handle encrypted AES-256-GCM envelope
    if (
      parsed &&
      parsed.version === 1 &&
      parsed.algorithm === "aes-256-gcm" &&
      typeof parsed.iv === "string" &&
      typeof parsed.authTag === "string" &&
      typeof parsed.ciphertext === "string"
    ) {
      const key = getEncryptionKey();
      const iv = Buffer.from(parsed.iv, "base64");
      const authTag = Buffer.from(parsed.authTag, "base64");
      const ciphertext = Buffer.from(parsed.ciphertext, "base64");

      const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString("utf8");

      const state = JSON.parse(decrypted) as ChatbotReportState;
      if (state && Array.isArray(state.contacts)) {
        return {
          lastSentSundayKey: state.lastSentSundayKey || null,
          lastSentAtIso: state.lastSentAtIso || null,
          contacts: state.contacts,
        };
      }
      return null;
    }

    // Migrate legacy plaintext format if encountered
    if (parsed && Array.isArray(parsed.contacts)) {
      return {
        lastSentSundayKey: parsed.lastSentSundayKey || null,
        lastSentAtIso: parsed.lastSentAtIso || null,
        contacts: parsed.contacts,
      };
    }
  } catch {
    // Decryption or parse failure
  }
  return null;
}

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
    paths.push(path.join(process.cwd(), ".data", "chatbot-contacts.enc.json"));
  } catch {
    // ignore
  }
  try {
    paths.push(path.join(os.tmpdir(), "ibfarol-chatbot-contacts.enc.json"));
  } catch {
    // ignore
  }
  return paths;
}

function getLegacyPlaintextPaths(): string[] {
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

function removeLegacyPlaintextFiles(): void {
  for (const legacyPath of getLegacyPlaintextPaths()) {
    try {
      if (fs.existsSync(legacyPath)) {
        fs.unlinkSync(legacyPath);
      }
    } catch {
      // ignore
    }
  }
}

function readStateFromDisk(): ChatbotReportState | null {
  removeLegacyPlaintextFiles();
  for (const filePath of getStorageFilePaths()) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf8");
        const state = decryptState(raw);
        if (state) {
          return state;
        }
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

function writeStateToDisk(state: ChatbotReportState): void {
  removeLegacyPlaintextFiles();
  const encryptedPayload = encryptState(state);
  let wrotePrimary = false;

  for (const filePath of getStorageFilePaths()) {
    try {
      if (!wrotePrimary) {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(filePath, encryptedPayload, { encoding: "utf8", mode: 0o600 });
        wrotePrimary = true;
      } else if (fs.existsSync(filePath)) {
        // Keep secondary fallback path in sync or remove stale copies
        fs.writeFileSync(filePath, encryptedPayload, { encoding: "utf8", mode: 0o600 });
      }
    } catch {
      // Fall back to next path (e.g. os.tmpdir() on serverless read-only root)
    }
  }
}

/**
 * Permanently wipes all stored contact records from memory and all server disk locations,
 * keeping only the encrypted timestamp marker that this Sunday's report was already sent.
 */
export function purgeAllContactsFromServer(sundayKey: string, sentAtIso: string): void {
  const cleanState: ChatbotReportState = {
    lastSentSundayKey: sundayKey,
    lastSentAtIso: sentAtIso,
    contacts: [],
  };

  globalThis.__ibfarolChatbotReportState = cleanState;
  removeLegacyPlaintextFiles();

  // Delete all existing storage files first so no residual ciphertext blocks remain
  for (const filePath of getStorageFilePaths()) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore
    }
  }

  // Write fresh encrypted state with empty contacts array
  writeStateToDisk(cleanState);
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

  // Permanently delete all recorded messages/contacts from memory and all server files
  purgeAllContactsFromServer(dateKey, now.toISOString());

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
