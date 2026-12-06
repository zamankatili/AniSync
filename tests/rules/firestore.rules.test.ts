import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  doc,
  setDoc,
  updateDoc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';

/**
 * firestore.rules emülatör testleri — Wave E sertleştirmesinin canlı
 * karşılığı. Koşmak için: `npm run test:rules` (Java 21 + firebase-tools).
 * Varsayılan `npm test` bu dosyayı kapsamaz (vitest.config.ts exclude).
 */

let testEnv: RulesTestEnvironment;

const aliceCtx = () => testEnv.authenticatedContext('alice');
const bobCtx = () => testEnv.authenticatedContext('bob');
const anonCtx = () => testEnv.unauthenticatedContext();
const bootstrapAdminCtx = () =>
  testEnv.authenticatedContext('boss', {
    email: 'zamankatilii@gmail.com',
    email_verified: true,
  });

/** Kuralları bypass ederek tohum verisi yazar. */
async function seed(path: string, data: Record<string, unknown>) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const ref = (doc as (...args: unknown[]) => ReturnType<typeof doc>)(db, ...path.split('/'));
    await setDoc(ref, data);
  });
}

beforeAll(async () => {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:9199';
  const [host, portStr] = emulatorHost.split(':');
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-anisync',
    firestore: {
      rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      host: host || '127.0.0.1',
      port: Number(portStr || '9199'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('users/{uid} — rol/ban koruması', () => {
  it('kendi profilini rolsüz oluşturabilir; rolü atanmış oluşturma reddedilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'users', 'alice'), { name: 'Alice' }));
    await assertFails(setDoc(doc(db, 'users', 'alice2'), { name: 'X', role: 'admin' }));
  });

  it('sahibi rol alanına dokunamaz, başka kullanıcıyı güncelleyemez', async () => {
    await seed('users/alice', { name: 'Alice' });
    const db = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(db, 'users', 'alice'), { name: 'Alicia' }));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { role: 'admin' }));
    await assertFails(updateDoc(doc(db, 'users', 'bob'), { name: 'Hacked' }));
  });

  it('bootstrap admin ban alanlarını değiştirebilir ama sıradan kullanıcı değiştiremez', async () => {
    await seed('users/bob', { name: 'Bob' });
    const adminDb = bootstrapAdminCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(adminDb, 'users', 'bob'), { banUntil: Date.now() + 60_000 })
    );
    const aliceDb = aliceCtx().firestore();
    await assertFails(
      updateDoc(doc(aliceDb, 'users', 'bob'), { banReason: 'spam' })
    );
  });

  it('banlı kullanıcı topluluk yazısı yazamaz', async () => {
    await seed('users/carol', { name: 'Carol', banUntil: Date.now() + 3_600_000 });
    const db = testEnv.authenticatedContext('carol').firestore();
    await assertFails(
      setDoc(doc(db, 'globalChat', 'm1'), {
        text: 'merhaba',
        roomId: 'general',
        uid: 'carol',
        name: 'Carol',
        avatar: '',
        createdAt: serverTimestamp(),
      })
    );
  });

  it('herkes kullanıcı profilini okuyabilir', async () => {
    await seed('users/alice', { name: 'Alice' });
    await assertSucceeds(getDoc(doc(anonCtx().firestore(), 'users', 'alice')));
  });
});

describe('globalChat — alan/uzunluk/uid doğrulaması', () => {
  const validMsg = {
    text: 'Köşede selamlar',
    roomId: 'general',
    uid: 'alice',
    name: 'Alice',
    avatar: '',
    createdAt: serverTimestamp(),
  };

  it('geçerli mesajı kabul eder', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'globalChat', 'm1'), validMsg));
  });

  it('başkasının uid\'siyle mesajı reddeder', async () => {
    const db = bobCtx().firestore();
    await assertFails(setDoc(doc(db, 'globalChat', 'm2'), validMsg));
  });

  it('500 karakter üstünü ve beklenmedik alanı reddeder', async () => {
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'globalChat', 'm3'), { ...validMsg, text: 'x'.repeat(501) })
    );
    await assertFails(
      setDoc(doc(db, 'globalChat', 'm4'), { ...validMsg, admin: true })
    );
  });

  it('anonim mesajı reddeder', async () => {
    const db = anonCtx().firestore();
    await assertFails(setDoc(doc(db, 'globalChat', 'm5'), validMsg));
  });
});

