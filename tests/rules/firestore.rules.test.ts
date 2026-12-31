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
  increment,
  limit,
  runTransaction,
  query,
  where,
  orderBy,
  serverTimestamp,
  writeBatch,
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
const moderatorCtx = () => testEnv.authenticatedContext('mod1');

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
    // G-15: banlı kullanıcı kendi eski içeriğini de silemez (canWrite tutarlılığı).
    await seed('animeComments/c1', { userId: 'carol', animeId: 1, text: 'eski', createdAt: new Date() });
    await assertFails(deleteDoc(doc(db, 'animeComments', 'c1')));
  });

  it('users okuması: sahip okur; başkası ve anonim okuyamaz; admin okur (G-01)', async () => {
    await seed('users/alice', { name: 'Alice' });
    await seed('users/bob', { name: 'Bob' });
    await assertSucceeds(getDoc(doc(aliceCtx().firestore(), 'users', 'alice')));
    await assertFails(getDoc(doc(bobCtx().firestore(), 'users', 'alice')));
    await assertFails(getDoc(doc(anonCtx().firestore(), 'users', 'alice')));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'users', 'alice')));
  });

  it('users listesi: admin listeleyebilir; sıradan imzalı listenin bütünü reddedilir', async () => {
    await seed('users/alice', { name: 'Alice' });
    await seed('users/bob', { name: 'Bob' });
    await assertSucceeds(getDocs(query(collection(bootstrapAdminCtx().firestore(), 'users'), limit(10))));
    await assertFails(getDocs(query(collection(aliceCtx().firestore(), 'users'), limit(10))));
  });
});

describe('usersPublic/{uid} — halka açık ayna (G-01)', () => {
  const validMirror = {
    name: 'Alice',
    handle: 'alice_1',
    photoURL: null,
    avatarSeed: 'seed-1',
    bio: 'köşe sakini',
    favoriteGenres: ['Action', 'Drama'],
    xpTotal: 120,
  };

  it('herkes (anonim dahil) aynayı okuyabilir; liderlik sorgusu çalışır', async () => {
    await seed('usersPublic/alice', validMirror);
    await assertSucceeds(getDoc(doc(anonCtx().firestore(), 'usersPublic', 'alice')));
    await assertSucceeds(
      getDocs(query(collection(anonCtx().firestore(), 'usersPublic'), orderBy('xpTotal', 'desc'), limit(10)))
    );
  });

  it('sahip geçerli aynayı oluşturur/günceller; başkası yazamaz, anonim yazamaz', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'usersPublic', 'alice'), validMirror));
    await assertSucceeds(setDoc(doc(db, 'usersPublic', 'alice'), { handle: 'alice_2' }, { merge: true }));
    await assertFails(setDoc(doc(bobCtx().firestore(), 'usersPublic', 'alice'), { name: 'Mallory' }));
    await assertFails(setDoc(doc(anonCtx().firestore(), 'usersPublic', 'alice'), validMirror));
  });

  it('şema dışı alanlar (email/lastSeen/role/ban) ve bozuk tipler reddedilir', async () => {
    const db = aliceCtx().firestore();
    for (const forged of [
      { email: 'alice@example.com' },
      { lastSeen: new Date() },
      { role: 'admin' },
      { banUntil: 0 },
      { banReason: 'spam' },
    ]) {
      await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, ...forged }));
    }
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, name: 'x'.repeat(81) }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, handle: 'a.b@c' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, xpTotal: '120' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, xpTotal: -1 }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, favoriteGenres: 'Action' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, activeDay: '06/12/2026' }));
  });

  it('featuredBadgeId: sahip yazılı rozet kimliğini (≤64) kabul eder', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, featuredBadgeId: 'first_step' })
    );
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { featuredBadgeId: 'x'.repeat(64) }, { merge: true })
    );
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { featuredBadgeId: '' }, { merge: true })
    );
  });

  it('featuredBadgeId: 65+ karakter ve şema dışı değer reddedilir; başkası yazamaz', async () => {
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, featuredBadgeId: 'x'.repeat(65) })
    );
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, featuredBadgeId: 42 })
    );
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, featuredBadgeId: ['first_step'] })
    );
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, featuredBadgeId: 'first_step', email: 'a@b.c' })
    );
    await assertFails(
      setDoc(doc(bobCtx().firestore(), 'usersPublic', 'alice'), { ...validMirror, featuredBadgeId: 'first_step' })
    );
  });

  // Kapı K2 (Kalıcılık Faz 3): `civId` + `seasonBadgeIds` ayna alanları.
  // Tasarım: docs/product/03 §5.3 (civId), §5.6 (sezon rozeti), §8.3 madde 4.
  it('K2: sahip geçerli civId ve seasonBadgeIds yazabilir (tam yazım + merge)', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), {
        ...validMirror,
        civId: 'library',
        seasonBadgeIds: ['2026-winter', '2026-spring'],
      })
    );
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { civId: 'ember' }, { merge: true })
    );
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { seasonBadgeIds: [] }, { merge: true })
    );
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { seasonBadgeIds: ['a', 'b', 'c'] }, { merge: true })
    );
  });

  it('K2 civId: 41+ karakter, desen dışı ve metin dışı değer reddedilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: 'x'.repeat(40) })
    );
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: 'x'.repeat(41) })
    );
    // Desen: ^[a-z0-9-]+$ — büyük harf, boşluk, alt çizgi ve boş metin geçmez.
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: 'Library' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: 'kor atesi' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: 'kor_atesi' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: '' }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: 42 }));
    await assertFails(setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, civId: ['library'] }));
  });

  it('K2 seasonBadgeIds: 4 eleman ve liste dışı reddedilir; eleman sınırı istemcidedir', async () => {
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), {
        ...validMirror,
        seasonBadgeIds: ['2025-winter', '2025-spring', '2025-summer', '2025-autumn'],
      })
    );
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, seasonBadgeIds: '2026-winter' })
    );
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...validMirror, seasonBadgeIds: { id: '2026-winter' } })
    );
    // Kural burada yalnız liste tipi + ≤3 eleman zorlar; elemanların metin
    // oluşu istemci sanitizer'ına aittir (bkz. firestore.rules K2 yorumu).
    // Bu yüzden eleman tipi senaryosu kural testine YAZILMAZ (beklenti
    // reddedilme değildir).
  });

  it('K2 alanları: başkası yazamaz; anonim yazamaz; şema dışı alan yine kapalı', async () => {
    const k2Mirror = { ...validMirror, civId: 'star', seasonBadgeIds: ['2026-autumn'] };
    await assertFails(setDoc(doc(bobCtx().firestore(), 'usersPublic', 'alice'), k2Mirror));
    await assertFails(setDoc(doc(bobCtx().firestore(), 'usersPublic', 'alice'), { civId: 'ember' }, { merge: true }));
    await assertFails(setDoc(doc(anonCtx().firestore(), 'usersPublic', 'alice'), k2Mirror));
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'usersPublic', 'alice'), { ...k2Mirror, email: 'a@b.c' })
    );
    // Regresyon: K2 alanları YOKKEN mevcut ayna yazımı aynen kabul edilir
    // ve featuredBadgeId davranışı korunur (yukarıdaki testler + bu satır).
    await assertSucceeds(setDoc(doc(db, 'usersPublic', 'alice'), validMirror));
    await assertSucceeds(setDoc(doc(db, 'usersPublic', 'alice'), { featuredBadgeId: 'first_step' }, { merge: true }));
  });

  it('silme yalnız admin-only; sahip kendi aynasını silemez', async () => {
    await seed('usersPublic/alice', validMirror);
    await assertFails(deleteDoc(doc(aliceCtx().firestore(), 'usersPublic', 'alice')));
    await assertFails(deleteDoc(doc(bobCtx().firestore(), 'usersPublic', 'alice')));
    await assertSucceeds(deleteDoc(doc(bootstrapAdminCtx().firestore(), 'usersPublic', 'alice')));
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
    await assertFails(setDoc(doc(db, 'polls', 'p1', 'votes', 'alice'), { optionId: 'a', admin: true }));
  });

  it('G-02: yalnız tek anahtar tam +1; keyfi değer/atlama/iki anahtar reddedilir', async () => {
    const db = aliceCtx().firestore();
    // Dürüst istemci yolu: increment(1) tek anahtar.
    await assertSucceeds(updateDoc(doc(db, 'polls', 'p1'), { 'votes.a': increment(1) }));
    // a şu an 1: keyfi şişirme, +2 atlama, iki anahtar, negatif, kesirli ve metin değer reddedilir.
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 999999, b: 0 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 3, b: 0 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 2, b: 1 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 0, b: 0 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 1.5, b: 0 } }));
    await assertFails(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: '2', b: 0 } }));
    // Değişmeyen anahtara dokunmadan diğer seçenek +1 kabul edilir.
    await assertSucceeds(updateDoc(doc(db, 'polls', 'p1'), { votes: { a: 1, b: 1 } }));
  });

  it('dürüst istemci transaction akışı (oy kaydı + increment(1)) kabul edilir', async () => {
    // DailyPollModal.confirmVote ile bire bir aynı yazım biçimi.
    const db = aliceCtx().firestore();
    await assertSucceeds(
      runTransaction(db, async (tx) => {
        const voteRef = doc(db, 'polls', 'p1', 'votes', 'alice');
        const voteSnap = await tx.get(voteRef);
        if (voteSnap.exists()) throw new Error('ALREADY_VOTED');
        tx.set(voteRef, { optionId: 'a', timestamp: new Date().toISOString() });
        tx.update(doc(db, 'polls', 'p1'), { 'votes.a': increment(1) });
      })
    );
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

  it('geçerli raporu kabul eder; başka kullanıcının adına/rastgele kimlikle reddedilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'reports', 'alice_abc123'), validReport));
    // Deterministik kimlik zorunlu: aynı kullanıcı ikinci kez aynı hedefi yazamaz.
    await assertFails(setDoc(doc(db, 'reports', 'alice_abc123'), validReport));
    await assertFails(setDoc(doc(db, 'reports', 'r1'), validReport));
    await assertFails(setDoc(doc(db, 'reports', 'bob_abc123'), validReport));
  });

  it('bilinmeyen hedef koleksiyonunu ve geçersiz sebebi reddeder', async () => {
    const db = aliceCtx().firestore();
    await assertFails(
      setDoc(doc(db, 'reports', 'alice_r2'), { ...validReport, targetPath: 'secrets/x' })
    );
    await assertFails(
      setDoc(doc(db, 'reports', 'alice_r3'), { ...validReport, reason: 'beğenmedim' })
    );
    await assertFails(
      setDoc(doc(db, 'reports', 'alice_r4'), { ...validReport, reportedBy: 'bob' })
    );
  });
});

