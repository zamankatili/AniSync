/**
 * İtiraf Panosu — seed content + shared types.
 *
 * Bu dosyadaki metinler kullanıcı içeriğidir (örnek itiraflar), arayüz metni
 * değildir. Arayüz etiketleri `i18nProductPass.ts` içindeki `confession_*`
 * anahtarlarından gelir.
 */

export type ConfessionTopic = 'gossip' | 'love' | 'funny' | 'secret' | 'rant';
export type ConfessionColor = 'yellow' | 'pink' | 'mint' | 'sky' | 'peach' | 'lilac';
export type ConfessionReaction = 'hearts' | 'gasps' | 'same';
export type ConfessionReactionState = Record<ConfessionReaction, boolean>;

export interface ConfessionComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  likes: number;
}

export interface ConfessionNote {
  id: string;
  text: string;
  topic: ConfessionTopic;
  color: ConfessionColor;
  author: string;
  createdAt: string;
  hearts: number;
  gasps: number;
  same: number;
  comments: ConfessionComment[];
  /**
   * Paylaşımlı panoda yorumlar ayrı alt koleksiyondan gelir; kart üzerindeki
   * sayı bu alandan okunur. Eski/örnek kayıtlarda yoksa `comments.length`.
   */
  commentCount?: number;
  hot?: boolean;
  /** Örnek/demo içerik — gerçek kullanıcı kaydı değil. */
  seed?: boolean;
}

export const CONFESSION_TOPICS: ConfessionTopic[] = ['gossip', 'love', 'funny', 'secret', 'rant'];

export const CONFESSION_TEXT_MIN = 5;
export const CONFESSION_TEXT_MAX = 280;
export const CONFESSION_COMMENT_MAX = 240;

export const getConfessionCommentCount = (note: ConfessionNote): number =>
  typeof note.commentCount === 'number' ? note.commentCount : note.comments.length;

const isRecordValue = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const toIsoTimestamp = (value: unknown): string | null => {
  if (isIsoDate(value)) return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (!isRecordValue(value)) return null;
  const maybeTimestamp = value as { toDate?: () => unknown; seconds?: unknown };
  if (typeof maybeTimestamp.toDate === 'function') {
    try {
      const date = maybeTimestamp.toDate();
      if (date instanceof Date && !Number.isNaN(date.getTime())) return date.toISOString();
    } catch {
      return null;
    }
  }
  if (typeof maybeTimestamp.seconds === 'number' && Number.isFinite(maybeTimestamp.seconds)) {
    return new Date(maybeTimestamp.seconds * 1000).toISOString();
  }
  return null;
};

/**
 * Firestore `confessions/{id}` belgesini güvenli UI modeline çevirir.
 * Yalnız `status == 'visible'` kayıtlar kabul edilir; bilinmeyen topic/color
 * veya eksik alanlar sessizce elenir (bozuk belge palet erişimini kıramaz).
 */
export const confessionNoteFromFirestore = (
  id: string,
  data: unknown,
): ConfessionNote | null => {
  if (!isRecordValue(data) || !isNonEmptyString(id)) return null;
  if (data.status !== 'visible') return null;
  if (
    typeof data.text !== 'string' ||
    data.text.length < CONFESSION_TEXT_MIN ||
    data.text.length > CONFESSION_TEXT_MAX
  ) {
    return null;
  }
  if (
    typeof data.topic !== 'string' ||
    !(CONFESSION_TOPICS as readonly string[]).includes(data.topic)
  ) {
    return null;
  }
  if (
    typeof data.color !== 'string' ||
    !(CONFESSION_COLORS as readonly string[]).includes(data.color)
  ) {
    return null;
  }
  const authorAlias = isNonEmptyString(data.authorAlias) ? data.authorAlias : null;
  const createdAt = toIsoTimestamp(data.createdAt);
  if (!authorAlias || !createdAt) return null;

  const hearts = toCount(data.hearts);
  const gasps = toCount(data.gasps);
  const same = toCount(data.same);
  const note: ConfessionNote = {
    id,
    text: data.text,
    topic: data.topic as ConfessionTopic,
    color: data.color as ConfessionColor,
    author: authorAlias,
    createdAt,
    hearts,
    gasps,
    same,
    commentCount: toCount(data.commentCount),
    comments: [],
  };
  if (hearts + gasps + same >= 30) note.hot = true;
  return note;
};

/**
 * Firestore `confessions/{noteId}/comments/{id}` belgesini UI modeline çevirir.
 * Gizlenmiş/kaldırılmış yorumlar istemciye hiç dönmez.
 */
