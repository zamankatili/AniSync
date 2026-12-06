/**
 * Haftalık meydan okuma gün meta verilerinin ve soru içeriklerinin
 * çok dilli karşılıkları. Soru gövdeleri weeklyChallengeTranslations
 * overlay'inden gelir; çeviri yoksa Türkçe kaynak metne düşülür.
 */
import i18n from '../i18n';
import { WEEKLY_QUESTION_TRANSLATIONS_EN } from '../data/weeklyChallengeTranslations';
import { WEEKLY_QUESTION_TRANSLATIONS_JA } from '../data/weeklyChallengeTranslationsJa';
import { WEEKLY_QUESTION_TRANSLATIONS_FR } from '../data/weeklyChallengeTranslationsFr';

interface LocalizedText {
  tr: string;
  en: string;
  ja: string;
  fr: string;
}

const L = (tr: string, en: string, ja: string, fr: string): LocalizedText => ({ tr, en, ja, fr });

const baseLang = (): string => String(i18n.language || 'tr').split('-')[0].toLowerCase();

export const pickLocalized = (entry: LocalizedText | undefined, fallback = ''): string => {
  if (!entry) return fallback;
  return (entry as any)[baseLang()] || entry.tr || fallback;
};

interface DayText {
  name: LocalizedText;
  shortName: LocalizedText;
  theme: LocalizedText;
  category: LocalizedText;
  badge: LocalizedText;
  description: LocalizedText;
}