describe('roomRequests — istek şema sıkılaştırması', () => {
  const validRequest = (overrides: Record<string, unknown> = {}) => ({
    name: 'Yeni Oda',
    topic: 'anime sohbeti',
    icon: '🌸',
    requestedBy: { uid: 'alice', name: 'Alice', karma: 120 },
    status: 'pending',
    votes: 0,
    voters: [],
    createdAt: serverTimestamp(),
    aiVerdict: 'flagged',
    aiReason: 'manual review',
    modNote: '',
    ...overrides,
  });

  it('geçerli istek kabul edilir; spoof uid / şişirilmiş karma / geçersiz AI verdict / şişe alan reddedilir', async () => {
    await seed('users/alice', { name: 'Alice', xpTotal: 120 });
    const db = aliceCtx().firestore();
    await assertSucceeds(addDoc(collection(db, 'roomRequests'), validRequest()));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ requestedBy: { uid: 'alice', name: 'Alice', karma: 999999 } })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ requestedBy: { uid: 'bob', name: 'Bob', karma: 0 } })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ requestedBy: { uid: 'alice', name: 'Alice', karma: -1 } })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ requestedBy: { uid: 'alice', name: 'Alice', karma: 0, extra: 1 } })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ aiVerdict: 'approved' })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ aiReason: '' })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ aiReason: 'x'.repeat(221) })));
    await assertFails(addDoc(collection(db, 'roomRequests'), validRequest({ modNote: 'x'.repeat(501) })));
  });
});

describe('adminActions — denetim izi details şeması (G-29)', () => {
  const validAction = (overrides: Record<string, unknown> = {}) => ({
    action: 'ban_user',
    target: 'users/alice',
    details: { days: 7, name: 'Alice', type: null },
    actorUid: 'boss',
    actorEmail: 'zamankatilii@gmail.com',
    createdAt: serverTimestamp(),
    ...overrides,
  });

  it('admin bilinen kısa ayrıntılarla kayıt açabilir; serbest/uzun details reddedilir', async () => {
    const db = bootstrapAdminCtx().firestore();
    await assertSucceeds(addDoc(collection(db, 'adminActions'), validAction()));
    await assertFails(addDoc(collection(db, 'adminActions'), validAction({ details: { evil: 'x' } })));
    await assertFails(addDoc(collection(db, 'adminActions'), validAction({ details: { name: 'x'.repeat(301) } })));
    await assertFails(addDoc(collection(db, 'adminActions'), validAction({ details: { days: -1 } })));
    await assertFails(addDoc(collection(db, 'adminActions'), validAction({ details: 'raw' })));
    await assertFails(addDoc(collection(aliceCtx().firestore(), 'adminActions'), validAction({ actorUid: 'alice', actorEmail: null })));
  });
});

