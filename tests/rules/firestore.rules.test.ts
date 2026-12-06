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