export const confessionCommentFromFirestore = (
  id: string,
  data: unknown,
): ConfessionComment | null => {
  if (!isRecordValue(data) || !isNonEmptyString(id)) return null;
  if (data.status !== 'visible') return null;
  if (
    typeof data.text !== 'string' ||
    data.text.trim().length === 0 ||
    data.text.length > CONFESSION_COMMENT_MAX
  ) {
    return null;
  }
  const authorAlias = isNonEmptyString(data.authorAlias) ? data.authorAlias : null;
  const createdAt = toIsoTimestamp(data.createdAt);
  if (!authorAlias || !createdAt) return null;
  return {
    id,
    author: authorAlias,
    text: data.text,
    createdAt,
    likes: toCount(data.likes),
  };
};

export type ConfessionStatus = 'visible' | 'hidden' | 'removed';

export interface ConfessionModerationRow {
  id: string;
  text: string;
  topic: ConfessionTopic;
  color: ConfessionColor;
  authorAlias: string;
  createdAt: string;
  hearts: number;
  gasps: number;
  same: number;
  commentCount: number;
  reportCount: number;
  status: ConfessionStatus;
}

/** Admin moderasyon kuyruğu için durum fark etmeksizin not belgesini doğrular. */
export const confessionModerationRowFromFirestore = (
  id: string,
  data: unknown,
): ConfessionModerationRow | null => {
  if (!isRecordValue(data) || !isNonEmptyString(id)) return null;
  if (data.status !== 'visible' && data.status !== 'hidden' && data.status !== 'removed') {
    return null;
  }
  if (typeof data.text !== 'string' || data.text.trim().length === 0) return null;
  if (
    typeof data.topic !== 'string' ||
    !(CONFESSION_TOPICS as readonly string[]).includes(data.topic) ||
    typeof data.color !== 'string' ||
    !(CONFESSION_COLORS as readonly string[]).includes(data.color)
  ) {
    return null;
  }
  const authorAlias = isNonEmptyString(data.authorAlias) ? data.authorAlias : null;
  const createdAt = toIsoTimestamp(data.createdAt);
  if (!authorAlias || !createdAt) return null;
  return {
    id,
    text: data.text,
    topic: data.topic as ConfessionTopic,
    color: data.color as ConfessionColor,
    authorAlias,
    createdAt,
    hearts: toCount(data.hearts),
    gasps: toCount(data.gasps),
    same: toCount(data.same),
    commentCount: toCount(data.commentCount),
    reportCount: toCount(data.reportCount),
    status: data.status,
  };
};

const ALIAS_ADJECTIVES = [
  'gece', 'sessiz', 'mavi', 'kirmizi', 'kayip', 'gizli', 'hizli', 'yorgun',
  'merakli', 'uzak', 'karanlik', 'parlak', 'sakin', 'sert', 'tatli', 'vahsi',
] as const;

const ALIAS_NOUNS = [
  'yolcu', 'kedi', 'baykus', 'korsan', 'hayalet', 'muhabir', 'izleyici', 'avci',
  'bekci', 'yazar', 'okur', 'fener', 'golge', 'yildiz', 'kapi', 'defter',
] as const;

/**
 * Panoda görünen anonim takma ad. E-posta/uid içermez; sunucu tarafında
 * yazar kimliği yalnızca `private/author` alt belgesinde tutulur.
 */
export const generateConfessionAlias = (random: () => number = Math.random): string => {
  const pick = <T,>(list: readonly T[]): T => {
    const raw = Math.floor(random() * list.length);
    const index = Number.isFinite(raw) ? Math.max(0, Math.min(list.length - 1, raw)) : 0;
    return list[index];
  };
  const numberRaw = Math.floor(random() * 90) + 10;
  const number = Number.isFinite(numberRaw) ? Math.max(10, Math.min(99, numberRaw)) : 10;
  return `${pick(ALIAS_ADJECTIVES)}_${pick(ALIAS_NOUNS)}_${number}`;
};

export const CONFESSION_TOPIC_KEY: Record<ConfessionTopic, string> = {
  gossip: 'confession_filter_gossip',
  love: 'confession_filter_love',
  funny: 'confession_filter_funny',
  secret: 'confession_filter_secret',
  rant: 'confession_filter_rant',
};

export const CONFESSION_COLORS: ConfessionColor[] = ['yellow', 'pink', 'mint', 'sky', 'peach', 'lilac'];