describe('chatRooms — doğrudan oda eşiği kullanıcı dokümanından okunur (G-04)', () => {
  const roomPayload = (overrides: Record<string, unknown> = {}) => ({
    name: 'Yeni Oda',
    topic: 'anime sohbeti',
    icon: '🌸',
    createdAt: serverTimestamp(),
    createdBy: { uid: 'alice', name: 'Alice' },
    karmaAtCreation: 999999,
    source: 'direct',
    ...overrides,
  });

  it('imzalı kullanıcı kendi xpTotal değeri 500+ ise doğrudan oda açar', async () => {
    await seed('users/alice', { name: 'Alice', xpTotal: 600 });
    await assertSucceeds(addDoc(collection(aliceCtx().firestore(), 'chatRooms'), roomPayload()));
  });

  it('xpTotal < 500 veya doküman yokken beyan edilen karma yetmez', async () => {
    await seed('users/alice', { name: 'Alice', xpTotal: 120 });
    await assertFails(addDoc(collection(aliceCtx().firestore(), 'chatRooms'), roomPayload()));
    await assertFails(addDoc(collection(bobCtx().firestore(), 'chatRooms'), roomPayload({ createdBy: { uid: 'bob', name: 'Bob' } })));
    // Onaylı oda kaynağı admin tarafından oluşturulur.
    await assertFails(addDoc(collection(aliceCtx().firestore(), 'chatRooms'), roomPayload({ source: 'approved' })));
    await assertSucceeds(addDoc(collection(bootstrapAdminCtx().firestore(), 'chatRooms'), roomPayload({ source: 'approved', createdBy: { uid: 'alice', name: 'Alice' }, karmaAtCreation: 0 })));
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

describe('animeRatings — özet tutarlılığı (G-03)', () => {
  it('ilk oy özeti total=1 ve sum 1..5 ile oluşturulur; şişirme reddedilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 5, totalRatings: 1, sumRatings: 5 })
    );
    await assertFails(
      setDoc(doc(db, 'animeRatings', 'a2'), { averageRating: 5, totalRatings: 1000000, sumRatings: 5000000 })
    );
    await assertFails(
      setDoc(doc(db, 'animeRatings', 'a3'), { averageRating: 5, totalRatings: 1, sumRatings: 99 })
    );
    // Ortalama sum/total ile tutarsız (1 beklenirken 5 yazılmış).
    await assertFails(
      setDoc(doc(db, 'animeRatings', 'a4'), { averageRating: 5, totalRatings: 1, sumRatings: 1 })
    );
    await assertFails(
      setDoc(doc(db, 'animeRatings', 'a5'), { averageRating: 9, totalRatings: 1, sumRatings: 5 })
    );
  });

  it('yeni oy: total tam +1 ve sum artışı 1..5; tutarsız ortalama reddedilir', async () => {
    const db = aliceCtx().firestore();
    const seedSummary = () => seed('animeRatings/a1', { averageRating: 4, totalRatings: 1, sumRatings: 4 });
    await seedSummary();
    // 4 -> +5 yeni oy: total 2, sum 9, ortalama 4.5.
    await assertSucceeds(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 4.5, totalRatings: 2, sumRatings: 9 })
    );
    await seedSummary();
    await assertFails(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 4.5, totalRatings: 3, sumRatings: 9 })
    );
    await seedSummary();
    // Ortalama şişirmesi: sum/total=4.5 iken 5 yazılamaz.
    await assertFails(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 5, totalRatings: 2, sumRatings: 9 })
    );
    await seedSummary();
    // Sum artışı +5 üstü (toplamla tutarlı ortalama yazılsa bile) reddedilir.
    await assertFails(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 5, totalRatings: 2, sumRatings: 10 })
    );
  });

  it('oy değişimi: delta eski puana bağlıdır ve total aynı kalır', async () => {
    const db = aliceCtx().firestore();
    const seedChange = async () => {
      await seed('animeRatings/a1', { averageRating: 3, totalRatings: 2, sumRatings: 6 });
      await seed('animeRatings/a1/ratings/alice', { rating: 2 });
    };
    await seedChange();
    // 2 -> 5: sum 6+3=9, total 2, ortalama 4.5.
    await assertSucceeds(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 4.5, totalRatings: 2, sumRatings: 9 })
    );
    await seedChange();
    await assertFails(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 4, totalRatings: 3, sumRatings: 12 })
    );
    await seedChange();
    // Delta +4 (eski 2'den en fazla +3 = 5'e çıkış) reddedilir.
    await assertFails(
      updateDoc(doc(db, 'animeRatings', 'a1'), { averageRating: 5, totalRatings: 2, sumRatings: 10 })
    );
  });

  it('dürüst istemci transaction akışı (ilk oy + oy değişimi) kabul edilir', async () => {
    // StarRating.handleRate ile bire bir aynı yazım biçimi.
    const db = aliceCtx().firestore();
    const rateTx = async (rating: number) =>
      runTransaction(db, async (tx) => {
        const userRatingRef = doc(db, 'animeRatings', 'a9', 'ratings', 'alice');
        const animeRef = doc(db, 'animeRatings', 'a9');
        const userSnap = await tx.get(userRatingRef);
        const animeSnap = await tx.get(animeRef);
        const prevRating = userSnap.exists() ? Number(userSnap.data().rating) || 0 : 0;
        const data = animeSnap.exists() ? animeSnap.data() : {};
        const prevTotal = Number(data.totalRatings) || 0;
        const prevSum = typeof data.sumRatings === 'number'
          ? data.sumRatings
          : (Number(data.averageRating) || 0) * prevTotal;
        const newTotal = prevRating > 0 ? prevTotal : prevTotal + 1;
        const newSum = prevSum - prevRating + rating;
        const avg = newTotal > 0 ? newSum / newTotal : 0;
        tx.set(userRatingRef, { rating, updatedAt: new Date().toISOString() });
        tx.set(animeRef, { averageRating: avg, totalRatings: newTotal, sumRatings: newSum }, { merge: true });
      });
    await assertSucceeds(rateTx(5));
    await assertSucceeds(rateTx(3));
  });

  it('tekil oy şeması: rating 1..5 int ve yalnız rating/updatedAt alanları', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'animeRatings', 'a1', 'ratings', 'alice'), { rating: 5, updatedAt: '2026-12-06T00:00:00.000Z' }));
    await assertFails(setDoc(doc(db, 'animeRatings', 'a1', 'ratings', 'alice'), { rating: 9 }));
    await assertFails(setDoc(doc(db, 'animeRatings', 'a1', 'ratings', 'alice'), { rating: 4, admin: true }));
  });
});

