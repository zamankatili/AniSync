import type { ChatMessage } from './chatTypes';
import { toDateSafe } from './utils';

export type ChatStorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const resolveStorage = (storage?: ChatStorageLike | null): ChatStorageLike | null => {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

export const lastVisitStorageKey = (roomId: string): string =>
  `anisync_chat_last_visit_${roomId}`;

/** Odanın önceki ziyaret zamanı (ms). Depolama kapalıysa 0. */
export function readLastVisit(
  roomId: string,
  storage?: ChatStorageLike | null,
): number {
  const store = resolveStorage(storage);
  if (!store) return 0;
  try {
    const value = Number(store.getItem(lastVisitStorageKey(roomId)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

/** Tüm odalar için önceki ziyaret damgaları. */
export function readLastVisits(
  roomIds: string[],
  storage?: ChatStorageLike | null,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const roomId of roomIds) {
    result[roomId] = readLastVisit(roomId, storage);
  }
  return result;
}

/**
 * Odayı "şimdi ziyaret edildi" olarak işaretler ve **önceki** damgayı döner.
 * Çağıran taraf önceki değeri "son ziyaretinden beri" çizgisi için kullanır.
 */
export function markRoomVisited(
  roomId: string,
  now: number = Date.now(),
  storage?: ChatStorageLike | null,
): number {
  const previous = readLastVisit(roomId, storage);
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(lastVisitStorageKey(roomId), String(now));
    } catch {
      // Depolama kapalı — ayırıcı bir sonraki açılışta görünmez.
    }
  }
  return previous;
}

export interface ChatRoomOverview {
  last: ChatMessage | null;
  lastAt: number;
  unread: number;
}

// ─── Oda özetleri (chatRoomSummaries denormalizasyonu) ─────────────

/**
 * `chatRoomSummaries/{roomId}` dokümanı: son mesaj önizlemesi ve toplam
 * mesaj sayısı. Gönderimde mesajla aynı batch'te yazılır; oda listesi
 * önizlemesi ve okunmamış sayısı buradan türetilir.
 */
export interface ChatRoomSummaryData {
  roomId: string;
  lastMessageId: string;
  lastText: string;
  lastUid: string;
  lastName: string;
  lastAvatar?: string;
  /** Firestore Timestamp'i; okunurken ms'ye çevrilir. */
  lastMessageAt: unknown;
  messageCount: number;
}

/** Oda bazında "buraya kadar okundu" sayacı (cihazda saklanır). */
export interface RoomReadState {
  readTotal: number;
  /** Okuma damgasından sonra bu cihazdan gönderilen kendi mesajları. */
  ownSinceRead: number;
}

export const roomReadStorageKey = (roomId: string): string =>
  `anisync_chat_read_${roomId}`;

export function readRoomReadState(
  roomId: string,
  storage?: ChatStorageLike | null,
): RoomReadState {
  const fallback: RoomReadState = { readTotal: 0, ownSinceRead: 0 };
  const store = resolveStorage(storage);
  if (!store) return fallback;
  try {
    const raw = store.getItem(roomReadStorageKey(roomId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<RoomReadState>;
    return {
      readTotal: Number.isFinite(parsed.readTotal) && (parsed.readTotal ?? 0) > 0 ? (parsed.readTotal as number) : 0,
      ownSinceRead:
        Number.isFinite(parsed.ownSinceRead) && (parsed.ownSinceRead ?? 0) > 0 ? (parsed.ownSinceRead as number) : 0,
    };
  } catch {
    return fallback;
  }
}

export function readAllRoomReadStates(
  roomIds: string[],
  storage?: ChatStorageLike | null,
): Record<string, RoomReadState> {
  const result: Record<string, RoomReadState> = {};
  for (const roomId of roomIds) result[roomId] = readRoomReadState(roomId, storage);
  return result;
}

/** Odayı güncel toplam ile okundu işaretler; kendi-sonrası sayacını sıfırlar. */
export function markRoomReadTotal(
  roomId: string,
  total: number,
  storage?: ChatStorageLike | null,
): RoomReadState {
  const state: RoomReadState = { readTotal: Math.max(0, Math.floor(total) || 0), ownSinceRead: 0 };
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(roomReadStorageKey(roomId), JSON.stringify(state));
    } catch {
      // Depolama kapalı — okundu damgası kalıcı olmaz.
    }
  }
  return state;
}

/** Kendi gönderimden sonra okunmamış sayısını şişirmemek için sayacı artırır. */
export function recordOwnRoomSend(
  roomId: string,
  storage?: ChatStorageLike | null,
): RoomReadState {
  const prev = readRoomReadState(roomId, storage);
  const state: RoomReadState = { readTotal: prev.readTotal, ownSinceRead: prev.ownSinceRead + 1 };
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(roomReadStorageKey(roomId), JSON.stringify(state));
    } catch {
      // Depolama kapalı — sayaç oturumluk hafızada kalır.
    }
  }
  return state;
}