export const CONFESSION_PALETTES: Record<ConfessionColor, { paper: string; ink: string; line: string; tape: string }> = {
  yellow: { paper: '#fde68a', ink: '#1c1917', line: 'rgba(120, 53, 15, 0.12)', tape: 'rgba(255, 255, 255, 0.52)' },
  pink: { paper: '#fbcfe8', ink: '#1f0716', line: 'rgba(157, 23, 77, 0.12)', tape: 'rgba(255, 255, 255, 0.5)' },
  mint: { paper: '#bbf7d0', ink: '#052e16', line: 'rgba(21, 128, 61, 0.12)', tape: 'rgba(255, 255, 255, 0.52)' },
  sky: { paper: '#bfdbfe', ink: '#0c1a3a', line: 'rgba(29, 78, 216, 0.12)', tape: 'rgba(255, 255, 255, 0.52)' },
  peach: { paper: '#fed7aa', ink: '#2b1204', line: 'rgba(194, 65, 12, 0.12)', tape: 'rgba(255, 255, 255, 0.5)' },
  lilac: { paper: '#ddd6fe', ink: '#1e103f', line: 'rgba(109, 40, 217, 0.12)', tape: 'rgba(255, 255, 255, 0.52)' },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

const toCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;

const parseConfessionComment = (value: unknown): ConfessionComment | null => {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.author) ||
    !isNonEmptyString(value.text) ||
    !isIsoDate(value.createdAt)
  ) {
    return null;
  }
  return {
    id: value.id,
    author: value.author,
    text: value.text,
    createdAt: value.createdAt,
    likes: toCount(value.likes),
  };
};

/**
 * localStorage'dan okunan ham kaydı doğrular.
 *
 * Geçersiz notları eler; sayısal alanları güvenli değerlere indirger ve
 * geçersiz yorumları düşürür. Bilinmeyen topic/color değerleri palet
 * erişimini kıramasın diye not tamamen reddedilir.
 */
export const parseConfessionNotes = (value: unknown): ConfessionNote[] => {
  if (!Array.isArray(value)) return [];
  const notes: ConfessionNote[] = [];

  for (const item of value) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.text) || !isNonEmptyString(item.author)) {
      continue;
    }
    if (
      typeof item.topic !== 'string' ||
      !(CONFESSION_TOPICS as readonly string[]).includes(item.topic)
    ) {
      continue;
    }
    if (
      typeof item.color !== 'string' ||
      !(CONFESSION_COLORS as readonly string[]).includes(item.color)
    ) {
      continue;
    }
    if (!isIsoDate(item.createdAt)) continue;

    const comments = Array.isArray(item.comments)
      ? item.comments
          .map(parseConfessionComment)
          .filter((comment): comment is ConfessionComment => comment !== null)
      : [];

    const note: ConfessionNote = {
      id: item.id,
      text: item.text,
      topic: item.topic as ConfessionTopic,
      color: item.color as ConfessionColor,
      author: item.author,
      createdAt: item.createdAt,
      hearts: toCount(item.hearts),
      gasps: toCount(item.gasps),
      same: toCount(item.same),
      comments,
    };
    if (typeof item.commentCount === 'number' && Number.isFinite(item.commentCount)) {
      note.commentCount = toCount(item.commentCount);
    }
    if (item.hot === true) note.hot = true;
    if (item.seed === true) note.seed = true;
    notes.push(note);
  }

  return notes;
};

const minutesAgo = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();