describe('polls — sayaç güncellemesi yalnız votes ile sınırlı', () => {
  beforeEach(async () => {
    await seed('polls/p1', { title: 'En iyi?', votes: { a: 0, b: 0 } });
  });

  it('sıradan kullanıcı anket oluşturamaz; bootstrap admin oluşturur', async () => {
    await assertFails(
      setDoc(doc(aliceCtx().firestore(), 'polls', 'p2'), { title: 'Yeni?', votes: {} })
    );
    await assertSucceeds(
      setDoc(doc(bootstrapAdminCtx().firestore(), 'polls', 'p2'), { title: 'Yeni?', votes: {} })
    );
  });

  it('imzalı kullanıcı yalnız votes artırabilir; yeni seçenek anahtarı ekleyemez', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 1, b: 0 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 1, b: 0, c: 9 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { title: 'Kurcalandı' }));
  });

  it('oy kaydı yalnız kendi uid\'sine yazılabilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'polls', 'p1', 'votes', 'alice'), { optionId: 'a' }));
    await assertFails(setDoc(doc(db, 'polls', 'p1', 'votes', 'bob'), { optionId: 'a' }));
  });
});

describe('reports — hedef yolu ve sebep doğrulaması', () => {
  const validReport = {
    targetPath: 'globalChat/abc123',
    reason: 'spam',
    reportedBy: 'alice',
    status: 'open',
    createdAt: serverTimestamp(),
  };

  it('geçerli raporu kabul eder', async () => {
    await assertSucceeds(setDoc(doc(aliceCtx().firestore(), 'reports', 'r1'), validReport));
  });

  it('bilinmeyen hedef koleksiyonunu ve geçersiz sebebi reddeder', async () => {
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'reports', 'r2'), { ...validReport, targetPath: 'secrets/x' })
    );
    await assertFails(
      setDoc(doc(db, 'reports', 'r3'), { ...validReport, reason: 'beğenmedim' })
    );
    await assertFails(
      setDoc(doc(db, 'reports', 'r4'), { ...validReport, reportedBy: 'bob' })
    );
  });
});

describe('socialFeed beğenileri — tam +/-1 kuralı', () => {
  beforeEach(async () => {
    await seed('socialFeed/s1', {
      userId: 'alice',
      userName: 'Alice',
      likes: 0,
      likedBy: [],
      reviewText: '',
      createdAt: new Date(),
    });
  });

  it('başka kullanıcı +1 beğeni yapabilir, +5 yapamaz', async () => {
    const db = bobCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(db, 'socialFeed', 's1'), { likes: 1, likedBy: ['bob'] })
    );
    await assertFails(
      updateDoc(doc(db, 'socialFeed', 's1'), { likes: 5, likedBy: ['bob'] })
    );
  });

  it('sahibi kendi gönderisini oluşturabilir; başkasının adıyla oluşturamaz', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'socialFeed', 's2'), {
        userId: 'alice',
        userName: 'Alice',
        likes: 0,
        likedBy: [],
        reviewText: 'güzel',
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, 'socialFeed', 's3'), {
        userId: 'bob',
        userName: 'Alice',
        likes: 0,
        likedBy: [],
        reviewText: 'taklit',
        createdAt: serverTimestamp(),
      })
    );
  });
});

describe('animeRatings — aralık doğrulaması', () => {
  it('özet ve tekil oy aralık dışı değerleri reddeder', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 4.5, totalRatings: 2, sumRatings: 9 })
    );
    await assertFails(
      setDoc(doc(db, 'animeRatings', 'a2'), { averageRating: 9, totalRatings: 1 })
    );
    await assertSucceeds(setDoc(doc(db, 'animeRatings', 'a1', 'ratings', 'alice'), { rating: 5 }));
    await assertFails(setDoc(doc(db, 'animeRatings', 'a1', 'ratings', 'alice'), { rating: 9 }));
  });
});

describe('sharedLives mumları — yalnız +1 artırabilir', () => {
  beforeEach(async () => {
    await seed('sharedLives/l1', { userId: 'alice', candles: 0 });
  });

  it('başkası mumu +1 artırabilir, +5 yapamaz', async () => {
    const db = bobCtx().firestore();
    await assertSucceeds(updateDoc(doc(db, 'sharedLives', 'l1'), { candles: 1 }));
    await assertFails(updateDoc(doc(db, 'sharedLives', 'l1'), { candles: 5 }));
    expect(true).toBe(true);
  });
});