/**
 * Özetten okunmamış sayısı: toplam − okundu − okundu-sonrası kendi
 * mesajlarım. Negatife düşmez.
 */
export function unreadFromSummary(
  summary: Pick<ChatRoomSummaryData, 'messageCount'>,
  readState: RoomReadState | undefined,
): number {
  const total = Number.isFinite(summary.messageCount) ? summary.messageCount : 0;
  const read = readState?.readTotal ?? 0;
  const own = readState?.ownSinceRead ?? 0;
  return Math.max(0, total - read - own);
}

/**
 * Özet listesinden oda görünümü kurar. `last` alanı ChatRoomRail'in
 * beklediği ChatMessage biçimine özetten sentetik olarak üretilir.
 */
export function buildOverviewFromSummaries(
  summaries: ChatRoomSummaryData[],
  readStates: Record<string, RoomReadState>,
  _myUid?: string | null,
): Record<string, ChatRoomOverview> {
  const overview: Record<string, ChatRoomOverview> = {};
  for (const summary of summaries) {
    const roomId = summary.roomId || 'genel';
    const date = toDateSafe(summary.lastMessageAt);
    const lastAt = date ? date.getTime() : 0;
    const last: ChatMessage = {
      id: summary.lastMessageId,
      roomId,
      uid: summary.lastUid,
      name: summary.lastName,
      avatar: summary.lastAvatar ?? '',
      text: summary.lastText,
      createdAt: lastAt,
    } as ChatMessage;
    overview[roomId] = {
      last,
      lastAt,
      unread: unreadFromSummary(summary, readStates[roomId]),
    };
  }
  return overview;
}

/**
 * Oda listesi için son mesaj + okunmamış sayısı.
 *
 * Girdi `globalChat` üzerindeki sınırlı (son N) bir dinleyicidir; bu yüzden
 * sayı bir üst sınırdır, "tam okunmamış" iddiası taşımaz.
 */
export function buildRoomOverview(
  messages: ChatMessage[],
  lastVisits: Record<string, number>,
  myUid?: string | null,
): Record<string, ChatRoomOverview> {
  const overview: Record<string, ChatRoomOverview> = {};

  for (const msg of messages) {
    if (msg.isLocal) continue;
    const date = toDateSafe(msg.createdAt);
    if (!date) continue;
    const ms = date.getTime();
    const roomId = msg.roomId || 'genel';
    const entry = overview[roomId] ?? { last: null, lastAt: 0, unread: 0 };

    if (ms >= entry.lastAt) {
      entry.last = msg;
      entry.lastAt = ms;
    }

    const visitedAt = lastVisits[roomId] ?? 0;
    if (ms > visitedAt && (!myUid || msg.uid !== myUid)) {
      entry.unread += 1;
    }

    overview[roomId] = entry;
  }

  return overview;
}
