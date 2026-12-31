import { create } from 'zustand';
import {
  collection, doc, onSnapshot, updateDoc, addDoc, setDoc, deleteDoc,
  serverTimestamp, query, orderBy, limit
} from 'firebase/firestore';
import { db } from '../firebase';
import { FALLBACK_ANIME_COVER } from '../lib/utils';
import { useToastStore } from './useToastStore';
import i18n from '../i18n';
import { 
  WatchPartyRoomData, WatchPartyMessage, FloatingReaction,
  REACTION_TYPES, extractYouTubeId
} from '../data/watchPartySeed';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Oda kodu: ANM- + 6 karakter (31^6 ≈ 887M kombinasyon; eski 100-999 aralığı
 * yalnız 900 olasılık veriyordu). Belirsiz karakterler (0/O/1/I/L) dışlandı.
 * crypto.getRandomValues yoksa Math.random'a düşülür (güvenli bağlam dışı).
 */
function generateRoomCode(): string {
  const length = 6;
  let code = '';
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    // Modulo yanlılığı olmasın diye reddetme örneklemesi: 256 % 31 = 8 artık
    // verdiği için 248 üstü baytlar atlanır.
    const limit = 256 - (256 % ROOM_CODE_ALPHABET.length);
    while (code.length < length) {
      const bytes = new Uint8Array(16);
      cryptoObj.getRandomValues(bytes);
      for (const byte of bytes) {
        if (byte >= limit) continue;
        code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
        if (code.length === length) break;
      }
    }
  } else {
    while (code.length < length) {
      code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
    }
  }
  return `ANM-${code}`;
}

/**
 * Oda içi presence dokümanı (`watchPartyRooms/{id}/presence/{uid}`).
 * `at` sunucu zamanı (epoch ms'e çevrilmiş hâliyle state'e taşınır);
 * kural `at == request.time` zorlar.
 */
export interface WatchPartyPresence {
  uid: string;
  name: string;
  at: number;
}

/** Kendi kalp atışımın aralığı; liste tazeliği bunun 3 katı pencereyle sayılır. */
export const PRESENCE_HEARTBEAT_MS = 30_000;
export const PRESENCE_FRESH_MS = 90_000;

interface WatchPartyState {
  rooms: WatchPartyRoomData[];
  activeRoom: WatchPartyRoomData | null;
  messages: WatchPartyMessage[];
  reactions: FloatingReaction[];
  presence: WatchPartyPresence[];
  isLoading: boolean;
  roomsError: boolean;
  userOffsetSeconds: number; // difference between local player and host time
  isSynced: boolean;
  
  // Actions
  fetchRooms: () => () => void;
  joinRoom: (roomId: string, user: { uid: string; displayName?: string | null; photoURL?: string | null }) => () => void;
  leaveRoom: () => void;
  createRoom: (roomData: Partial<WatchPartyRoomData>, user: { uid: string; displayName?: string | null; photoURL?: string | null }) => Promise<string>;
  togglePlayPause: (roomId: string, isPlaying: boolean, currentTime: number) => Promise<void>;
  seekTo: (roomId: string, newTime: number) => Promise<void>;
  toggleLock: (roomId: string, isLocked: boolean) => Promise<void>;
  sendMessage: (roomId: string, user: { uid: string; displayName?: string | null; photoURL?: string | null }, text: string, currentVideoTime?: number) => Promise<void>;
  sendReaction: (roomId: string, user: { uid: string; displayName?: string | null }, reactionId: string) => Promise<void>;
  syncWithHost: (hostTime: number) => void;
}

/** Kural (non-host senkron): currentTime int ve 0..86400 aralığında olmalı. */
function clampSyncTime(value: number): number {
  const floored = Math.floor(value);
  if (!Number.isFinite(floored)) return 0;
  return Math.max(0, Math.min(86400, floored));
}

/** Misafir uid kurallarla yazamaz; presence da sessizce atlanır (dürüst UI). */
function isGuestUid(uid: string): boolean {
  return !uid || uid.startsWith('guest-');
}