describe('suggestedPolls + dataRequests şemaları (G-10 kısmı)', () => {
  const validSuggestion = {
    question: 'En iyi opening hangisi?',
    userId: 'alice',
    authorName: 'Alice',
    createdAt: '2026-12-06T00:00:00.000Z',
    status: 'pending',
  };

  it('istemci payload kümesini kabul eder; fazla alan/uzun soru/sahte kullanıcı reddedilir', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'suggestedPolls', 'sp1'), validSuggestion));
    await assertFails(setDoc(doc(db, 'suggestedPolls', 'sp2'), { ...validSuggestion, admin: true }));
    await assertFails(setDoc(doc(db, 'suggestedPolls', 'sp3'), { ...validSuggestion, question: 'x'.repeat(151) }));
    await assertFails(setDoc(doc(db, 'suggestedPolls', 'sp4'), { ...validSuggestion, userId: 'bob' }));
    await assertFails(setDoc(doc(db, 'suggestedPolls', 'sp5'), { ...validSuggestion, status: 'approved' }));
    await assertFails(setDoc(doc(anonCtx().firestore(), 'suggestedPolls', 'sp6'), validSuggestion));
  });

  it('dataRequests: contact metin ≤254 ve userName metin olmalı', async () => {
    const db = aliceCtx().firestore();
    const valid = {
      userId: 'alice',
      userName: 'Alice',
      contact: 'alice@example.com',
      type: 'delete',
      status: 'pending',
      createdAt: serverTimestamp(),
    };
    await assertSucceeds(setDoc(doc(db, 'dataRequests', 'd1'), valid));
    await assertFails(setDoc(doc(db, 'dataRequests', 'd2'), { ...valid, contact: 'x'.repeat(255) }));
    await assertFails(setDoc(doc(db, 'dataRequests', 'd3'), { ...valid, contact: 12345 }));
    await assertFails(setDoc(doc(db, 'dataRequests', 'd4'), { ...valid, userName: 42 }));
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
  const validMessage = (overrides: Record<string, unknown> = {}) => ({
    text: 'selam köşe',
    roomId: 'genel',
    uid: 'alice',
    name: 'Alice',
    avatar: '',
    createdAt: serverTimestamp(),
    ...overrides,
  });

  it('kendi adına oluşturabilir; başkasının uid\'siyle oluşturamaz', async () => {
    const db = aliceCtx().firestore();
    const create = writeBatch(db);
    create.set(doc(db, 'globalChat', 'm1'), validMessage());
    create.set(doc(db, 'chatRoomSummaries', 'genel'), validSummary());
    await assertSucceeds(create.commit());
    await assertFails(
      setDoc(doc(db, 'chatRoomSummaries', 'genel-2'), validSummary({ roomId: 'genel-2', lastUid: 'bob' }))
    );
  });

  it('gönderim güncellemesi sayacı yalnız +1 yapabilir; +5 ve mesajsız özet reddedilir', async () => {
    await seed('chatRoomSummaries/genel', validSummary({ lastMessageAt: new Date(), messageCount: 3 }));
    const db = aliceCtx().firestore();
    // Mesajsız +1 artış reddedilir.
    await assertFails(
      setDoc(doc(db, 'chatRoomSummaries', 'genel'), validSummary({ lastMessageId: 'm2', messageCount: 4 }), { merge: true })
    );
    const send = writeBatch(db);
    send.set(doc(db, 'globalChat', 'm2'), validMessage());
    send.update(doc(db, 'chatRoomSummaries', 'genel'), validSummary({
      lastMessageId: 'm2',
      lastText: 'selam köşe',
      lastUid: 'alice',
      lastName: 'Alice',
      lastAvatar: '',
      lastMessageAt: serverTimestamp(),
      messageCount: increment(1),
    }));
    await assertSucceeds(send.commit());
    // +5 reddedilir.
    const fake = writeBatch(db);
    fake.set(doc(db, 'globalChat', 'm3'), validMessage());
    fake.update(doc(db, 'chatRoomSummaries', 'genel'), { messageCount: 9, lastMessageId: 'm3' });
    await assertFails(fake.commit());
    // Başka kullanıcının mesajını özet diye işaret edemez.
    const spoof = writeBatch(db);
    spoof.set(doc(db, 'globalChat', 'm-bob'), validMessage({ uid: 'bob', name: 'Bob' }));
    spoof.update(doc(db, 'chatRoomSummaries', 'genel'), { lastMessageId: 'm-bob', messageCount: increment(1) });
    await assertFails(spoof.commit());
  });

  it('silme yeniden hesabı sayacı -1 yapabilir (öncülden); yalnız kendi son mesajıyla', async () => {
    await seed('chatRoomSummaries/genel', validSummary({ lastMessageId: 'm1', lastUid: 'alice', lastMessageAt: new Date(), messageCount: 4 }));
    await seed('globalChat/m1', { text: 'selam köşe', roomId: 'genel', uid: 'alice', name: 'Alice', avatar: '', createdAt: new Date() });
    const db = aliceCtx().firestore();
    // Mesaj silinmeden -1 reddedilir.
    await assertFails(
      updateDoc(doc(db, 'chatRoomSummaries', 'genel'), {
        lastMessageId: 'm0',
        lastText: 'önceki mesaj',
        lastUid: 'bob',
        lastName: 'Bob',
        lastAvatar: '',
        lastMessageAt: serverTimestamp(),
        messageCount: 3,
      })
    );
    // Başka kullanıcı alice'in son mesajını silip sayacı düşüremez.
    const bobDb = bobCtx().firestore();
    const bobDelete = writeBatch(bobDb);
    bobDelete.delete(doc(bobDb, 'globalChat', 'm1'));
    bobDelete.update(doc(bobDb, 'chatRoomSummaries', 'genel'), {
      lastMessageId: 'm0',
      lastText: 'önceki mesaj',
      lastUid: 'bob',
      lastName: 'Bob',
      lastAvatar: '',
      lastMessageAt: serverTimestamp(),
      messageCount: 3,
    });
    await assertFails(bobDelete.commit());
    const remove = writeBatch(db);
    remove.delete(doc(db, 'globalChat', 'm1'));
    remove.update(doc(db, 'chatRoomSummaries', 'genel'), {
      lastMessageId: 'm0',
      lastText: 'önceki mesaj',
      lastUid: 'bob',
      lastName: 'Bob',
      lastAvatar: '',
      lastMessageAt: serverTimestamp(),
      messageCount: 3,
    });
    await assertSucceeds(remove.commit());
  });

  it('özeti yalnız son gönderen veya admin silebilir; anonim yazamaz', async () => {
    await seed('chatRoomSummaries/genel', validSummary({ lastMessageAt: new Date() }));
    await assertFails(setDoc(doc(anonCtx().firestore(), 'chatRoomSummaries', 'x'), validSummary({ roomId: 'x' })));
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

  it('anonim ve sıradan kullanıcı siteVisits kayıtlarını okuyamaz; admin okuyabilir (G-09)', async () => {
    await seed('siteVisits/v1', { at: new Date(), country: 'TR', region: '34' });
    const anonDb = anonCtx().firestore();
    await assertFails(getDoc(doc(anonDb, 'siteVisits', 'v1')));
    await assertFails(getDocs(query(collection(anonDb, 'siteVisits'), limit(10))));
    await assertFails(getDoc(doc(aliceCtx().firestore(), 'siteVisits', 'v1')));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'siteVisits', 'v1')));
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
    // Embed kimliği 11 karakter YouTube kimliği olmalı; keyfi string reddedilir (G-18).
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-yt1'), validRoom({ youtubeId: '<script>' })));
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-yt2'), validRoom({ youtubeId: '4d_Jd2zY3jY" onload="x' })));
    await assertFails(setDoc(doc(db, 'watchPartyRooms', 'r-url'), validRoom({ videoUrl: 'https://evil.example/' + 'x'.repeat(500) })));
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
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'reactions', 'r2'), validReaction({ serverTime: new Date(0) }))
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

  it('özel oda sonradan private yapılamaz; alt koleksiyon yazımı oda gizliliğine bağlı', async () => {
    const aliceDb = aliceCtx().firestore();
    await seed('watchPartyRooms/room1', validRoom());
    await assertFails(updateDoc(doc(aliceDb, 'watchPartyRooms', 'room1'), { isPrivate: true }));
    await assertSucceeds(
      updateDoc(doc(aliceDb, 'watchPartyRooms', 'room1'), {
        isPlaying: true,
        currentTime: 12,
        updatedAt: new Date().toISOString(),
      })
    );
    // Legacy özel oda: host/admin dışı yazımlar reddedilir.
    await seed('watchPartyRooms/room2', validRoom({ isPrivate: true }));
    const bobDb = bobCtx().firestore();
    await assertFails(
      setDoc(doc(bobDb, 'watchPartyRooms', 'room2', 'messages', 'm1'), validMessage({ uid: 'bob', userName: 'Bob' }))
    );
    await assertFails(
      setDoc(doc(bobDb, 'watchPartyRooms', 'room2', 'reactions', 'r1'), validReaction({ uid: 'bob', userName: 'Bob' }))
    );
    await assertFails(
      setDoc(doc(bobDb, 'watchPartyRooms', 'room2', 'presence', 'bob'), {
        uid: 'bob', name: 'Bob', at: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room2', 'messages', 'm2'), validMessage())
    );
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room2', 'presence', 'alice'), {
        uid: 'alice', name: 'Alice', at: serverTimestamp(),
      })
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

describe('watchPartyRooms presence — kalp atışı', () => {
  // İstemciyle bire bir aynı şekil: {uid, name, at} ve at == request.time.
  const validPresence = (overrides: Record<string, unknown> = {}) => ({
    uid: 'alice',
    name: 'Alice',
    at: serverTimestamp(),
    ...overrides,
  });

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
    isLocked: false,
    isPrivate: false,
    roomCode: 'ANM-123456',
    category: 'fragman',
    description: 'açıklama',
    ...overrides,
  });

  it('sahibi heartbeat yazabilir (setDoc merge), güncellemeyi de yalnız sahibi yapar', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'presence', 'alice'), validPresence(), { merge: true })
    );
    await assertSucceeds(
      setDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'presence', 'alice'), validPresence({ name: 'Alicia' }), { merge: true })
    );
    await assertSucceeds(
      updateDoc(doc(aliceDb, 'watchPartyRooms', 'room1', 'presence', 'alice'), validPresence({ name: 'Alicia2' }))
    );
  });

  it('başkasının presence dokümanını yazamaz/güncelleyemez; uid alanı doküman kimliğine eşit olmalı', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    await seed('watchPartyRooms/room1/presence/alice', { uid: 'alice', name: 'Alice', at: new Date() });
    const bobDb = bobCtx().firestore();
    await assertFails(
      setDoc(doc(bobDb, 'watchPartyRooms', 'room1', 'presence', 'bob'), validPresence({ uid: 'alice' }))
    );
    await assertFails(
      setDoc(doc(bobDb, 'watchPartyRooms', 'room1', 'presence', 'alice'), validPresence({ uid: 'alice' }), { merge: true })
    );
    await assertFails(
      updateDoc(doc(bobDb, 'watchPartyRooms', 'room1', 'presence', 'alice'), validPresence({ uid: 'alice' }))
    );
  });

  it('fazla alanı, istemci zamanını, boş/uzun adı ve anonim yazımı reddeder', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    const aliceDb = aliceCtx().firestore();
    const presenceRef = doc(aliceDb, 'watchPartyRooms', 'room1', 'presence', 'alice');
    await assertFails(setDoc(presenceRef, validPresence({ isHost: true }), { merge: true }));
    await assertFails(setDoc(presenceRef, validPresence({ at: new Date() }), { merge: true }));
    await assertFails(setDoc(presenceRef, validPresence({ name: '' }), { merge: true }));
    await assertFails(setDoc(presenceRef, validPresence({ name: 'x'.repeat(81) }), { merge: true }));
    await assertFails(
      setDoc(doc(anonCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'alice'), validPresence())
    );
  });

  it('halka açık odada herkes okur/listeler; özel odada yabancı okuyamaz, host ve admin okur', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    await seed('watchPartyRooms/room1/presence/alice', { uid: 'alice', name: 'Alice', at: new Date() });
    const bobDb = bobCtx().firestore();
    await assertSucceeds(getDoc(doc(bobDb, 'watchPartyRooms', 'room1', 'presence', 'alice')));
    await assertSucceeds(getDocs(collection(bobDb, 'watchPartyRooms', 'room1', 'presence')));
    await assertSucceeds(getDoc(doc(anonCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'alice')));

    await seed('watchPartyRooms/room1', validRoom({ isPrivate: true }));
    await assertFails(getDoc(doc(bobDb, 'watchPartyRooms', 'room1', 'presence', 'alice')));
    await assertSucceeds(getDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'alice')));
    await assertSucceeds(
      getDoc(doc(bootstrapAdminCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'alice'))
    );
  });

  it('silme: sahibi ve admin silebilir; başkası silemez', async () => {
    await seed('watchPartyRooms/room1', validRoom());
    await seed('watchPartyRooms/room1/presence/alice', { uid: 'alice', name: 'Alice', at: new Date() });
    await seed('watchPartyRooms/room1/presence/bob', { uid: 'bob', name: 'Bob', at: new Date() });

    await assertFails(deleteDoc(doc(bobCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'alice')));
    await assertSucceeds(deleteDoc(doc(aliceCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'alice')));
    await assertSucceeds(
      deleteDoc(doc(bootstrapAdminCtx().firestore(), 'watchPartyRooms', 'room1', 'presence', 'bob'))
    );
  });
});

