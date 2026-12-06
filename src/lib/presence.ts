/**
 * Yaklaşık "şu an online" hesaplaması.
 *
 * Gerçek bir bağlantı durumu tutmak yerine periyodik kalp atışı yazılır.
 * Tam `lastSeen` zaman damgası yalnız özel `users/{uid}` dokümanında kalır
 * (G-01); halka açık yüzeyler `usersPublic/{uid}` aynasındaki kaba
 * 5 dakikalık aktivite kovası (`activeBucket`) ve gün anahtarını
 * (`activeDay`) okur — tam zaman asla aynaya çıkmaz, yalnız "son 5 dk içinde
 * aktif" bilgisi görünür (zaten ürünün gösterdiği şey budur).
 * Sekme kapanınca kova kendiliğinden bayatlar.
 */
export const PRESENCE_WINDOW_MS = 5 * 60 * 1000;
export const PRESENCE_BUCKET_MS = 5 * 60 * 1000;
export const PRESENCE_HEARTBEAT_MS = 60 * 1000;
export const PRESENCE_QUERY_LIMIT = 30;

/** Epoch ms'i 5 dakikalık aktivite kovası indeksine çevirir. */
export function getPresenceBucket(now = Date.now()): number {
  return Math.floor(now / PRESENCE_BUCKET_MS);
}

/** Yerel saate göre `YYYY-MM-DD` gün anahtarı (aktif-bugün sayacı için). */
export function formatLocalDayKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface OnlineMember {
  uid: string;
  name: string;
  handle: string;
  avatarSeed: string;
  photoURL: string | null;
  /** Epoch ms — Firestore `serverTimestamp()` değerinden okunur. */
  lastSeen: number;
}

function readText(value: unknown, maxLength = 120): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

/** Firestore Timestamp, sayı veya `{ seconds }` benzeri değeri epoch ms'e çevirir. */
export function readPresenceMillis(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value || typeof value !== 'object') return 0;

  const candidate = value as { toMillis?: unknown; seconds?: unknown };
  if (typeof candidate.toMillis === 'function') {
    const millis = (candidate.toMillis as () => unknown)();
    return typeof millis === 'number' && Number.isFinite(millis) ? millis : 0;
  }
  if (typeof candidate.seconds === 'number' && Number.isFinite(candidate.seconds)) {
    return candidate.seconds * 1000;
  }
  return 0;
}

/**
 * Bir `usersPublic/{uid}` aynasını çevrimiçi üyeye dönüştürür.
 * `lastSeen` yerine kova SONU yaklaşık zaman olarak taşınır; en fazla
 * bir kova (<5 dk) sapma gösterir ve göreli zaman gösteriminde
 * "az önce" düzeyinde kalır. Gelecek/bayat kova reddedilir.
 */
export function mapPresencePublicDoc(
  uid: string,
  data: Record<string, unknown> | null | undefined,
  now = Date.now(),
): OnlineMember | null {
  if (!uid || !data) return null;
  const bucket = data.activeBucket;
  if (typeof bucket !== 'number' || !Number.isFinite(bucket)) return null;
  const currentBucket = getPresenceBucket(now);
  if (bucket > currentBucket || bucket < currentBucket - 1) return null;

  const handle = readText(data.handle, 60);
  const name = readText(data.name, 80) || handle || 'Otaku';

  return {
    uid,
    name,
    handle,
    avatarSeed: readText(data.avatarSeed, 120),
    photoURL: readText(data.photoURL, 2048) || null,
    lastSeen: (Math.floor(bucket) + 1) * PRESENCE_BUCKET_MS,
  };
}

/**
 * Bir `users/{uid}` dokümanını çevrimiçi üyeye dönüştürür.
 * Alan yoksa veya pencere dışındaysa `null` döner; böylece eski hesaplar
 * yanlışlıkla "online" görünmez.
 */
export function mapPresenceDoc(
  uid: string,
  data: Record<string, unknown> | null | undefined,
  now = Date.now(),
): OnlineMember | null {
  if (!uid || !data) return null;
  const lastSeen = readPresenceMillis(data.lastSeen);
  if (lastSeen <= 0 || now - lastSeen > PRESENCE_WINDOW_MS) return null;

  const handle = readText(data.handle, 60);
  const name = readText(data.name, 80) || handle || 'Otaku';

  return {
    uid,
    name,
    handle,
    avatarSeed: readText(data.avatarSeed, 120),
    photoURL: readText(data.photoURL, 2048) || null,
    lastSeen,
  };
}

/** Zaman geçtikçe bayatlayan üyeleri listeden düşürür. */
export function filterOnlineMembers(members: OnlineMember[], now = Date.now()): OnlineMember[] {
  return members.filter((member) => member.lastSeen > 0 && now - member.lastSeen <= PRESENCE_WINDOW_MS);
}

/** İzleyicinin yerel saat diliminde gün başlangıcı (00:00) epoch ms. */
export function getLocalDayStart(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}