/** Firestore Timestamp / sayı → epoch ms; tanınmayan değer 0 (bayat sayılır). */
function presenceMillis(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const maybe = value as { toMillis?: unknown; seconds?: unknown } | null;
  if (maybe && typeof maybe.toMillis === 'function') {
    const ms = (maybe.toMillis as () => number)();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (maybe && typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
    return maybe.seconds * 1000;
  }
  return 0;
}

let presenceTimer: ReturnType<typeof setInterval> | null = null;
let presenceTarget: { roomId: string; uid: string } | null = null;

function writePresence(roomId: string, uid: string, rawName: string): Promise<void> {
  const name = (rawName.trim() || 'Anonim').slice(0, 80);
  return setDoc(doc(db, 'watchPartyRooms', roomId, 'presence', uid), {
    uid,
    name,
    at: serverTimestamp(),
  }, { merge: true }).catch((err) => {
    // Kurallar henüz yayınlanmadıysa/geçici hata varsa oda akışı bozulmaz;
    // liste o sırada dürüstçe "bilinen katılımcılar" fallback'ine düşer.
    console.warn('Watch party presence heartbeat failed:', err);
  });
}

/** Heartbeat'i durdurur ve çıkışta presence dokümanını siler (idempotent). */
function stopPresenceHeartbeat(): void {
  if (presenceTimer !== null) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
  const target = presenceTarget;
  presenceTarget = null;
  if (target) {
    void deleteDoc(doc(db, 'watchPartyRooms', target.roomId, 'presence', target.uid))
      .catch(() => undefined);
  }
}

export const useWatchPartyStore = create<WatchPartyState>((set, get) => ({
  rooms: [],
  activeRoom: null,
  messages: [],
  reactions: [],
  presence: [],
  isLoading: false,
  roomsError: false,
  userOffsetSeconds: 0,
  isSynced: true,

  fetchRooms: () => {
    set({ isLoading: true });
    const roomsCol = collection(db, 'watchPartyRooms');
    const q = query(roomsCol, orderBy('createdAt', 'desc'), limit(30));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (snapshot.empty) {
        // Topluluk odaları henüz yok — dürüst boş durum
        set({ rooms: [], isLoading: false, roomsError: false });
        return;
      }

      const firestoreRooms: WatchPartyRoomData[] = [];
      snapshot.forEach((d) => {
        const room = { id: d.id, ...d.data() } as WatchPartyRoomData;
        // Savunma katmanı: kurallar create'te isPrivate=false zorluyor; yine de
        // özel işaretli (eski/hatalı) kayıtlar lobide herkese listelenmez.
        if (room.isPrivate === true) return;
        firestoreRooms.push(room);
      });

      set({ rooms: firestoreRooms, isLoading: false, roomsError: false });
    }, (err) => {
      console.warn('WatchParty fetch error:', err);
      // Hata, boş lobiyle karıştırılmasın; mevcut liste varsa korunur.
      set({ isLoading: false, roomsError: true });
    });

    return unsubscribe;
  },

  joinRoom: (roomId: string, user) => {
    set({ isLoading: true, messages: [], reactions: [], presence: [] });
    // Önceki oturumun heartbeat'i kaldıysa temizle (çift interval yok).
    stopPresenceHeartbeat();

    const roomDocRef = doc(db, 'watchPartyRooms', roomId);

    // 2. Listen to room updates
    const unsubRoom = onSnapshot(roomDocRef, (snap) => {
      if (snap.exists()) {
        const data = { id: snap.id, ...snap.data() } as WatchPartyRoomData;
        set({ activeRoom: data, isLoading: false, roomsError: false });
      } else {
        set({ isLoading: false });
      }
    }, (err) => {
      console.warn('Room listener error:', err);
      set({ isLoading: false, roomsError: true });
    });

    // 3. Listen to messages
    const msgsCol = collection(db, 'watchPartyRooms', roomId, 'messages');
    const qMsgs = query(msgsCol, orderBy('createdAt', 'asc'), limit(60));
    const unsubMsgs = onSnapshot(qMsgs, (snap) => {
      const list: WatchPartyMessage[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as WatchPartyMessage);
      });
      set({ messages: list });
    }, (err) => {
      console.warn('Messages listener error:', err);
    });

    // 4. Listen to reactions
    const reactCol = collection(db, 'watchPartyRooms', roomId, 'reactions');
    const qReact = query(reactCol, orderBy('createdAt', 'desc'), limit(20));
    const unsubReact = onSnapshot(qReact, (snap) => {
      const list: FloatingReaction[] = [];
      const now = Date.now();
      snap.forEach((d) => {
        const item = { id: d.id, ...d.data() } as FloatingReaction;
        // Keep reactions from the last 12 seconds
        if (now - (item.createdAt || 0) < 12000) {
          list.push(item);
        }
      });
      set({ reactions: list });
    }, (err) => {
      console.warn('Reactions listener error:', err);
    });

    // 5. Listen to presence (yalnız oda içi liste kullanır; lobide sayı yok)
    const presenceCol = collection(db, 'watchPartyRooms', roomId, 'presence');
    const unsubPresence = onSnapshot(presenceCol, (snap) => {
      const list: WatchPartyPresence[] = [];
      snap.forEach((d) => {
        const data = d.data() as { uid?: unknown; name?: unknown; at?: unknown };
        const uid = typeof data.uid === 'string' && data.uid ? data.uid : d.id;
        list.push({
          uid,
          name: typeof data.name === 'string' && data.name ? data.name : uid,
          at: presenceMillis(data.at),
        });
      });
      set({ presence: list });
    }, (err) => {
      console.warn('Presence listener error:', err);
      // Dinleyici kurulamazsa liste boş kalır; UI bilinen katılımcılara düşer.
      set({ presence: [] });
    });

    // Kendi kalp atışım: girişte hemen + 30 sn'de bir. Misafir sessizce atlar.
    if (!isGuestUid(user.uid)) {
      presenceTarget = { roomId, uid: user.uid };
      const displayName = user.displayName || 'Anonim';
      void writePresence(roomId, user.uid, displayName);
      presenceTimer = setInterval(() => {
        void writePresence(roomId, user.uid, displayName);
      }, PRESENCE_HEARTBEAT_MS);
    }

    return () => {
      unsubRoom();
      unsubMsgs();
      unsubReact();
      unsubPresence();
      stopPresenceHeartbeat();
    };
  },

  leaveRoom: () => {
    stopPresenceHeartbeat();
    set({ activeRoom: null, messages: [], reactions: [], presence: [] });
  },

  createRoom: async (roomData, user) => {
    // Kurallar gerçek Auth uid ister; misafir uid ile oda açma, dürüstçe reddet.
    if (!user.uid || user.uid.startsWith('guest-')) {
      throw new Error('LOGIN_REQUIRED');
    }
    const youtubeId = extractYouTubeId(roomData.videoUrl || '');
    const randomCode = generateRoomCode();
    const newRoom: Omit<WatchPartyRoomData, 'id'> = {
      // Kural: title/animeTitle <= 200 karakter; payload burada garanti edilir.
      title: (roomData.title || 'Anime Birlikte İzleme Odası').slice(0, 200),
      animeTitle: (roomData.animeTitle || 'Seçili Anime').slice(0, 200),
      animeImage: roomData.animeImage || FALLBACK_ANIME_COVER,
      animeId: roomData.animeId ?? 0,
      videoUrl: roomData.videoUrl || 'https://www.youtube.com/watch?v=4d_Jd2zY3jY',
      youtubeId: youtubeId || '4d_Jd2zY3jY',
      hostId: user.uid,
      hostName: user.displayName || 'AnimeSever',
      hostAvatar: user.displayName || 'Otaku',
      isPlaying: false,
      currentTime: 0,
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      // participantCount yazılmaz: alan hep 1 kalıyordu (bayat sayaç); kurallar
      // artık zorunlu tutmuyor, eski istemcilerin alanı hâlâ kabul edilir.
      // Modal'daki kilit seçeneği önceden yok sayılıyordu (hep false yazılıyordu).
      isLocked: roomData.isLocked || false,
      isPrivate: roomData.isPrivate || false,
      roomCode: randomCode,
      category: roomData.category || 'fragman',
      description: roomData.description || 'Toplulukla birlikte heyecan dolu sahneleri izliyoruz!'
    };

    try {
      const docRef = await addDoc(collection(db, 'watchPartyRooms'), newRoom);
      return docRef.id;
    } catch (err) {
      // Firestore'a yazılmayan oda için sahte ID üretmiyoruz; katılım yine
      // var olmayan bir dokümanı dinlerdi. Modal dürüst hata göstersin.
      console.warn('Could not save watch party room to Firestore:', err);
      throw err;
    }
  },

  togglePlayPause: async (roomId: string, isPlaying: boolean, currentTime: number) => {
    const roomRef = doc(db, 'watchPartyRooms', roomId);
    const updateData = {
      isPlaying,
      currentTime: clampSyncTime(currentTime),
      updatedAt: new Date().toISOString()
    };

    // Optimistic update; yazım reddedilirse geri al (örn. kilitli oda) —
    // yoksa yerel oynatıcı sunucudan kopuk "senkron" sanılır.
    const prevRoom = get().activeRoom?.id === roomId ? get().activeRoom : null;
    set((state) => {
      if (state.activeRoom && state.activeRoom.id === roomId) {
        return { activeRoom: { ...state.activeRoom, ...updateData } };
      }
      return state;
    });

    try {
      await updateDoc(roomRef, updateData);
    } catch (err) {
      if (prevRoom) set({ activeRoom: prevRoom });
      useToastStore.getState().addToast(i18n.t('watch_party_sync_failed'), 'error');
      console.warn('Firestore togglePlay error:', err);
    }
  },

  seekTo: async (roomId: string, newTime: number) => {
    const roomRef = doc(db, 'watchPartyRooms', roomId);
    const updateData = {
      currentTime: clampSyncTime(newTime),
      updatedAt: new Date().toISOString()
    };

    const prevRoom = get().activeRoom?.id === roomId ? get().activeRoom : null;
    set((state) => {
      if (state.activeRoom && state.activeRoom.id === roomId) {
        return { activeRoom: { ...state.activeRoom, ...updateData } };
      }
      return state;
    });

    try {
      await updateDoc(roomRef, updateData);
    } catch (err) {
      if (prevRoom) set({ activeRoom: prevRoom });
      useToastStore.getState().addToast(i18n.t('watch_party_sync_failed'), 'error');
      console.warn('Firestore seek error:', err);
    }
  },

  toggleLock: async (roomId: string, isLocked: boolean) => {
    const roomRef = doc(db, 'watchPartyRooms', roomId);
    const prevRoom = get().activeRoom?.id === roomId ? get().activeRoom : null;
    set((state) => {
      if (state.activeRoom && state.activeRoom.id === roomId) {
        return { activeRoom: { ...state.activeRoom, isLocked } };
      }
      return state;
    });
    try {
      await updateDoc(roomRef, { isLocked });
    } catch (err) {
      if (prevRoom) set({ activeRoom: prevRoom });
      useToastStore.getState().addToast(i18n.t('watch_party_lock_failed'), 'error');
      console.warn('Firestore toggleLock error:', err);
    }
  },

  sendMessage: async (roomId: string, user, text: string, currentVideoTime?: number) => {
    if (!text.trim()) return;
    // Misafir uid kural uyumu yok; yazmayı sessizce yutmak yerine hiç başlatma.
    if (!user.uid || user.uid.startsWith('guest-')) return;

    const newMsg: Omit<WatchPartyMessage, 'id'> = {
      roomId,
      uid: user.uid,
      userName: user.displayName || i18n.t('watch_party_default_anonymous'),
      userAvatar: user.photoURL || user.displayName || 'Otaku',
      text: text.trim(),
      // Firestore SDK `undefined` alanı reddeder; alan yoksa hiç gönderme.
      ...(currentVideoTime != null
        ? { videoTimestamp: Math.min(86400, Math.max(0, Math.floor(currentVideoTime))) }
        : {}),
      createdAt: new Date().toISOString(),
      isHost: get().activeRoom?.hostId === user.uid
    };

    // Optimistic local add
    const tempId = 'msg-' + Date.now();
    set((st) => ({
      messages: [...st.messages, { id: tempId, ...newMsg }]
    }));

    try {
      await addDoc(collection(db, 'watchPartyRooms', roomId, 'messages'), {
        ...newMsg,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      // Yazım reddedilirse (örn. misafir uid / kural) iyimser mesajı geri al;
      // "gönderilmiş" gibi görünmesin.
      set((st) => ({ messages: st.messages.filter((m) => m.id !== tempId) }));
      useToastStore.getState().addToast(i18n.t('watch_party_message_failed'), 'error');
      console.warn('Could not post room message to Firestore:', err);
    }
  },

  sendReaction: async (roomId: string, user, reactionId: string) => {
    if (!user.uid || user.uid.startsWith('guest-')) return;
    const foundType = REACTION_TYPES.find(r => r.id === reactionId) || REACTION_TYPES[0];
    const xOffset = Math.floor(15 + Math.random() * 70); // 15% to 85% width

    const reactionPayload: FloatingReaction = {
      id: 'react-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      roomId,
      uid: user.uid,
      userName: user.displayName || i18n.t('watch_party_default_viewer'),
      emoji: foundType.emoji,
      label: foundType.label,
      color: foundType.color,
      createdAt: Date.now(),
      xOffset
    };

    // Immediately trigger locally
    set((st) => ({
      reactions: [...st.reactions.slice(-15), reactionPayload]
    }));

    try {
      await addDoc(collection(db, 'watchPartyRooms', roomId, 'reactions'), {
        ...reactionPayload,
        serverTime: serverTimestamp()
      });
    } catch (err) {
      set((st) => ({ reactions: st.reactions.filter((r) => r.id !== reactionPayload.id) }));
      useToastStore.getState().addToast(i18n.t('watch_party_reaction_failed'), 'error');
      console.warn('Firestore reaction add error:', err);
    }
  },

  syncWithHost: (hostTime: number) => {
    set({ userOffsetSeconds: 0, isSynced: true });
  }
}));