const DAY_TEXTS: Record<string, DayText> = {
  mon: {
    name: L('Pazartesi', 'Monday', '月曜日', 'Lundi'),
    shortName: L('PZT', 'MON', '月', 'LUN'),
    theme: L('Shounen & Güç Sistemleri', 'Shounen & Power Systems', '少年＆パワーシステム', 'Shounen & Systèmes de pouvoir'),
    category: L('Aksiyon & Güç', 'Action & Power', 'アクション＆パワー', 'Action & Pouvoir'),
    badge: L('🔥 Güç Çırağı', '🔥 Power Apprentice', '🔥 力の見習い', '🔥 Apprenti du Pouvoir'),
    description: L(
      'Nen, Haki, Çakra ve Lanetli Enerji derinliklerine in!',
      'Dive into the depths of Nen, Haki, Chakra and Cursed Energy!',
      '念、覇気、チャクラ、呪力の深淵へ飛び込もう！',
      'Plonge dans les profondeurs du Nen, du Haki, du Chakra et de l’Énergie Maudite !'
    ),
  },
  tue: {
    name: L('Salı', 'Tuesday', '火曜日', 'Mardi'),
    shortName: L('SAL', 'TUE', '火', 'MAR'),
    theme: L('Seinen & Psikolojik Zeka', 'Seinen & Psychological Intellect', '青年＆心理的知性', 'Seinen & Intelligence psychologique'),
    category: L('Zeka & Psikoloji', 'Intellect & Psychology', '知性＆心理', 'Intellect & Psychologie'),
    badge: L('🧠 Zihin Ustası', '🧠 Mind Master', '🧠 精神の達人', '🧠 Maître de l’Esprit'),
    description: L(
      'Monster, Berserk, Death Note satranç hamlelerini çöz!',
      'Solve the chess moves of Monster, Berserk and Death Note!',
      'MONSTER、ベルセルク、DEATH NOTEのチェスの一手を解け！',
      'Résous les coups d’échecs de Monster, Berserk et Death Note !'
    ),
  },
  wed: {
    name: L('Çarşamba', 'Wednesday', '水曜日', 'Mercredi'),
    shortName: L('ÇAR', 'WED', '水', 'MER'),
    theme: L('Romantizm & Slice of Life', 'Romance & Slice of Life', 'ロマンス＆日常', 'Romance & Tranche de vie'),
    category: L('Duygu & Yaşam', 'Emotion & Life', '感情＆人生', 'Émotion & Vie'),
    badge: L('🌸 Kalp Hırsızı', '🌸 Heart Thief', '🌸 ハートの盗賊', '🌸 Voleur de Cœur'),
    description: L(
      'Kaguya-sama, Clannad, A Silent Voice ve saf duygular!',
      'Kaguya-sama, Clannad, A Silent Voice and pure emotions!',
      'かぐや様、CLANNAD、聲の形、そして純粋な感情！',
      'Kaguya-sama, Clannad, A Silent Voice et de pures émotions !'
    ),
  },
  thu: {
    name: L('Perşembe', 'Thursday', '木曜日', 'Jeudi'),
    shortName: L('PER', 'THU', '木', 'JEU'),
    theme: L('Isekai & Fantastik Dünyalar', 'Isekai & Fantasy Worlds', '異世界＆ファンタジー', 'Isekai & Mondes fantastiques'),
    category: L('Isekai & Büyü', 'Isekai & Magic', '異世界＆魔法', 'Isekai & Magie'),
    badge: L('🌀 Boyut Gezgini', '🌀 Dimension Traveler', '🌀 次元の旅人', '🌀 Voyageur Dimensionnel'),
    description: L(
      'Re:Zero, Mushoku Tensei, Frieren ve büyü kuralları!',
      'Re:Zero, Mushoku Tensei, Frieren and the rules of magic!',
      'Re:ゼロ、無職転生、葬送のフリーレンと魔法のルール！',
      'Re:Zero, Mushoku Tensei, Frieren et les règles de la magie !'
    ),
  },
  fri: {
    name: L('Cuma', 'Friday', '金曜日', 'Vendredi'),
    shortName: L('CUM', 'FRI', '金', 'VEN'),
    theme: L('Müzik, Sanat & Stüdyolar', 'Music, Art & Studios', '音楽、芸術＆スタジオ', 'Musique, Art & Studios'),
    category: L('Sanat & Müzik', 'Art & Music', '芸術＆音楽', 'Art & Musique'),
    badge: L('🎵 Melodi Efendisi', '🎵 Melody Master', '🎵 メロディの達人', '🎵 Maître de la Mélodie'),
    description: L(
      "Hiroyuki Sawano tınıları, Ufotable animasyonları ve efsane OP'ler!",
      'Hiroyuki Sawano melodies, Ufotable animation and legendary OPs!',
      '澤野弘之の旋律、ufotableのアニメーション、伝説のOP！',
      'Les mélodies de Hiroyuki Sawano, l’animation Ufotable et des OP légendaires !'
    ),
  },
  sat: {
    name: L('Cumartesi', 'Saturday', '土曜日', 'Samedi'),
    shortName: L('CMT', 'SAT', '土', 'SAM'),
    theme: L('Felsefe & Büyük İkilemler', 'Philosophy & Great Dilemmas', '哲学＆大きなジレンマ', 'Philosophie & Grands Dilemmes'),
    category: L('Felsefe & Ahlak', 'Philosophy & Morality', '哲学＆道徳', 'Philosophie & Morale'),
    badge: L('⚖️ Adalet Terazisi', '⚖️ Scales of Justice', '⚖️ 正義の天秤', '⚖️ Balance de la Justice'),
    description: L(
      'Eşdeğer değişim, Sonsuz Tsukuyomi ve ahlaki seçimler!',
      'Equivalent exchange, Infinite Tsukuyomi and moral choices!',
      '等価交換、無限月読、そして道徳的選択！',
      'Échange équivalent, Tsukuyomi Infini et choix moraux !'
    ),
  },
  sun: {
    name: L('Pazar', 'Sunday', '日曜日', 'Dimanche'),
    shortName: L('PAZ', 'SUN', '日', 'DIM'),
    theme: L('Haftanın Karşılaşmaları & Fan Oylaması', 'Weekly Showdowns & Fan Vote', '今週の対決＆ファン投票', 'Duels de la semaine & Vote des fans'),
    category: L('Büyük Düello', 'Grand Duel', '大デュエル', 'Grand Duel'),
    badge: L('⚔️ Arena Şampiyonu', '⚔️ Arena Champion', '⚔️ アリーナチャンピオン', '⚔️ Champion de l’Arène'),
    description: L(
      'Haftanın en tartışmalı GOAT serileri ve topluluk seçimleri!',
      "The week's most debated GOAT series and community picks!",
      '今週最も議論されたGOAT作品とコミュニティの選択！',
      'Les séries GOAT les plus débattues de la semaine et les choix de la communauté !'
    ),
  },
  finale: {
    name: L('Büyük Final', 'Grand Finale', 'グランドフィナーレ', 'Grande Finale'),
    shortName: L('FİNAL', 'FINAL', '決勝', 'FINALE'),
    theme: L('Efsaneler Kulübü & Haftalık Grand Finale', 'Legends Club & Weekly Grand Finale', '伝説のクラブ＆週間グランドフィナーレ', 'Club des Légendes & Grande Finale hebdomadaire'),
    category: L('Grand Master', 'Grand Master', 'グランドマスター', 'Grand Maître'),
    badge: L('👑 50 Soruluk Efsane', '👑 50-Question Legend', '👑 50問の伝説', '👑 Légende des 50 Questions'),
    description: L(
      'Haftanın 50 sorusunu taçlandıran 8 soruluk Grand Master etabı!',
      'The 8-question Grand Master stage that crowns the 50 questions of the week!',
      '今週の50問を締めくくる8問のグランドマスターステージ！',
      'L’étape Grand Maître de 8 questions qui couronne les 50 questions de la semaine !'
    ),
  },
};