describe('users/{uid}/customData/retention — kalıcılık senkron dokümanı', () => {
  // İstemcinin yazdığı şekil bire bir: { v: 1, startedExpeditions, masteryUnlocked }.
  // Kural değişikliği YOK: mevcut customData bloğu (sahip imzalı okuma/yazma)
  // bu dokümanı kapsar; bu blok kapsamı emülatörde kilitler (tasarım §8.2).
  const retentionDoc = {
    v: 1,
    startedExpeditions: ['exp-90s', 'exp-seinen'],
    masteryUnlocked: ['seinen:tier1'],
  };
  it('sahip okur, yazar ve günceller (merge)', async () => {
    const db = aliceCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'users', 'alice', 'customData', 'retention'), retentionDoc));
    const snap = await getDoc(doc(db, 'users', 'alice', 'customData', 'retention'));
    expect(snap.exists()).toBe(true);
    expect(snap.data()?.startedExpeditions).toEqual(['exp-90s', 'exp-seinen']);
    await assertSucceeds(
      setDoc(
        doc(db, 'users', 'alice', 'customData', 'retention'),
        { ...retentionDoc, masteryUnlocked: ['seinen:tier1', 'seinen:tier2'] },
        { merge: true },
      )
    );
  });

  it('başka imzalı kullanıcı okuyamaz ve yazamaz', async () => {
    await seed('users/alice/customData/retention', retentionDoc);
    const bobDb = bobCtx().firestore();
    await assertFails(getDoc(doc(bobDb, 'users', 'alice', 'customData', 'retention')));
    await assertFails(setDoc(doc(bobDb, 'users', 'alice', 'customData', 'retention'), retentionDoc));
    await assertFails(
      setDoc(doc(bobDb, 'users', 'alice', 'customData', 'retention'), { v: 1, startedExpeditions: ['kurcalandı'], masteryUnlocked: [] })
    );
    await assertFails(deleteDoc(doc(bobDb, 'users', 'alice', 'customData', 'retention')));
  });

  it('anonim okuyamaz ve yazamaz', async () => {
    await seed('users/alice/customData/retention', retentionDoc);
    const anonDb = anonCtx().firestore();
    await assertFails(getDoc(doc(anonDb, 'users', 'alice', 'customData', 'retention')));
    await assertFails(setDoc(doc(anonDb, 'users', 'alice', 'customData', 'retention'), retentionDoc));
    await assertFails(deleteDoc(doc(anonDb, 'users', 'alice', 'customData', 'retention')));
  });
});