describe('chatRoomSummaries — batch özet yazımı', () => {
  const validSummary = (overrides: Record<string, unknown> = {}) => ({
    roomId: 'genel',
    lastMessageId: 'm1',
    lastText: 'selam köşe',
    lastUid: 'alice',
    lastName: 'Alice',
    lastAvatar: '',
    lastMessageAt: serverTimestamp(),
    messageCount: 1,
    ...overrides,
  });

  it('kendi adına oluşturabilir; başkasının uid\'siyle oluşturamaz', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'chatRoomSummaries', 'genel'), validSummary()));
    await assertFails(
      setDoc(doc(db, 'chatRoomSummaries', 'genel-2'), validSummary({ roomId: 'genel-2', lastUid: 'bob' }))
    );
  });

  it('gönderim güncellemesi sayacı yalnız +1 yapabilir; +5 reddedilir', async () => {
    await seed('chatRoomSummaries/genel', validSummary({ lastMessageAt: new Date(), messageCount: 3 }));
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'chatRoomSummaries', 'genel'), validSummary({ lastMessageId: 'm2', messageCount: 4 }), { merge: true })
    );
    await assertFails(
      setDoc(doc(db, 'chatRoomSummaries', 'genel'), validSummary({ lastMessageId: 'm3', messageCount: 9 }), { merge: true })
    );
  });

  it('silme yeniden hesabı sayacı -1 yapabilir (öncülden)', async () => {
    await seed('chatRoomSummaries/genel', validSummary({ lastMessageAt: new Date(), messageCount: 4 }));
    const db = aliceCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(db, 'chatRoomSummaries', 'genel'), {
        lastMessageId: 'm0',
        lastText: 'önceki mesaj',
        lastUid: 'bob',
        lastName: 'Bob',
        lastMessageAt: serverTimestamp(),
        messageCount: 3,
      })
    );
  });

  it('özeti yalnız son gönderen veya admin silebilir; anonim yazamaz', async () => {
    await seed('chatRoomSummaries/genel', validSummary({ lastMessageAt: new Date() }));
    await assertFails(setDoc(doc(anonCtx().firestore(), 'chatRoomSummaries', 'x'), validSummary({ roomId: 'x' })));
    const { deleteDoc } = await import('firebase/firestore');
    await assertFails(deleteDoc(doc(bobCtx().firestore(), 'chatRoomSummaries', 'genel')));
    await assertSucceeds(deleteDoc(doc(aliceCtx().firestore(), 'chatRoomSummaries', 'genel')));
  });

  it('roomId uyumsuzluğunu ve 140 karakter üstü önizlemeyi reddeder', async () => {
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'chatRoomSummaries', 'genel'), validSummary({ roomId: 'başka-oda' }))
    );
    await assertFails(
      setDoc(doc(db, 'chatRoomSummaries', 'genel'), validSummary({ lastText: 'x'.repeat(141) }))
    );
  });
});

describe('siteVisits — kaba ülke kodu', () => {
  it('yalnız zaman damgasını ve biçimi doğru ülke/bölge kodunu kabul eder', async () => {
    const db = anonCtx().firestore();
    await assertSucceeds(addDoc(collection(db, 'siteVisits'), { at: serverTimestamp() }));
    await assertSucceeds(
      addDoc(collection(db, 'siteVisits'), { at: serverTimestamp(), country: 'TR', region: '34' })
    );
  });

  it('küçük harfli kodu, bölgeyi tek başına ve IP alanını reddeder', async () => {
    const db = anonCtx().firestore();
    await assertFails(addDoc(collection(db, 'siteVisits'), { at: serverTimestamp(), country: 'tr' }));
    await assertFails(addDoc(collection(db, 'siteVisits'), { at: serverTimestamp(), region: '34' }));
    await assertFails(
      addDoc(collection(db, 'siteVisits'), { at: serverTimestamp(), country: 'TR', ip: '1.2.3.4' })
    );
    await assertFails(addDoc(collection(db, 'siteVisits'), { at: serverTimestamp(), country: 'XX' }));
  });
});