export const localizeDayName = (id: string, fallback: string) => pickLocalized(DAY_TEXTS[id]?.name, fallback);
export const localizeDayShortName = (id: string, fallback: string) => pickLocalized(DAY_TEXTS[id]?.shortName, fallback);
export const localizeDayTheme = (id: string, fallback: string) => pickLocalized(DAY_TEXTS[id]?.theme, fallback);
export const localizeDayCategory = (id: string, fallback: string) => pickLocalized(DAY_TEXTS[id]?.category, fallback);
export const localizeDayBadge = (id: string, fallback: string) => pickLocalized(DAY_TEXTS[id]?.badge, fallback);
export const localizeDayDescription = (id: string, fallback: string) => pickLocalized(DAY_TEXTS[id]?.description, fallback);

interface WeekBadgeText {
  title: LocalizedText;
  description: LocalizedText;
}

const WEEK_BADGE_TEXTS: Record<string, WeekBadgeText> = {
  first_question: {
    title: L('İlk Kıvılcım', 'First Spark', '最初の火花', 'Première Étincelle'),
    description: L('Meydan okuma döngüsünde ilk sorunu yanıtla', 'Answer the first question in the challenge cycle', 'チャレンジサイクルで最初の問題に答える', 'Réponds à la première question du cycle de défi'),
  },
  daily_set: {
    title: L('Gün Fatihi', 'Day Conqueror', '一日の征服者', 'Conquérant du Jour'),
    description: L('Günün 6 soruluk meydan okumasını eksiksiz bitir', "Complete the day's 6-question challenge", 'その日の6問チャレンジを完全にクリア', 'Termine le défi de 6 questions du jour'),
  },
  shounen_master: {
    title: L('Güç Şampiyonu', 'Power Champion', 'パワーチャンピオン', 'Champion du Pouvoir'),
    description: L('Pazartesi Shounen etabının 6 sorusunu tamamla', "Complete the 6 questions of Monday's Shounen stage", '月曜日の少年ステージ6問を完了', 'Termine les 6 questions de l’étape Shounen du lundi'),
  },
  seinen_tactician: {
    title: L('Zihin Taktisyeni', 'Mind Tactician', '精神の戦術家', 'Tacticien de l’Esprit'),
    description: L('Salı Seinen etabının 6 sorusunu tamamla', "Complete the 6 questions of Tuesday's Seinen stage", '火曜日の青年ステージ6問を完了', 'Termine les 6 questions de l’étape Seinen du mardi'),
  },
  streak_3: {
    title: L('Alevli Seri', 'Blazing Streak', '炎の連続記録', 'Série Enflammée'),
    description: L('En az 3 günlük seri elde et', 'Achieve a streak of at least 3 days', '3日以上の連続記録を達成', 'Réalise une série d’au moins 3 jours'),
  },
  half_way: {
    title: L('Yarı Yol Otakusu', 'Halfway Otaku', '道半ばのオタク', 'Otaku à Mi-Chemin'),
    description: L("50 sorunun 25'ini başarıyla tamamla", 'Successfully complete 25 of the 50 questions', '50問のうち25問を完了', 'Termine avec succès 25 des 50 questions'),
  },
  fifty_legend: {
    title: L('50 Soruluk Efsane', '50-Question Legend', '50問の伝説', 'Légende des 50 Questions'),
    description: L('Haftalık havuzun 50 sorusunun tamamını tamamla!', 'Complete all 50 questions of the weekly pool!', '週間プールの50問すべてを完了！', 'Termine les 50 questions du pool hebdomadaire !'),
  },
};