describe('owner-update şemaları — sayaç/alan suiistimali engeli', () => {
  it('users: profil alanları güncellenir; xpTotal/rol/boş ad reddedilir', async () => {
    await seed('users/alice', { name: 'Alice', handle: 'alice', role: 'user' });
    const db = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(db, 'users', 'alice'), { bio: 'merhaba' }));
    // xpSync gerçek yazımı (küçük artış) kabul; tek adımda büyük sıçrama/gerileme reddedilir.
    await assertSucceeds(updateDoc(doc(db, 'users', 'alice'), { xpTotal: 120, xpStreak: 2, xpBestStreak: 2, xpUpdatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { xpTotal: 999999 }));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { xpTotal: 10 }));
    // presence kalp atışı sunucu zamanıyla kabul; sahte lastSeen reddedilir.
    await assertSucceeds(updateDoc(doc(db, 'users', 'alice'), { lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { lastSeen: new Date(0) }));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { role: 'admin' }));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { name: '' }));
    // İlk oluşturmada da sınır dışı xpTotal ve bilinmeyen alan reddedilir.
    await assertFails(setDoc(doc(bobCtx().firestore(), 'users', 'bob'), { name: 'Bob', xpTotal: 9999999 }));
    await assertFails(setDoc(doc(bobCtx().firestore(), 'users', 'bob'), { name: 'Bob', mystery: true }));
    await assertSucceeds(setDoc(doc(bobCtx().firestore(), 'users', 'bob'), { name: 'Bob', handle: 'bob_new', photoURL: null }));
  });

  it('forumPosts: yazar içerik düzenler; sayaç şişiremez; yorum şemalı eklenir', async () => {
    await seed('forumPosts/p1', {
      title: 'Baslik', content: 'Icerik', likes: 0, replies: 0, category: 'genel',
      author: { name: 'Alice', avatar: '', uid: 'alice' }, id: 'p1',
      createdAt: new Date().toISOString(), likedBy: [], comments: [],
    });
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(aliceDb, 'forumPosts', 'p1'), { content: 'Guncel icerik' }));
    await assertFails(updateDoc(doc(aliceDb, 'forumPosts', 'p1'), { likes: 10 }));
    await assertFails(updateDoc(doc(aliceDb, 'forumPosts', 'p1'), { likes: 1 }));
    await assertFails(updateDoc(doc(aliceDb, 'forumPosts', 'p1'), { replies: 5 }));
    const bobDb = bobCtx().firestore();
    const goodComment = {
      id: 'c1', author: { name: 'Bob', avatar: '' }, content: 'Yorum',
      createdAt: new Date().toISOString(), likes: 0,
    };
    await assertSucceeds(
      updateDoc(doc(bobDb, 'forumPosts', 'p1'), { comments: [goodComment], replies: 1 })
    );
    await assertFails(
      updateDoc(doc(bobDb, 'forumPosts', 'p1'), {
        comments: [goodComment, { ...goodComment, id: 'c2', extra: true }], replies: 2,
      })
    );
  });

  it('animeComments: sahip yalnız içerik düzenler; userId devredilemez', async () => {
    await seed('animeComments/c1', {
      animeId: 1, userId: 'alice', userName: 'Alice', userAvatarSeed: 'Me',
      content: 'yorum', createdAt: new Date(),
    });
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(aliceDb, 'animeComments', 'c1'), { content: 'guncel yorum' }));
    await assertFails(updateDoc(doc(aliceDb, 'animeComments', 'c1'), { userId: 'bob' }));
    await assertFails(updateDoc(doc(aliceDb, 'animeComments', 'c1'), { content: 'x'.repeat(2001) }));
    await assertFails(updateDoc(doc(bobCtx().firestore(), 'animeComments', 'c1'), { content: 'baskasi' }));
  });

  it('animeReviews: sahip beğeni şişiremez; beğeni ±1 ile sınırlı', async () => {
    await seed('animeReviews/1/userReviews/alice', {
      id: 'alice', animeId: 1, userId: 'alice', userName: 'Alice', userAvatar: '',
      rating: 5, blurb: 'iyi', createdAt: new Date().toISOString(), likes: 0, likedBy: [],
    });
    const aliceDb = aliceCtx().firestore();
    await assertFails(
      updateDoc(doc(aliceDb, 'animeReviews', '1', 'userReviews', 'alice'), { likes: 50, likedBy: ['x'] })
    );
    await assertSucceeds(
      updateDoc(doc(aliceDb, 'animeReviews', '1', 'userReviews', 'alice'), { blurb: 'guncel' })
    );
    const bobDb = bobCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(bobDb, 'animeReviews', '1', 'userReviews', 'alice'), { likes: 1, likedBy: ['bob'] })
    );
    await assertFails(
      updateDoc(doc(bobDb, 'animeReviews', '1', 'userReviews', 'alice'), { likes: 50, likedBy: ['bob'] })
    );
  });

  it('socialFeed: yazar içerik düzenler; beğeni alanlarına dokunamaz', async () => {
    await seed('socialFeed/s1', {
      userId: 'alice', userName: 'Alice', userAvatarSeed: 'Me', userAvatar: null,
      animeId: 1, animeTitle: 'X', animeImage: '', episodeNote: '', rating: 9,
      reviewText: 'iyi', likes: 0, likedBy: [], createdAt: new Date(),
    });
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(aliceDb, 'socialFeed', 's1'), { reviewText: 'guncel' }));
    await assertFails(updateDoc(doc(aliceDb, 'socialFeed', 's1'), { likes: 10 }));
    await assertFails(updateDoc(doc(aliceDb, 'socialFeed', 's1'), { likes: 1 }));
    await assertSucceeds(
      updateDoc(doc(bobCtx().firestore(), 'socialFeed', 's1'), { likes: 1, likedBy: ['bob'] })
    );
    await assertFails(
      updateDoc(doc(bobCtx().firestore(), 'socialFeed', 's1'), { reviewText: 'baskasi' })
    );
  });

  it('customLists: sahip oy sayaçlarını şişiremez; üye yalnız ±1 oy verir', async () => {
    await seed('customLists/l1', {
      title: 'Liste', description: 'd', creatorId: 'alice', creatorName: 'Alice',
      upvotes: 0, votedBy: [], animes: [], createdAt: new Date(),
    });
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(updateDoc(doc(aliceDb, 'customLists', 'l1'), { title: 'Yeni' }));
    await assertFails(updateDoc(doc(aliceDb, 'customLists', 'l1'), { upvotes: 10 }));
    const bobDb = bobCtx().firestore();
    await assertSucceeds(updateDoc(doc(bobDb, 'customLists', 'l1'), { upvotes: 1, votedBy: ['bob'] }));
    await assertFails(updateDoc(doc(bobDb, 'customLists', 'l1'), { title: 'Ele gecirdim' }));
    await assertFails(updateDoc(doc(bobDb, 'customLists', 'l1'), { upvotes: 5 }));
  });

  it('watchlist: yalnız sahibi ve admin okur; başka kullanıcı ve anonim okuyamaz', async () => {
    await seed('users/alice/watchlist/1', { anime: { mal_id: 1 }, status: 'watching' });
    await assertSucceeds(getDoc(doc(aliceCtx().firestore(), 'users', 'alice', 'watchlist', '1')));
    await assertFails(getDoc(doc(bobCtx().firestore(), 'users', 'alice', 'watchlist', '1')));
    await assertFails(getDoc(doc(anonCtx().firestore(), 'users', 'alice', 'watchlist', '1')));
    await assertFails(getDocs(collection(bobCtx().firestore(), 'users', 'alice', 'watchlist')));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'users', 'alice', 'watchlist', '1')));
    await assertFails(setDoc(doc(bobCtx().firestore(), 'users', 'alice', 'watchlist', '1'), { status: 'completed' }));
  });

  it('chatEventRsvps: yalnız uid + ISO tarih; fazla alan ve sahte uid reddedilir', async () => {
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(
      setDoc(doc(aliceDb, 'chatEventRsvps', 'alice'), { uid: 'alice', createdAt: new Date().toISOString() })
    );
    await assertFails(
      setDoc(doc(aliceDb, 'chatEventRsvps', 'alice'), { uid: 'alice', createdAt: new Date().toISOString(), extra: 1 })
    );
    await assertFails(
      setDoc(doc(aliceDb, 'chatEventRsvps', 'bob'), { uid: 'bob', createdAt: new Date().toISOString() })
    );
    await assertFails(
      setDoc(doc(aliceDb, 'chatEventRsvps', 'alice'), { uid: 'bob', createdAt: new Date().toISOString() })
    );
  });
});