const SEED_CONFESSION_DATA: Omit<ConfessionNote, 'seed'>[] = [
  {
    id: 'conf-1',
    text: "3 yıldır One Piece'e 'başladım' diyorum ama daha 40. bölümdeyim. Filler soran herkese gülümseyip konuyu değiştiriyorum.",
    topic: 'secret',
    color: 'yellow',
    author: 'korsan_adayi_07',
    createdAt: minutesAgo(6),
    hearts: 47,
    gasps: 12,
    same: 31,
    hot: true,
    comments: [
      { id: 'c1-1', author: 'grandline_emeklisi', text: '40 mı? Ben 12. bölümde bıraktım, sen resmen maratoncusun.', createdAt: minutesAgo(4), likes: 12 },
      { id: 'c1-2', author: 'filler_avcisi', text: 'Filler listesi gönderdim, görünce bana dua edeceksin.', createdAt: minutesAgo(3), likes: 8 },
      { id: 'c1-3', author: 'gece_kusu', text: 'Bu itiraf değil, toplumsal bir yara.', createdAt: minutesAgo(2), likes: 21 },
    ],
  },
  {
    id: 'conf-2',
    text: "İlk buluşmamızda ona 'hangi animeyi izliyorsun?' diye sordum. 'Anime sevmiyorum' dedi. Yine de evlendik. Hâlâ içimde bir yer kanıyor.",
    topic: 'love',
    color: 'pink',
    author: 'romantik_otaku',
    createdAt: minutesAgo(18),
    hearts: 92,
    gasps: 26,
    same: 44,
    hot: true,
    comments: [
      { id: 'c2-1', author: 'cay_kahve', text: 'Aşk bazen altyazı istemez.', createdAt: minutesAgo(12), likes: 18 },
      { id: 'c2-2', author: 'shipper_anne', text: 'Çocuğa anime izletme görevi sana düştü, biliyorsun.', createdAt: minutesAgo(9), likes: 25 },
    ],
  },
  {
    id: 'conf-3',
    text: "Anime kafede çalışan arkadaşımın menüsüne 'özel sos' diye 40 TL ekledim. Sos, marketten aldığımız mayonezdi. Kimse fark etmedi, ben hâlâ gülüyorum.",
    topic: 'gossip',
    color: 'mint',
    author: 'sos_komplocusu',
    createdAt: minutesAgo(35),
    hearts: 38,
    gasps: 30,
    same: 9,
    comments: [
      { id: 'c3-1', author: 'ketcap_isyani', text: 'Bu yüzden ketçap istiyorum artık.', createdAt: minutesAgo(25), likes: 9 },
      { id: 'c3-2', author: 'pano_bekcisi', text: 'Pano bekçisi olarak bunu not ettim.', createdAt: minutesAgo(20), likes: 3 },
    ],
  },
  {
    id: 'conf-4',
    text: 'FMA Brotherhood\'u 2x hızda izledim. Evet, 2x. Dizi bittiğinde herkesten önce finali konuşabilmek için yaptım. Pişman değilim, sadece biraz yorgunum.',
    topic: 'funny',
    color: 'sky',
    author: 'hiz_izleyicisi',
    createdAt: minutesAgo(52),
    hearts: 66,
    gasps: 18,
    same: 23,
    hot: true,
    comments: [
      { id: 'c4-1', author: 'aglayan_izleyici', text: "2x'te bile ağladın mı bari?", createdAt: minutesAgo(31), likes: 14 },
      { id: 'c4-2', author: 'final_analisti', text: 'Bu suçu örtmeye çalışan bir itiraf görüyorum.', createdAt: minutesAgo(27), likes: 7 },
    ],
  },
  {
    id: 'conf-5',
    text: 'AoT finalini savunan herkesle tartışmaya hazırım ama kimse beni dinlemiyor. Bu bir itiraf değil, açık bir dava. Gerekirse pano kapanana kadar buradayım.',
    topic: 'rant',
    color: 'peach',
    author: 'final_avukati',
    createdAt: minutesAgo(61),
    hearts: 54,
    gasps: 33,
    same: 19,
    comments: [
      { id: 'c5-1', author: 'juri_uyesi', text: 'Dava açıldı, jüri toplandı.', createdAt: minutesAgo(49), likes: 22 },
      { id: 'c5-2', author: 'savunma_avukati', text: 'Ben savunmaya geçiyorum, hazır ol.', createdAt: minutesAgo(44), likes: 16 },
    ],
  },
  {
    id: 'conf-6',
    text: "Kardeşimin Crunchyroll hesabını 11 aydır kullanıyorum. Kendi kartım var ama onunki daha uygun diye iptal etmedim. Her ay 'yenilemeyi unuttum' diyorum.",
    topic: 'secret',
    color: 'lilac',
    author: 'abla_karti',
    createdAt: minutesAgo(122),
    hearts: 74,
    gasps: 21,
    same: 39,
    comments: [
      { id: 'c6-1', author: 'kardes_takibi', text: 'Kardeşin bunu okuyorsa şimdi kaç.', createdAt: minutesAgo(90), likes: 30 },
      { id: 'c6-2', author: 'aile_butcesi', text: 'Aile bütçesine katkı denir buna.', createdAt: minutesAgo(84), likes: 11 },
    ],
  },
  {
    id: 'conf-7',
    text: 'Manga spoiler\'ını bilerek yaydım. Sonra özür dilemek yerine hesabımı kapattım ve yeni bir hesapla aynı gruba döndüm. Kimse tanımadı.',
    topic: 'gossip',
    color: 'yellow',
    author: 'yeni_hesap_eski_ben',
    createdAt: minutesAgo(183),
    hearts: 81,
    gasps: 52,
    same: 17,
    hot: true,
    comments: [
      { id: 'c7-1', author: 'sessiz_okuyucu', text: 'Sen o hesap mısın?', createdAt: minutesAgo(120), likes: 40 },
      { id: 'c7-2', author: 'spoiler_dedektifi', text: 'Bu pano bir dedikodu madeni.', createdAt: minutesAgo(111), likes: 25 },
    ],
  },
  {
    id: 'conf-8',
    text: "Sırf sevdiğim karaktere benzemek için 6 ay aynı saç modeliyle gezdim. Kuaför her gittiğimde 'emin misin?' diye sordu. Evet, emindim. Pişman değilim.",
    topic: 'love',
    color: 'pink',
    author: 'karakter_kopyasi',
    createdAt: minutesAgo(241),
    hearts: 63,
    gasps: 11,
    same: 28,
    comments: [
      { id: 'c8-1', author: 'merakli_kuafor', text: 'Hangi karakter, merak ettim.', createdAt: minutesAgo(180), likes: 19 },
      { id: 'c8-2', author: 'sac_modeli_onay', text: 'Bu bir yaşam tarzı.', createdAt: minutesAgo(160), likes: 8 },
    ],
  },
  {
    id: 'conf-9',
    text: "AniSync'te kendi itirafımı beğenip kendime dedikodu yaptım. Sonra 'kim yazdı acaba' diye merak edenlere de cevap verdim. Bu platformda kimse beni tanımıyor.",
    topic: 'gossip',
    color: 'mint',
    author: 'kendi_dedikodum',
    createdAt: minutesAgo(302),
    hearts: 109,
    gasps: 48,
    same: 57,
    hot: true,
    comments: [
      { id: 'c9-1', author: 'fark_eden_biri', text: 'Bu itirafın sahibi benim, tanışabiliriz.', createdAt: minutesAgo(240), likes: 33 },
      { id: 'c9-2', author: 'meta_dedikodu', text: 'Kendine dedikodu yapmak yeni bir seviye.', createdAt: minutesAgo(230), likes: 12 },
    ],
  },
  {
    id: 'conf-10',
    text: 'İzlediğim animeleri puanlamıyorum çünkü hiçbirine 10 vermeye kıyamıyorum. 9 verince de sanki ihanet etmiş gibi hissediyorum. Yıldız sistemi beni yordu.',
    topic: 'secret',
    color: 'sky',
    author: 'puan_vermeyen',
    createdAt: minutesAgo(423),
    hearts: 42,
    gasps: 6,
    same: 36,
    comments: [
      { id: 'c10-1', author: 'hepsi_on', text: 'Hepsi 10 olsun, kimse üzülmesin.', createdAt: minutesAgo(360), likes: 10 },
      { id: 'c10-2', author: 'mal_puani_yok', text: 'Bu yüzden MAL puanım yok.', createdAt: minutesAgo(300), likes: 7 },
    ],
  },
  {
    id: 'conf-11',
    text: 'K-pop fan hesabımdan anime fan hesabıma geçerken iki ayrı kişiliğe bölündüm. İkisi de diğerini sevmiyor ama aynı kişiyiz. Bu bir kimlik krizi değil, içerik planı.',
    topic: 'funny',
    color: 'peach',
    author: 'iki_hesap_bir_ruh',
    createdAt: minutesAgo(540),
    hearts: 57,
    gasps: 14,
    same: 22,
    comments: [
      { id: 'c11-1', author: 'iki_hesap', text: 'İki hesap, iki hayat.', createdAt: minutesAgo(480), likes: 15 },
      { id: 'c11-2', author: 'uc_hesap', text: 'Ben de üç hesap var, yalnız değilsin.', createdAt: minutesAgo(420), likes: 9 },
    ],
  },
  {
    id: 'conf-12',
    text: 'Bir seiyuu konserinde ön sıraya geçmek için arkadaşımı kaybettim. Konser bittiğinde onu bulamadım. Üç yıl sonra hâlâ aynı şarkıda onu düşünüyorum. Değerdi ama özür dilerim.',
    topic: 'love',
    color: 'lilac',
    author: 'on_sira_pismanligi',
    createdAt: minutesAgo(720),
    hearts: 88,
    gasps: 31,
    same: 40,
    hot: true,
    comments: [
      { id: 'c12-1', author: 'konser_arkadasi', text: 'Bu itiraf fazla gerçek.', createdAt: minutesAgo(600), likes: 27 },
      { id: 'c12-2', author: 'sarki_hatirasi', text: 'Ön sıra için değmez demiştim ama şarkıyı duyunca anladım.', createdAt: minutesAgo(540), likes: 8 },
    ],
  },
];

/** Panoda örnek/demo etiketiyle gösterilen başlangıç notları. */
export const SEED_CONFESSIONS: ConfessionNote[] = SEED_CONFESSION_DATA.map((note) => ({
  ...note,
  seed: true,
}));