export const localizeWeeklyBadgeTitle = (id: string, fallback: string) =>
  pickLocalized(WEEK_BADGE_TEXTS[id]?.title, fallback);

export const localizeWeeklyBadgeDescription = (id: string, fallback: string) =>
  pickLocalized(WEEK_BADGE_TEXTS[id]?.description, fallback);

const DIFFICULTY_KEYS: Record<string, string> = {
  Kolay: 'difficulty_easy',
  Orta: 'difficulty_medium',
  Zor: 'difficulty_hard',
  Efsane: 'difficulty_legend',
};

export const localizeDifficulty = (value: string | undefined, fallback = 'Normal') => {
  if (!value) return fallback;
  const key = DIFFICULTY_KEYS[value];
  if (!key) return value;
  const translated = i18n.t(key);
  return typeof translated === 'string' ? translated : value;
};

// ---- Soru içerikleri (weeklyChallengeTranslations overlay) ----

const QUESTION_TRANSLATIONS: Record<string, Record<string, { question: string; explanation?: string; options: string[] }>> = {
  en: WEEKLY_QUESTION_TRANSLATIONS_EN,
  ja: WEEKLY_QUESTION_TRANSLATIONS_JA,
  fr: WEEKLY_QUESTION_TRANSLATIONS_FR,
};

export interface LocalizedQuestionLike {
  id: string;
  question: string;
  explanation?: string;
}

const questionTranslation = (questionId: string) => QUESTION_TRANSLATIONS[baseLang()]?.[questionId];

export const getLocalizedQuestionText = (question: LocalizedQuestionLike): string =>
  questionTranslation(question.id)?.question || question.question;

export const getLocalizedExplanationText = (question: LocalizedQuestionLike): string | undefined =>
  questionTranslation(question.id)?.explanation || question.explanation;

export const getLocalizedOptionText = (questionId: string, optionIndex: number, fallback: string): string =>
  questionTranslation(questionId)?.options[optionIndex] || fallback;

// ---- Kategori / tema etiketleri (bankadaki Türkçe değerlerden eşlenir) ----