describe('confessions — paylaşımlı itiraf panosu', () => {
  const validNote = (overrides: Record<string, unknown> = {}) => ({
    text: 'Bu paylasimli panoda bir itiraf denemesidir.',
    topic: 'secret',
    color: 'yellow',
    authorAlias: 'gece_yolcu_42',
    createdAt: serverTimestamp(),
    hearts: 0,
    gasps: 0,
    same: 0,
    commentCount: 0,
    reportCount: 0,
    status: 'visible',
    ...overrides,
  });

  const noteData = (overrides: Record<string, unknown> = {}) => ({
    ...validNote(),
    createdAt: new Date(),
    ...overrides,
  });

  const createNote = async (
    db: Parameters<typeof writeBatch>[0],
    uid: string,
    id = 'n1',
    overrides: Record<string, unknown> = {},
    withPrivate = true,
  ) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'confessions', id), validNote(overrides));
    if (withPrivate) batch.set(doc(db, 'confessions', id, 'private', 'author'), { authorUid: uid });
    return batch.commit();
  };

  it('geçerli not + private/author batch’i kabul edilir; private belge olmadan reddedilir', async () => {
    const aliceDb = aliceCtx().firestore();
    await assertSucceeds(createNote(aliceDb, 'alice', 'n1'));
    await assertFails(createNote(aliceDb, 'alice', 'n2', {}, false));
    // Private author başkasının uid'ini taşıyamaz.
    const bobDb = bobCtx().firestore();
    const batch = writeBatch(bobDb);
    batch.set(doc(bobDb, 'confessions', 'n3'), validNote());
    batch.set(doc(bobDb, 'confessions', 'n3', 'private', 'author'), { authorUid: 'alice' });
    await assertFails(batch.commit());
    // private/author yalnız admin-only okunur: moderatör anonim yazar kimliğini göremez.
    await seed('confessions/n4', noteData());
    await seed('confessions/n4/private/author', { authorUid: 'alice' });
    await assertFails(getDoc(doc(moderatorCtx().firestore(), 'confessions', 'n4', 'private', 'author')));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'confessions', 'n4', 'private', 'author')));
    const modDb = testEnv.authenticatedContext('mod2').firestore();
    await seed('users/mod2', { name: 'Mod', role: 'moderator' });
    await assertFails(getDoc(doc(modDb, 'confessions', 'n4', 'private', 'author')));
    await assertSucceeds(getDoc(doc(modDb, 'confessions', 'n4')));
  });

  it('anonymous sağlayıcı token’ı canWrite gerektiren yazımları reddeder', async () => {
    const anonProviderDb = testEnv.authenticatedContext('anon-provider', {
      firebase: { sign_in_provider: 'anonymous', identities: {} },
    }).firestore();
    const batch = writeBatch(anonProviderDb);
    batch.set(doc(anonProviderDb, 'confessions', 'n-anon'), validNote());
    batch.set(doc(anonProviderDb, 'confessions', 'n-anon', 'private', 'author'), { authorUid: 'anon-provider' });
    await assertFails(batch.commit());
    await assertFails(
      addDoc(collection(anonProviderDb, 'globalChat'), {
        text: 'anonim saglayici mesaji',
        roomId: 'genel',
        uid: 'anon-provider',
        name: 'Anon',
        avatar: '',
        createdAt: serverTimestamp(),
      }),
    );
  });

  it('anonim, banlı ve bozuk alanlı not oluşturma reddedilir', async () => {
    const anonDb = anonCtx().firestore();
    const batch = writeBatch(anonDb);
    batch.set(doc(anonDb, 'confessions', 'n1'), validNote());
    batch.set(doc(anonDb, 'confessions', 'n1', 'private', 'author'), { authorUid: 'anon' });
    await assertFails(batch.commit());

    const aliceDb = aliceCtx().firestore();
    const invalidVariants: Array<Record<string, unknown>> = [
      { text: 'kisa' },
      { text: 'x'.repeat(281) },
      { topic: 'politics' },
      { color: 'neon' },
      { authorAlias: 'Buyuk Harf' },
      { authorAlias: 'x' },
      { hearts: 1 },
      { gasps: 2 },
      { same: 3 },
      { commentCount: 1 },
      { reportCount: 1 },
      { status: 'hidden' },
      { createdAt: new Date() },
      { extra: true },
    ];
    for (let i = 0; i < invalidVariants.length; i += 1) {
      await assertFails(
        createNote(aliceDb, 'alice', `bad-${i}`, invalidVariants[i]),
      );
    }
  });

  it('okuma: görünür not herkese açık; gizli not yalnız admin; filtreli sorgu çalışır', async () => {
    await seed('confessions/visible1', noteData({ createdAt: new Date(1000) }));
    await seed('confessions/hidden1', noteData({ status: 'hidden', createdAt: new Date(2000) }));
    const anonDb = anonCtx().firestore();
    await assertSucceeds(getDoc(doc(anonDb, 'confessions', 'visible1')));
    await assertFails(getDoc(doc(anonDb, 'confessions', 'hidden1')));
    await assertSucceeds(
      getDocs(
        query(
          collection(anonDb, 'confessions'),
          where('status', '==', 'visible'),
          orderBy('createdAt', 'desc'),
          limit(10),
        ),
      ),
    );
    // Filtresiz liste kuralı kanıtlayamaz; admin tüm notları listeleyebilir.
    await assertFails(getDocs(query(collection(anonDb, 'confessions'), limit(10))));
    await assertSucceeds(getDocs(query(collection(bootstrapAdminCtx().firestore(), 'confessions'), limit(10))));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'confessions', 'hidden1')));

    await seed('confessions/visible1/private/author', { authorUid: 'alice' });
    await assertFails(getDoc(doc(bobCtx().firestore(), 'confessions', 'visible1', 'private', 'author')));
    await assertSucceeds(getDoc(doc(bootstrapAdminCtx().firestore(), 'confessions', 'visible1', 'private', 'author')));
  });

  it('tepkiler: yalnız aynı işlemdeki reaction belgesiyle ±1; forged artış reddedilir', async () => {
    await seed('confessions/n1', noteData());
    const bobDb = bobCtx().firestore();
    const reactionRef = doc(bobDb, 'confessions', 'n1', 'reactions', 'bob');
    const noteRef = doc(bobDb, 'confessions', 'n1');

    // Belgesiz doğrudan artış reddedilir.
    await assertFails(updateDoc(noteRef, { hearts: 1 }));
    await assertFails(updateDoc(noteRef, { hearts: 5 }));
    await assertFails(updateDoc(noteRef, { text: 'kurcalandi' }));

    // 3 aşamalı desync regresyonu: reaction belgesi sayaç değişmeden
    // tek başına yazılamaz (aksi hâlde false→true döngüsüyle sayaç şişer).
    await assertFails(setDoc(reactionRef, { hearts: true, gasps: false, same: false }));
    await assertFails(
      setDoc(doc(bobDb, 'confessions', 'n1', 'reactions', 'alice'), { hearts: true, gasps: false, same: false }),
    );

    const addHeart = writeBatch(bobDb);
    addHeart.set(reactionRef, { hearts: true, gasps: false, same: false });
    addHeart.update(noteRef, { hearts: increment(1) });
    await assertSucceeds(addHeart.commit());

    // Aynı bayrak tekrar +1 yapılamaz; standalone kapatma da reddedilir.
    const addAgain = writeBatch(bobDb);
    addAgain.set(reactionRef, { hearts: true, gasps: true, same: false });
    addAgain.update(noteRef, { hearts: increment(1) });
    await assertFails(addAgain.commit());
    await assertFails(updateDoc(reactionRef, { hearts: false }));
    await assertFails(
      setDoc(doc(bobDb, 'confessions', 'n1', 'reactions', 'alice'), { hearts: true, gasps: false, same: false }),
    );
    await assertFails(getDoc(doc(bobCtx().firestore(), 'confessions', 'n1', 'reactions', 'alice')));
    await assertSucceeds(getDoc(reactionRef));

    // Toggle-off: bayrak true→false ve sayaç -1.
    const removeHeart = writeBatch(bobDb);
    removeHeart.update(reactionRef, { hearts: false });
    removeHeart.update(noteRef, { hearts: increment(-1) });
    await assertSucceeds(removeHeart.commit());

    // İkinci kez -1 denemesi reddedilir; standalone açma yine reddedilir.
    const removeAgain = writeBatch(bobDb);
    removeAgain.update(reactionRef, { hearts: false });
    removeAgain.update(noteRef, { hearts: increment(-1) });
    await assertFails(removeAgain.commit());
    await assertFails(updateDoc(reactionRef, { hearts: true }));

    // Meşru döngü hâlâ çalışır: aynı transaction'la yeniden açma.
    const reAddHeart = writeBatch(bobDb);
    reAddHeart.update(reactionRef, { hearts: true });
    reAddHeart.update(noteRef, { hearts: increment(1) });
    await assertSucceeds(reAddHeart.commit());

    // Admin gizleyince sıradan kullanıcı sayaç/tepki yazamaz.
    await assertSucceeds(updateDoc(doc(bootstrapAdminCtx().firestore(), 'confessions', 'n1'), { status: 'hidden' }));
    const hiddenReact = writeBatch(bobDb);
    hiddenReact.set(doc(bobDb, 'confessions', 'n1', 'reactions', 'bob'), { hearts: true, gasps: false, same: false });
    hiddenReact.update(noteRef, { hearts: increment(1) });
    await assertFails(hiddenReact.commit());
  });

  it('yorumlar: yeni yorumla commentCount +1; forged sayaç ve gizli yorum okuma reddedilir', async () => {
    await seed('confessions/n1', noteData());
    const bobDb = bobCtx().firestore();
    const noteRef = doc(bobDb, 'confessions', 'n1');
    const commentRef = doc(bobDb, 'confessions', 'n1', 'comments', 'c1');

    await assertFails(updateDoc(noteRef, { commentCount: 1, lastCommentId: 'c1' }));
    await assertFails(updateDoc(noteRef, { commentCount: 5, lastCommentId: 'c1' }));
    // Sayaç güncellemesi olmadan standalone yorum yazılamaz.
    await assertFails(
      setDoc(commentRef, {
        text: 'Sayaçsız yorum denemesi.',
        authorAlias: 'gece_yolcu_42',
        createdAt: serverTimestamp(),
        likes: 0,
        status: 'visible',
      }),
    );

    const addComment = writeBatch(bobDb);
    addComment.set(commentRef, {
      text: 'Bu gercek bir yorum.',
      authorAlias: 'gece_yolcu_42',
      createdAt: serverTimestamp(),
      likes: 0,
      status: 'visible',
    });
    addComment.update(noteRef, { commentCount: increment(1), lastCommentId: 'c1' });
    await assertSucceeds(addComment.commit());

    // Anonim yorum yazamaz; bozuk alanlı yorum reddedilir.
    const anonDb = anonCtx().firestore();
    const anonComment = writeBatch(anonDb);
    anonComment.set(doc(anonDb, 'confessions', 'n1', 'comments', 'c2'), {
      text: 'anonim yorum', authorAlias: 'gece_yolcu_42', createdAt: serverTimestamp(), likes: 0, status: 'visible',
    });
    anonComment.update(doc(anonDb, 'confessions', 'n1'), { commentCount: increment(1), lastCommentId: 'c2' });
    await assertFails(anonComment.commit());

    const badComment = writeBatch(bobDb);
    badComment.set(doc(bobDb, 'confessions', 'n1', 'comments', 'c3'), {
      text: 'x'.repeat(241), authorAlias: 'gece_yolcu_42', createdAt: serverTimestamp(), likes: 0, status: 'visible',
    });
    badComment.update(noteRef, { commentCount: increment(1), lastCommentId: 'c3' });
    await assertFails(badComment.commit());

    // Görünür yorumu anonim okur; gizli yorum tek başına okunamaz, filtreli sorgu dışında kalır.
    await seed('confessions/n1/comments/c2', {
      text: 'gizli yorum', authorAlias: 'gece_yolcu_42', createdAt: new Date(), likes: 0, status: 'hidden',
    });
    await assertSucceeds(getDoc(doc(anonDb, 'confessions', 'n1', 'comments', 'c1')));
    await assertFails(getDoc(doc(anonDb, 'confessions', 'n1', 'comments', 'c2')));
    await assertSucceeds(
      getDocs(query(collection(anonDb, 'confessions', 'n1', 'comments'), where('status', '==', 'visible'), orderBy('createdAt', 'asc'), limit(50))),
    );

    // Yorum metni/sayacı doğrudan değiştirilemez; admin gizleyebilir.
    await assertFails(updateDoc(commentRef, { text: 'degisti' }));
    await assertFails(updateDoc(commentRef, { likes: 5 }));
    await assertSucceeds(deleteDoc(doc(bootstrapAdminCtx().firestore(), 'confessions', 'n1', 'comments', 'c2')));
  });

  it('yorum beğenisi: like belgesiyle ±1; forged beğeni ve başkasının belgesi reddedilir', async () => {
    await seed('confessions/n1', noteData());
    await seed('confessions/n1/comments/c1', {
      text: 'begenilecek yorum', authorAlias: 'gece_yolcu_42', createdAt: new Date(), likes: 0, status: 'visible',
    });
    const bobDb = bobCtx().firestore();
    const likeRef = doc(bobDb, 'confessions', 'n1', 'comments', 'c1', 'likes', 'bob');
    const commentRef = doc(bobDb, 'confessions', 'n1', 'comments', 'c1');

    await assertFails(updateDoc(commentRef, { likes: 1 }));
    // Standalone like create/delete sayaçla eşleşmeden reddedilir.
    await assertFails(setDoc(likeRef, { likerUid: 'bob', createdAt: serverTimestamp() }));
    const like = writeBatch(bobDb);
    like.set(likeRef, { likerUid: 'bob', createdAt: serverTimestamp() });
    like.update(commentRef, { likes: increment(1) });
    await assertSucceeds(like.commit());
    await assertFails(setDoc(doc(bobDb, 'confessions', 'n1', 'comments', 'c1', 'likes', 'alice'), { likerUid: 'bob', createdAt: serverTimestamp() }));
    await assertFails(getDoc(doc(bobCtx().firestore(), 'confessions', 'n1', 'comments', 'c1', 'likes', 'alice')));
    await assertSucceeds(getDoc(likeRef));
    await assertFails(deleteDoc(likeRef));

    const unlike = writeBatch(bobDb);
    unlike.delete(likeRef);
    unlike.update(commentRef, { likes: increment(-1) });
    await assertSucceeds(unlike.commit());
    await assertFails(setDoc(likeRef, { likerUid: 'bob', createdAt: serverTimestamp() }));
  });

  it('bildirim: rapor belgesi + reportCount +1; tekrar/forged artış reddedilir; admin yönetir', async () => {
    await seed('confessions/n1', noteData());
    const bobDb = bobCtx().firestore();
    const noteRef = doc(bobDb, 'confessions', 'n1');
    const reportRef = doc(bobDb, 'confessions', 'n1', 'reports', 'bob');
    const report = { noteId: 'n1', reporterUid: 'bob', reason: 'spam', status: 'open', createdAt: serverTimestamp() };

    await assertFails(updateDoc(noteRef, { reportCount: 1 }));
    // Sayaç +1 olmadan standalone rapor belgesi de yazılamaz.
    await assertFails(setDoc(reportRef, report));
    const send = writeBatch(bobDb);
    send.set(reportRef, report);
    send.update(noteRef, { reportCount: increment(1) });
    await assertSucceeds(send.commit());

    // Aynı kullanıcı ikinci kez raporlayamaz; başkası bob'ın raporunu okuyamaz.
    const duplicate = writeBatch(bobDb);
    duplicate.set(reportRef, { ...report, createdAt: serverTimestamp() });
    duplicate.update(noteRef, { reportCount: increment(1) });
    await assertFails(duplicate.commit());
    await assertFails(getDoc(doc(aliceCtx().firestore(), 'confessions', 'n1', 'reports', 'bob')));
    await assertSucceeds(getDoc(reportRef));

    // İkinci kullanıcı kendi raporuyla +1 daha ekleyebilir.
    const aliceDb = aliceCtx().firestore();
    const second = writeBatch(aliceDb);
    second.set(doc(aliceDb, 'confessions', 'n1', 'reports', 'alice'), {
      noteId: 'n1', reporterUid: 'alice', reason: 'harassment', status: 'open', createdAt: serverTimestamp(),
    });
    second.update(doc(aliceDb, 'confessions', 'n1'), { reportCount: increment(1) });
    await assertSucceeds(second.commit());

    // Admin: yoksay (reportCount=0), gizle, kaldır, geri al.
    const adminDb = bootstrapAdminCtx().firestore();
    await assertSucceeds(updateDoc(doc(adminDb, 'confessions', 'n1'), { reportCount: 0 }));
    await assertSucceeds(updateDoc(doc(adminDb, 'confessions', 'n1'), { status: 'hidden' }));
    await assertFails(getDoc(doc(anonCtx().firestore(), 'confessions', 'n1')));
    await assertSucceeds(updateDoc(doc(adminDb, 'confessions', 'n1'), { status: 'removed' }));
    await assertSucceeds(updateDoc(doc(adminDb, 'confessions', 'n1'), { status: 'visible' }));
    await assertSucceeds(getDoc(doc(anonCtx().firestore(), 'confessions', 'n1')));
    await assertFails(deleteDoc(doc(bobCtx().firestore(), 'confessions', 'n1')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'confessions', 'n1')));
  });
});