describe('watchPartyRooms — create/senkron/kilit/özel oda', () => {
  // İstemcinin createRoom payload'uyla bire bir aynı alan kümesi (19 alan).
  const validRoom = (overrides: Record<string, unknown> = {}) => ({
    title: 'Test Odası',
    animeTitle: 'Test Anime',
    animeImage: 'https://example.com/cover.jpg',
    animeId: 0,
    videoUrl: 'https://www.youtube.com/watch?v=4d_Jd2zY3jY',
    youtubeId: '4d_Jd2zY3jY',
    hostId: 'alice',
    hostName: 'Alice',
    hostAvatar: 'Alice',
    isPlaying: false,
    currentTime: 0,
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    participantCount: 1,
    isLocked: false,
    isPrivate: false,
    roomCode: 'ANM-123456',
    category: 'fragman',
    description: 'açıklama',
    ...overrides,
  });

  const validMessage = (overrides: Record<string, unknown> = {}) => ({
    roomId: 'room1',
    uid: 'alice',
    userName: 'Alice',
    userAvatar: 'Alice',
    text: 'selam köşe',
    videoTimestamp: 42,
    createdAt: serverTimestamp(),
    isHost: true,
    ...overrides,
  });

  const validReaction = (overrides: Record<string, unknown> = {}) => ({
    id: 'react-1',
    roomId: 'room1',
    uid: 'alice',
    userName: 'Alice',
    emoji: '🔥',
    label: 'SUGOI!',
    color: '#f97316',
    createdAt: Date.now(),
    xOffset: 50,
    serverTime: serverTimestamp(),
    ...overrides,
  });

  it('istemci payload kümesiyle oda oluşturmayı kabul eder; isLocked=true da yazılabilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'watchPartyRooms', 'room1'), validRoom()));
    await assertSucceeds(
      setDoc(doc(db, 'watchPartyRooms', 'room-locked'), validRoom({ roomCode: 'ANM-654321', isLocked: true }))
    );
  });

  it('sahte hostId, isPrivate=true, istemci zaman damgası, fazla alan ve 200+ başlığı reddeder; participantCount serbesttir', async () => {
    const db = aliceCtx().firestore();
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-spoof'), validRoom({ hostId: 'bob' })));
    // R2 (yumuşak geçiş): participantCount artık zorunlu değil; eski istemcilerin
    // gönderdiği değer de 1'e eşit olmasa bile kabul edilir, yeni istemci yazmaz.
    await assertSucceeds(setDoc(doc(db, 'watchPartyRooms', 'r-count'), validRoom({ participantCount: 5 })));
    const withoutCount = validRoom({ roomCode: 'ANM-222222' }) as Record<string, unknown>;
    delete withoutCount.participantCount;
    await assertSucceeds(setDoc(doc(db, 'watchPartyRooms', 'r-nocount'), withoutCount));
    // R1: liste sorgusu kaçağını kapatmak için özel oda oluşturulamaz.
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-priv'), validRoom({ isPrivate: true })));
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-ts'), validRoom({ createdAt: serverTimestamp() })));
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-extra'), validRoom({ admin: true })));
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-long'), validRoom({ title: 'x'.repeat(201) })));
    await assertFails(
      setDoc(doc(anonCtx().firestore(), 'watchPartyRooms', 'r-anon'), validRoom())
    );
  });

  it('host her alanı güncelleyebilir; non-host yalnız senkron alanlarını değiştirebilir', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(aliceDb, 'watchPartyRooms', 'room1'), { title: 'Yeni Başlık', isLocked: true })
    );
    await seed('watchPartyRooms/room1', validRoom());

    const bobDb = bobCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), {
        isPlaying: true,
        currentTime: 30,
        updatedAt: new Date().toISOString(),
      })
    );
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { youtubeId: 'dQw4w9WgXcQ' }));
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { videoUrl: 'https://x' }));
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { title: 'Kurcalandı' }));
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { isLocked: true }));
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { participantCount: 2 }));
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { currentTime: 90_000 }));
    await assertFails(updateDoc(doc(bobDb, 'watchPartyRooms', 'room1'), { currentTime: 12.5 }));
  });

  it('kilitliyken non-host senkron reddedilir, host senkronu kabul edilir', async () => {
    await seed('watchPartyRooms/room1', validRoom({ isLocked: true }));
    await assertFails(
      updateDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1'), {
        isPlaying: true,
        currentTime: 10,
        updatedAt: new Date().toISOString(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1'), {
        isPlaying: true,
        currentTime: 10,
        updatedAt: new Date().toISOString(),
      })
    );
  });

  it('mesaj: geçerli ve videoTimestamp\'siz kabul; sahte uid, uzun metin, kötü timestamp reddi', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm1'), validMessage())
    );
    const withoutTs = validMessage() as Record<string, unknown>;
    delete withoutTs.videoTimestamp;
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm2'), withoutTs)
    );

    const bobDb = bobCtx().firestore();
    await assertFails(
      setDoc(doc(bobDb, 'watchPartyRooms', 'room1', 'messages', 'm3'), validMessage())
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm4'), validMessage({ text: 'x'.repeat(501) }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm5'), validMessage({ videoTimestamp: -1 }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm6'), validMessage({ videoTimestamp: 1.5 }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm7'), validMessage({ extra: 1 }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm8'), validMessage({ videoTimestamp: 86401 }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'messages', 'm9'), validMessage({ createdAt: new Date() }))
    );
  });

  it('reaksiyon: serverTime==request.time zorunlu; sahte uid reddedilir', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'reactions', 'r1'), validReaction())
    );
    await assertFails(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'reactions', 'r2'), validReaction({ serverTime: new Date() }))
    );
    await assertFails(
      setDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1', 'reactions', 'r3'), validReaction())
    );
  });

  it('özel oda: host ve bootstrap admin okur; yabancı ve anonim okuyamaz (oda + mesaj)', async () => {
    await seed('watchPartyRooms/room1', validRoom({ isPrivate: true }));
    await seed('watchPartyRooms/room1/messages/m1', {
      roomId: 'room1', uid: 'alice', userName: 'Alice', userAvatar: '', text: 'gizli',
      createdAt: new Date(), isHost: true,
    });

    await assertSucceeds(getDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1')));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'watchPartyRooms', 'room1')));
    await assertFails(getDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1')));
    await assertFails(getDoc(doc(anonCtx().firestore(), 'watchPartyRooms', 'room1')));

    await assertSucceeds(
      getDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1', 'messages', 'm1'))
    );
    await assertFails(
      getDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1', 'messages', 'm1'))
    );
  });

  it('oda kodu/liste sorgusu özel odayı sızdırıyor — GÜNCEL KURAL KAÇIĞI pinlenir', async () => {
    // getDoc (tekil okuma) özel odada reddedilirken liste sorguları dokümanı
    // döndürüyor. Bu test mevcut davranışı belgeler; kurallar düzeltilince
    // (örn. isPrivate sorgu kısıtı zorunluluğu) bu test de güncellenmeli.
    await seed('watchPartyRooms/room1', validRoom({ isPrivate: true }));
    const bobDb = bobCtx().firestore();

    const byCode = await getDocs(
      query(collection(bobDb, 'watchPartyRooms'), where('roomCode', '==', 'ANM-123456'))
    );
    expect(byCode.size).toBe(1);

    const lobby = await getDocs(collection(bobDb, 'watchPartyRooms'));
    expect(lobby.size).toBe(1);
  });

  it('silme: mesajda yazar, odada host; başkası silemez', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    await seed('watchPartyRooms/room1/messages/m1', {
      roomId: 'room1', uid: 'alice', userName: 'Alice', userAvatar: '', text: 'selam',
      createdAt: new Date(), isHost: true,
    });

    await assertFails(
      deleteDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1', 'messages', 'm1'))
    );
    await assertSucceeds(
      deleteDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1', 'messages', 'm1'))
    );

    await assertFails(deleteDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1')));
    await assertSucceeds(deleteDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1')));
  });
});

describe('config ve varsayılan ret', () => {
  it('config yazımı yalnız admin-only; bilinmeyen koleksiyon herkese kapalı', async () => {
    await assertFails(setDoc(doc(anonCtx().firestore(), 'config', 'app'), { announcement: null }));
    await assertFails(setDoc(doc(aliceCtx().firestore(), 'config', 'app'), { announcement: null }));
    await assertSucceeds(
      setDoc(doc(bootstrapAdminCtx().firestore(), 'config', 'app'), { announcement: null })
    );
    await assertFails(setDoc(doc(aliceCtx().firestore(), 'bilinmeyen', 'x'), { a: 1 }));
  });
});