const CATEGORY_I18N: Record<string, Record<string, string>> = {
  en: {
    'Shounen Bilgisi': 'Shounen Trivia',
    'Shounen Oylaması': 'Shounen Poll',
    'Seinen Bilgisi': 'Seinen Trivia',
    'Seinen Oylaması': 'Seinen Poll',
    'Romantizm Bilgisi': 'Romance Trivia',
    'Romantizm Oylaması': 'Romance Poll',
    'Isekai Bilgisi': 'Isekai Trivia',
    'Isekai Oylaması': 'Isekai Poll',
    'Fantezi Bilgisi': 'Fantasy Trivia',
    'Müzik Bilgisi': 'Music Trivia',
    'Stüdyo Oylaması': 'Studio Poll',
    'Müzik Oylaması': 'Music Poll',
    'Sanat Bilgisi': 'Art Trivia',
    'Seslendirmen Oylaması': 'Voice Actor Poll',
    'Felsefe Bilgisi': 'Philosophy Trivia',
    'Felsefe Oylaması': 'Philosophy Poll',
    'Lore Bilgisi': 'Lore Trivia',
    'Haftalık Final': 'Weekly Final',
    'Efsaneler Kulübü': 'Legends Club',
  },
  ja: {
    'Shounen Bilgisi': '少年マンガ知識',
    'Shounen Oylaması': '少年マンガ投票',
    'Seinen Bilgisi': '青年マンガ知識',
    'Seinen Oylaması': '青年マンガ投票',
    'Romantizm Bilgisi': 'ロマンス知識',
    'Romantizm Oylaması': 'ロマンス投票',
    'Isekai Bilgisi': '異世界知識',
    'Isekai Oylaması': '異世界投票',
    'Fantezi Bilgisi': 'ファンタジー知識',
    'Müzik Bilgisi': '音楽知識',
    'Stüdyo Oylaması': 'スタジオ投票',
    'Müzik Oylaması': '音楽投票',
    'Sanat Bilgisi': 'アート知識',
    'Seslendirmen Oylaması': '声優投票',
    'Felsefe Bilgisi': '哲学知識',
    'Felsefe Oylaması': '哲学投票',
    'Lore Bilgisi': '設定知識',
    'Haftalık Final': '週間ファイナル',
    'Efsaneler Kulübü': '伝説のクラブ',
  },
  fr: {
    'Shounen Bilgisi': 'Culture Shounen',
    'Shounen Oylaması': 'Sondage Shounen',
    'Seinen Bilgisi': 'Culture Seinen',
    'Seinen Oylaması': 'Sondage Seinen',
    'Romantizm Bilgisi': 'Culture Romance',
    'Romantizm Oylaması': 'Sondage Romance',
    'Isekai Bilgisi': 'Culture Isekai',
    'Isekai Oylaması': 'Sondage Isekai',
    'Fantezi Bilgisi': 'Culture Fantasy',
    'Müzik Bilgisi': 'Culture Musique',
    'Stüdyo Oylaması': 'Sondage Studios',
    'Müzik Oylaması': 'Sondage Musique',
    'Sanat Bilgisi': 'Culture Arts',
    'Seslendirmen Oylaması': 'Sondage Doublage',
    'Felsefe Bilgisi': 'Culture Philosophie',
    'Felsefe Oylaması': 'Sondage Philosophie',
    'Lore Bilgisi': 'Culture Lore',
    'Haftalık Final': 'Finale Hebdomadaire',
    'Efsaneler Kulübü': 'Club des Légendes',
  },
};

