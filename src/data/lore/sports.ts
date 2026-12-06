import { WorldLore } from './types';

export const sportsLore: WorldLore = {
  worldId: 'sports',
  summary: 'Takım ruhu, azim ve rekabetin ön planda olduğu spor dünyası. Voleybol, basketbol, futbol ve diğer sporlar. Antrenman, maçlar, turnuvalar ve takım dinamikleri. Hiçbir süper güç yok; sadece azim ve yetenek.',
  history: 'Spor anime türü, azim ve takım çalışmasını merkeze alır. Haikyuu!! (voleybol), Kuroko no Basket (basketbol), Blue Lock (futbol), Slam Dunk (basketbol), Yuri on Ice (buz pateni), Free! (yüzme) türün temel taşlarıdır. "Spokon" (spor + konjou/azim) alt türü.',
  powerSystem: {
    name: 'Fiziksel Yetenek / Teknik / Taktik',
    description: 'Güç sistemi yoktur. İlerleme fiziksel antrenman, teknik mükemmelleştirme ve taktik zeka ile ölçülür. "Zone" (akma durumu), "flow state" sporcu performansının zirvesi.',
    ranks: ['Acemi', 'Orta Seviye', 'Lise Takımı', 'Bölgesel', 'Ulusal', 'Profesyonel']
  },
  factions: [
    { name: 'Okul Takımı', description: 'Lise spor takımı. Antrenman ve maçlar.', alignment: 'good' },
    { name: 'Rakip Okullar', description: 'Bölge ve ulusal turnuvalardaki rakipler.', alignment: 'neutral' },
    { name: 'Milli Takım', description: 'Ülke temsili. En üst seviye.', alignment: 'good' },
    { name: 'Profesyonel Kulüp', description: 'Profesyonel spor kulüpleri.', alignment: 'neutral' }
  ],
  locations: [
    { name: 'Spor Salonu', description: 'Antrenman mekanı. Kondisyon ve teknik.', dangerLevel: 'low' },
    { name: 'Maç Sahası', description: 'Resmi maçlar. Turnuva atmosferi.', dangerLevel: 'low' },
    { name: 'Antrenman Kampı', description: 'Yaz kampı. Yoğun antrenman.', dangerLevel: 'low' },
    { name: 'Turnuva Arenası', description: 'Büyük turnuvalar. Ulusal/uluslararası.', dangerLevel: 'low' }
  ],
  notableCharacters: [
    { name: 'Shoyo Hinata', role: 'Haikyuu!! - Orta blokör, sıçrayıcı', powerLevel: 75 },
    { name: 'Tobio Kageyama', role: 'Haikyuu!! - Pasör, deha', powerLevel: 85 },
    { name: 'Tetsuya Kuroko', role: 'Kuroko no Basket - Misdirection', powerLevel: 70 },
    { name: 'Seijuro Akashi', role: 'Kuroko no Basket - İmparatorluk Gözü', powerLevel: 90 },
    { name: 'Yoichi Isagi', role: 'Blue Lock - Egoist forvet', powerLevel: 80 },
    { name: 'Hanamichi Sakuragi', role: 'Slam Dunk - Çaylak, potansiyel', powerLevel: 60 }
  ],
  keyEvents: [
    'Takıma katılma',
    'İlk maç',
    'Bölge turnuvası',
    'Ulusal turnuva',
    'Rakip ile karşılaşma',
    'Mezuniyet / kariyer kararı'
  ],
  themes: ['Azim', 'Takım Çalışması', 'Rekabet', 'Büyüme', 'Dostluk', 'Kaybetmek ve Öğrenmek', 'Tutku'],
  sourceSeries: ['Haikyuu!!', 'Kuroko no Basket', 'Blue Lock', 'Slam Dunk', 'Yuri on Ice', 'Free!', 'Ace of Diamond'],
  en: {
    summary: 'A sports world where team spirit, perseverance and competition come first. Volleyball, basketball, football and other sports. Training, matches, tournaments and team dynamics. No superpowers; just grit and talent.',
    history: 'The sports anime genre centers perseverance and teamwork. Haikyuu!! (volleyball), Kuroko no Basket (basketball), Blue Lock (football), Slam Dunk (basketball), Yuri on Ice (figure skating) and Free! (swimming) are the genre\'s cornerstones. The "spokon" (sports + konjou / grit) subgenre.',
    powerSystem: {
      name: 'Physical Talent / Technique / Tactics',
      description: 'There is no power system. Progress is measured by physical training, technical refinement and tactical intelligence. The "Zone" (a state of flow), the "flow state", is the peak of athletic performance.',
      ranks: ['Beginner', 'Intermediate', 'High School Team', 'Regional', 'National', 'Professional']
    },
    factions: [
      { name: 'School Team', description: 'A high school sports team. Training and matches.', alignment: 'good' },
      { name: 'Rival Schools', description: 'Rivals in regional and national tournaments.', alignment: 'neutral' },
      { name: 'National Team', description: 'Representing the country. The highest level.', alignment: 'good' },
      { name: 'Professional Club', description: 'Professional sports clubs.', alignment: 'neutral' }
    ],
    locations: [
      { name: 'Gymnasium', description: 'The training venue. Conditioning and technique.', dangerLevel: 'low' },
      { name: 'Match Court', description: 'Official matches. Tournament atmosphere.', dangerLevel: 'low' },
      { name: 'Training Camp', description: 'The summer camp. Intensive training.', dangerLevel: 'low' },
      { name: 'Tournament Arena', description: 'Major tournaments. National / international.', dangerLevel: 'low' }
    ],
    notableCharacters: [
      { name: 'Shoyo Hinata', role: 'Haikyuu!! \u2014 middle blocker, jumper', powerLevel: 75 },
      { name: 'Tobio Kageyama', role: 'Haikyuu!! \u2014 setter, genius', powerLevel: 85 },
      { name: 'Tetsuya Kuroko', role: 'Kuroko no Basket \u2014 Misdirection', powerLevel: 70 },
      { name: 'Seijuro Akashi', role: 'Kuroko no Basket \u2014 Emperor Eye', powerLevel: 90 },
      { name: 'Yoichi Isagi', role: 'Blue Lock \u2014 egoist striker', powerLevel: 80 },
      { name: 'Hanamichi Sakuragi', role: 'Slam Dunk \u2014 rookie, potential', powerLevel: 60 }
    ],
    keyEvents: [
      'Joining the team',
      'The first match',
      'The regional tournament',
      'The national tournament',
      'Facing the rival',
      'Graduation / the career decision'
    ],
    themes: ['Perseverance', 'Teamwork', 'Competition', 'Growth', 'Friendship', 'Losing and Learning', 'Passion'],
    sourceSeries: ['Haikyuu!!', 'Kuroko no Basket', 'Blue Lock', 'Slam Dunk', 'Yuri on Ice', 'Free!', 'Ace of Diamond']
  },
  ja: {
    summary: 'チームスピリット、根性、そして競争が主役のスポーツワールド。バレーボール、バスケットボール、サッカー、そしてその他のスポーツ。練習、試合、トーナメント、チームダイナミクス。超能力は存在せず、ただ根性と才能だけ。',
    history: 'スポーツアニメのジャンルは、根性とチームワークを中心に据える。『ハイキュー!!』（バレーボール）、『黒子のバスケ』（バスケットボール）、『ブルーロック』（サッカー）、『スラムダンク』（バスケットボール）、『ユーリ!!! on ICE』（フィギュアスケート）、『Free!』（水泳）がジャンルの根幹。『スポ根』（スポーツ＋根性）サブジャンル。',
    powerSystem: {
      name: '肉体的な才能と技術、戦術',
      description: 'パワーシステムは存在しない。上達は肉体的な鍛錬、技術の完璧化、戦術的な知性で測られる。『ゾーン』（フロー状態）がアスリートのパフォーマンスの頂点。',
      ranks: ['初心者', '中級者', '高校チーム', '地区大会', '全国大会', 'プロ']
    },
    factions: [
      { name: '高校チーム', description: '高校のスポーツチーム。練習と試合。', alignment: 'good' },
      { name: 'ライバル校', description: '地区・全国大会でのライバル。', alignment: 'neutral' },
      { name: '代表チーム', description: '国代表。最高レベル。', alignment: 'good' },
      { name: 'プロクラブ', description: 'プロのスポーツクラブ。', alignment: 'neutral' }
    ],
    locations: [
      { name: '体育館', description: '練習場所。体力と技術。', dangerLevel: 'low' },
      { name: '試合会場', description: '正式な試合。トーナメントの雰囲気。', dangerLevel: 'low' },
      { name: '合宿所', description: '夏合宿。集中的な練習。', dangerLevel: 'low' },
      { name: 'トーナメントの舞台', description: '大きな大会。全国・国際。', dangerLevel: 'low' }
    ],
    notableCharacters: [
      { name: '日向翔陽', role: 'ハイキュー!! - ミドルブロッカー、ジャンプの天才', powerLevel: 75 },
      { name: '影山飛雄', role: 'ハイキュー!! - セッター、天才', powerLevel: 85 },
      { name: '黒子テツヤ', role: '黒子のバスケ - ミスディレクション', powerLevel: 70 },
      { name: '赤司征十郎', role: '黒子のバスケ - 黄帝の眼', powerLevel: 90 },
      { name: '潔世一', role: 'ブルーロック - エゴイストのフォワード', powerLevel: 80 },
      { name: '桜木花道', role: 'スラムダンク - 新人、可能性の塊', powerLevel: 60 }
    ],
    keyEvents: ['チームへの入部', '初試合', '地区大会', '全国大会', 'ライバルとの対決', '卒業／キャリアの決断'],
    themes: ['根性', 'チームワーク', '競争', '成長', '友情', '敗北から学ぶ', '情熱']
  },
  fr: {
    summary: 'Un monde de sport dominé par l\'esprit d\'équipe, la détermination et la compétition. Volleyball, basketball, football et plus encore. Entraînement, matchs, tournois et dynamique d\'équipe. Aucun super pouvoir, seulement la ténacité et le talent.',
    history: 'Le genre des anime sportifs place la ténacité et l\'esprit d\'équipe au centre. Haikyuu!! (volleyball), Kuroko no Basket (basketball), Blue Lock (football), Slam Dunk (basketball), Yuri on Ice (patinage), Free! (natation) en sont les piliers. Le sous-genre « spokon » (sport + konjou/détermination).',
    powerSystem: {
      name: 'Talent physique, technique et tactique',
      description: 'Il n\'y a pas de système de pouvoir. La progression se mesure par l\'entraînement physique, la maîtrise technique et l\'intelligence tactique. Le « Zone » (état de flow) est le sommet de la performance athlétique.',
      ranks: ['Débutant', 'Intermédiaire', 'Équipe scolaire', 'Tournoi régional', 'Tournoi national', 'Professionnel']
    },
    factions: [
      { name: 'Équipe scolaire', description: 'Équipe sportive du lycée. Entraînement et matchs.', alignment: 'good' },
      { name: 'Écoles rivales', description: 'Rivales des tournois régionaux et nationaux.', alignment: 'neutral' },
      { name: 'Équipe nationale', description: 'Représentation du pays. Le plus haut niveau.', alignment: 'good' },
      { name: 'Club professionnel', description: 'Clubs sportifs professionnels.', alignment: 'neutral' }
    ],
    locations: [
      { name: 'Gymnase', description: 'Lieu d\'entraînement. Condition physique et technique.', dangerLevel: 'low' },
      { name: 'Terrain de match', description: 'Matchs officiels. Atmosphère de tournoi.', dangerLevel: 'low' },
      { name: 'Camp d\'entraînement', description: 'Stage d\'été. Entraînement intensif.', dangerLevel: 'low' },
      { name: 'Arène de tournoi', description: 'Grands tournois, nationaux et internationaux.', dangerLevel: 'low' }
    ],
    notableCharacters: [
      { name: 'Shōyō Hinata', role: 'Haikyuu!! - Bloc-centre, sauteur', powerLevel: 75 },
      { name: 'Tobio Kageyama', role: 'Haikyuu!! - Passeur, génie', powerLevel: 85 },
      { name: 'Tetsuya Kuroko', role: 'Kuroko no Basket - Misdirection', powerLevel: 70 },
      { name: 'Seijūrō Akashi', role: 'Kuroko no Basket - Œil de l\'Empereur', powerLevel: 90 },
      { name: 'Yōichi Isagi', role: 'Blue Lock - Attaquant égoïste', powerLevel: 80 },
      { name: 'Hanamichi Sakuragi', role: 'Slam Dunk - Débutant au potentiel énorme', powerLevel: 60 }
    ],
    keyEvents: ['Rejoindre l\'équipe', 'Premier match', 'Tournoi régional', 'Tournoi national', 'Affrontement avec le rival', 'Diplôme / décision de carrière'],
    themes: ['Détermination', 'Esprit d\'équipe', 'Compétition', 'Croissance', 'Amitié', 'Apprendre en perdant', 'Passion']
  }
};