const THEME_I18N: Record<string, Record<string, string>> = {
  en: {
    'Güç Sistemleri': 'Power Systems',
    'Efsanevi Dövüş': 'Legendary Fights',
    'Felsefi Antagonist': 'Philosophical Antagonist',
    'Hype Anları': 'Hype Moments',
    'Zeka Düellosu': 'Battle of Wits',
    'Varoluşsal Çöküş': 'Existential Collapse',
    'Anti-Kahramanlar': 'Anti-Heroes',
    'Duygusal Etki': 'Emotional Impact',
    'İdeal Çift': 'Ideal Couple',
    'İyileştirici Anime (Iyashikei)': 'Healing Anime (Iyashikei)',
    'Dünya İnşası (World-Building)': 'World-Building',
    'Komedi & Parodi': 'Comedy & Parody',
    'İkonik Hamle': 'Iconic Moves',
    'Animasyon Kalitesi': 'Animation Quality',
    'Besteciler': 'Composers',
    'Açılış Şarkısı (OP)': 'Opening Song (OP)',
    'Seiyuu Gücü': 'Seiyuu Power',
    'Ahlaki İkilem': 'Moral Dilemma',
    'Fate Serisi': 'Fate Series',
    'Ölümsüzlük mü, Fani Yaşam mı?': 'Immortality or Mortal Life?',
    'Keçi (G.O.A.T)': 'The G.O.A.T.',
    'Gelecek Beklentisi': 'Upcoming Releases',
    'Kült Başyapıt': 'Cult Masterpiece',
    'Sadakat ve Yoldaşlık': 'Loyalty & Companionship',
    'En İyi Anime Yılı': 'Best Anime Year',
    'Bleach Kılıç Ustası': 'Bleach Swordsman',
    'Tensura İttifakı': 'Tensura Alliance',
    'Bocchi Müzik Grubu': "Bocchi's Music Group",
    'Evangelion Teolojisi': 'Evangelion Theology',
    'Gerçeklik mi, Hayal mi?': 'Reality or Dream?',
    'Anime Kültürü Son Söz': 'Final Word on Anime Culture',
  },
  ja: {
    'Güç Sistemleri': 'パワーシステム',
    'Efsanevi Dövüş': '伝説の戦い',
    'Felsefi Antagonist': '哲学的悪役',
    'Hype Anları': 'ハイプな瞬間',
    'Zeka Düellosu': '知能バトル',
    'Varoluşsal Çöküş': '実存的崩壊',
    'Anti-Kahramanlar': 'アンチヒーロー',
    'Duygusal Etki': '感動度',
    'İdeal Çift': '理想のカップル',
    'İyileştirici Anime (Iyashikei)': '癒し系アニメ',
    'Dünya İnşası (World-Building)': '世界観構築',
    'Komedi & Parodi': 'コメディ＆パロディ',
    'İkonik Hamle': '象徴的な技',
    'Animasyon Kalitesi': 'アニメーション品質',
    'Besteciler': '作曲家',
    'Açılış Şarkısı (OP)': 'オープニング（OP）',
    'Seiyuu Gücü': '声優の力',
    'Ahlaki İkilem': '道徳的ジレンマ',
    'Fate Serisi': 'Fateシリーズ',
    'Ölümsüzlük mü, Fani Yaşam mı?': '不死か、儚い生か？',
    'Keçi (G.O.A.T)': 'GOAT',
    'Gelecek Beklentisi': '今後の期待作',
    'Kült Başyapıt': 'カルト的名作',
    'Sadakat ve Yoldaşlık': '忠誠と仲間意識',
    'En İyi Anime Yılı': '最高のアニメ年',
    'Bleach Kılıç Ustası': 'BLEACHの剣士',
    'Tensura İttifakı': '転スラ同盟',
    'Bocchi Müzik Grubu': 'ぼっちの音楽グループ',
    'Evangelion Teolojisi': 'エヴァンゲリオンの神学',
    'Gerçeklik mi, Hayal mi?': '現実か、夢か？',
    'Anime Kültürü Son Söz': 'アニメ文化への最後の言葉',
  },
  fr: {
    'Güç Sistemleri': 'Systèmes de Pouvoir',
    'Efsanevi Dövüş': 'Combats Légendaires',
    'Felsefi Antagonist': 'Antagoniste Philosophique',
    'Hype Anları': 'Moments Hype',
    'Zeka Düellosu': 'Duel d\'Intelligence',
    'Varoluşsal Çöküş': 'Effondrement Existentiel',
    'Anti-Kahramanlar': 'Anti-Héros',
    'Duygusal Etki': 'Impact Émotionnel',
    'İdeal Çift': 'Couple Idéal',
    'İyileştirici Anime (Iyashikei)': 'Anime Apaisant (Iyashikei)',
    'Dünya İnşası (World-Building)': 'World-Building',
    'Komedi & Parodi': 'Comédie & Parodie',
    'İkonik Hamle': 'Mouvements Iconiques',
    'Animasyon Kalitesi': 'Qualité d\'Animation',
    'Besteciler': 'Compositeurs',
    'Açılış Şarkısı (OP)': 'Chanson d\'Ouverture (OP)',
    'Seiyuu Gücü': 'Pouvoir des Seiyuus',
    'Ahlaki İkilem': 'Dilemme Moral',
    'Fate Serisi': 'Série Fate',
    'Ölümsüzlük mü, Fani Yaşam mı?': 'Immortalité ou Vie Mortelle ?',
    'Keçi (G.O.A.T)': 'Le G.O.A.T.',
    'Gelecek Beklentisi': 'Prochaines Sorties',
    'Kült Başyapıt': 'Classique Culte',
    'Sadakat ve Yoldaşlık': 'Loyauté & Compagnonnage',
    'En İyi Anime Yılı': 'Meilleure Année d\'Anime',
    'Bleach Kılıç Ustası': 'Sabreur de Bleach',
    'Tensura İttifakı': 'Alliance Tensura',
    'Bocchi Müzik Grubu': "Groupe de Musique de Bocchi",
    'Evangelion Teolojisi': 'Théologie d\'Evangelion',
    'Gerçeklik mi, Hayal mi?': 'Réalité ou Rêve ?',
    'Anime Kültürü Son Söz': 'Dernier Mot sur la Culture Anime',
  },
};

export const getLocalizedCategory = (category: string | undefined): string => {
  if (!category) return '';
  return CATEGORY_I18N[baseLang()]?.[category] || category;
};

export const getLocalizedTheme = (theme: string | undefined): string => {
  if (!theme) return '';
  return THEME_I18N[baseLang()]?.[theme] || theme;
};
