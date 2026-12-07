import { AnimeCharacter } from '../types';
import { getDailyDateKey } from '../lib/dailyDate';
import { dailyIndex, difficultyFromFame, pickPracticeCharacter } from '../lib/characterOrder';

export type DleHintLanguage = 'tr' | 'en' | 'ja' | 'fr';

export interface DleCharacter extends AnimeCharacter {
  /** Dört dilde ipuçları; eksik dil TR'ye düşer. */
  hints: Record<DleHintLanguage, string[]>;
  genre: string;
  /** Serinin genel bilinirliği (1-5). */
  seriesPopularity: number;
  /** Karakterin kendi bilinirliği (1-5). */
  characterFame: number;
  /** Kullanıcının yazabileceği alternatif adlar (takma ad, kısa ad). */
  aliases?: string[];
}

/** Girdi: zorluk bilinirlikten türetildiği için difficulty alanı burada yok. */
const CHARACTER_SEEDS: Omit<DleCharacter, 'difficulty'>[] = [
  {
    id: 'char_1',
    name: 'Monkey D. Luffy',
    series: 'One Piece',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/9/310307.jpg',
    genre: 'Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['luffy', 'straw hat', 'mugiwara'],
    hints: {
      tr: ['Hasır Şapka Korsanları Kaptanı', 'Gomu Gomu no Mi / Hito Hito no Mi', 'Korsanlar Kralı olmak istiyor'],
      en: ['Captain of the Straw Hat Pirates', 'Gomu Gomu no Mi / Hito Hito no Mi', 'Wants to become the Pirate King'],
      ja: ['麦わらの一味の船長', 'ゴムゴムの実／ヒトヒトの実', '海賊王を目指している'],
      fr: ['Capitaine des Chapeaux de Paille', 'Gomu Gomu no Mi / Hito Hito no Mi', 'Veut devenir le Roi des Pirates'],
    },
  },
  {
    id: 'char_2',
    name: 'Roronoa Zoro',
    series: 'One Piece',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/3/100534.jpg',
    genre: 'Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['zoro'],
    hints: {
      tr: ['Üç Kılıç Ustası (Santoryu)', 'Sürekli yönünü kaybeder', 'Dünyanın en iyi kılıç ustası olmayı hedefler'],
      en: ['Three-sword style master (Santoryu)', 'Gets lost constantly', 'Aims to be the world\'s greatest swordsman'],
      ja: ['三刀流の使い手', 'いつも道に迷う', '世界一の剣豪を目指す'],
      fr: ['Maître du style à trois sabres (Santoryu)', 'Se perd tout le temps', 'Veut devenir le meilleur épéiste du monde'],
    },
  },
  {
    id: 'char_3',
    name: 'Gojo Satoru',
    series: 'Jujutsu Kaisen',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/15/422168.jpg',
    genre: 'Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['gojo', 'satoru'],
    hints: {
      tr: ['Altı Göz ve Sınırsızlık (Limitless) gücü', 'Özel Derece Büyücü', 'Körbandı ve beyaz saçlarıyla bilinir'],
      en: ['Six Eyes and Limitless', 'Special Grade Sorcerer', 'Known for his blindfold and white hair'],
      ja: ['六眼と無下限呪術', '特級呪術師', '目隠しと白髪で知られる'],
      fr: ['Six Yeux et l\'Infini', 'Sorcier de grade spécial', 'Connu pour son bandeau et ses cheveux blancs'],
    },
  },
  {
    id: 'char_4',
    name: 'Levi Ackerman',
    series: 'Attack on Titan',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/2/241413.jpg',
    genre: 'Seinen/Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['levi', 'ackerman'],
    hints: {
      tr: ['İnsanlığın En Güçlü Askeri', 'Keşif Birliği Özel Harekat Tim Lideri', 'Temizlik takıntısı var'],
      en: ['Humanity\'s Strongest Soldier', 'Special Operations Squad leader of the Survey Corps', 'Has an obsession with cleanliness'],
      ja: ['人類最強の兵士', '調査兵団・特別作戦班の班長', '潔癖症'],
      fr: ['Le soldat le plus fort de l\'humanité', 'Chef de l\'escouade d\'opérations spéciales', 'Obsédé par la propreté'],
    },
  },
  {
    id: 'char_5',
    name: 'Eren Yeager',
    series: 'Attack on Titan',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/10/216895.jpg',
    genre: 'Seinen/Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['eren', 'yeager'],
    hints: {
      tr: ['Saldırı Devi ve Kurucu Dev taşıyıcısı', 'Tüm devleri yok etmeye yemin etmişti', '"Tatakae" repliğiyle tanınır'],
      en: ['Holder of the Attack and Founding Titans', 'Swore to destroy all Titans', 'Known for the line "Tatakae"'],
      ja: ['進撃の巨人と始祖の巨人の継承者', '全ての巨人を駆逐すると誓った', '「戦え」という台詞で有名'],
      fr: ['Détenteur du Titan Assaillant et du Titan Fondateur', 'A juré de détruire tous les Titans', 'Connu pour la réplique « Tatakae »'],
    },
  },
  {
    id: 'char_6',
    name: 'Naruto Uzumaki',
    series: 'Naruto',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/2/284121.jpg',
    genre: 'Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['naruto', 'uzumaki'],
    hints: {
      tr: ['Yedinci Hokage', 'Dokuz Kuyruklu Tilki (Kurama) Jinchuuriki\'si', 'Ramen aşığı'],
      en: ['Seventh Hokage', 'Jinchuriki of the Nine-Tailed Fox (Kurama)', 'Ramen lover'],
      ja: ['七代目火影', '九尾の狐（クラマ）の人柱力', 'ラーメン好き'],
      fr: ['Septième Hokage', 'Jinchuriki du Renard à neuf queues (Kurama)', 'Amateur de ramen'],
    },
  },
  {
    id: 'char_7',
    name: 'Sasuke Uchiha',
    series: 'Naruto',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/9/131317.jpg',
    genre: 'Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['sasuke', 'uchiha'],
    hints: {
      tr: ['Sharingan ve Rinnegan sahibi', 'Chidori tekniği', 'İntikam peşindeki Uchiha klanı üyesi'],
      en: ['Wielder of the Sharingan and Rinnegan', 'Chidori technique', 'Member of the revenge-driven Uchiha clan'],
      ja: ['写輪眼と輪廻眼の使い手', '千鳥の術', '復讐に駆られたうちは一族'],
      fr: ['Possède le Sharingan et le Rinnegan', 'Technique Chidori', 'Membre du clan Uchiwa assoiffé de vengeance'],
    },
  },
  {
    id: 'char_8',
    name: 'Frieren',
    series: 'Sousou no Frieren',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/7/525105.jpg',
    genre: 'Fantasy',
    seriesPopularity: 4,
    characterFame: 5,
    aliases: ['frieren', 'sousou no frieren'],
    hints: {
      tr: ['Bin yaşını aşkın elf büyücü', 'Kahraman Himmel\'in yol arkadaşı', 'Büyü kitapları toplar'],
      en: ['An elf mage over a thousand years old', 'Companion of the hero Himmel', 'Collects grimoires'],
      ja: ['千年以上生きるエルフの魔法使い', '勇者ヒンメルの仲間', '魔導書を集めている'],
      fr: ['Une mage elfe de plus de mille ans', 'Compagne du héros Himmel', 'Collectionne les grimoires'],
    },
  },
  {
    id: 'char_9',
    name: 'Edward Elric',
    series: 'Fullmetal Alchemist',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/9/72533.jpg',
    genre: 'Shounen',
    seriesPopularity: 4,
    characterFame: 5,
    aliases: ['edward', 'ed', 'elric', 'fullmetal'],
    hints: {
      tr: ['Çelik Simyacı (Fullmetal Alchemist)', 'Kısa boyuyla dalga geçilmesinden nefret eder', 'Çember çizmeden simya yapabilir'],
      en: ['The Fullmetal Alchemist', 'Hates being teased about his height', 'Can perform alchemy without a circle'],
      ja: ['鋼の錬金術師', '身長をからかわれるのを嫌う', '錬成陣なしで錬金術を使える'],
      fr: ['L\'Alchimiste d\'acier', 'Déteste qu\'on se moque de sa taille', 'Peut faire de l\'alchimie sans cercle'],
    },
  },
  {
    id: 'char_10',
    name: 'Light Yagami',
    series: 'Death Note',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/6/63870.jpg',
    genre: 'Psychological',
    seriesPopularity: 4,
    characterFame: 5,
    aliases: ['light', 'yagami', 'kira'],
    hints: {
      tr: ['Yeni Dünyanın Tanrısı olmak istedi', 'Kira takma adıyla bilindi', 'Ölüm Defteri\'nin ilk insan kullanıcısı'],
      en: ['Wanted to become the god of a new world', 'Known by the alias Kira', 'First human user of the Death Note'],
      ja: ['新世界の神になろうとした', 'キラの名で知られる', 'デスノート最初の人間の使用者'],
      fr: ['Voulait devenir le dieu d\'un nouveau monde', 'Connu sous le nom de Kira', 'Premier utilisateur humain du Death Note'],
    },
  },
  {
    id: 'char_11',
    name: 'L Lawliet',
    series: 'Death Note',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/10/249647.jpg',
    genre: 'Psychological',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['l', 'lawliet'],
    hints: {
      tr: ['Dünyanın en iyi dedektifi', 'Garip oturuş tarzı ve tatlı düşkünlüğü', 'Kira soruşturmasını yönetti'],
      en: ['The world\'s greatest detective', 'Strange sitting posture and a sweet tooth', 'Led the Kira investigation'],
      ja: ['世界最高の名探偵', '奇妙な座り方と甘い物好き', 'キラ事件の捜査を指揮'],
      fr: ['Le meilleur détective du monde', 'Posture assise étrange et gourmandise', 'A dirigé l\'enquête sur Kira'],
    },
  },
  {
    id: 'char_12',
    name: 'Guts',
    series: 'Berserk',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/13/284125.jpg',
    genre: 'Seinen',
    seriesPopularity: 2,
    characterFame: 4,
    aliases: ['guts', 'black swordsman'],
    hints: {
      tr: ['Kara Kılıç Ustası (The Black Swordsman)', 'Ejderha Biçici (Dragonslayer) kılıcı', 'Kader ve Tanrı Eli\'ne karşı savaşır'],
      en: ['The Black Swordsman', 'Wields the Dragonslayer', 'Fights fate and the God Hand'],
      ja: ['黒い剣士', 'ドラゴン殺しの大剣', '運命とゴッドハンドに抗う'],
      fr: ['Le Guerrier Noir', 'Manie le Pourfendeur de dragons', 'Lutte contre le destin et la Main de Dieu'],
    },
  },
  {
    id: 'char_13',
    name: 'Saitama',
    series: 'One Punch Man',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/11/294388.jpg',
    genre: 'Shounen/Comedy',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['saitama', 'caped baldy', 'one punch man'],
    hints: {
      tr: ['Hobi olarak kahramanlık yapar', 'Tek yumrukla düşmanlarını alt eder', 'Süpermarket indirimlerini asla kaçırmaz'],
      en: ['Hero for fun', 'Defeats enemies with a single punch', 'Never misses a supermarket sale'],
      ja: ['趣味でヒーローをやっている', 'ワンパンで敵を倒す', 'スーパーの特売を逃さない'],
      fr: ['Héros par passe-temps', 'Bat ses ennemis d\'un seul coup de poing', 'Ne rate jamais les promotions au supermarché'],
    },
  },
  {
    id: 'char_14',
    name: 'Killua Zoldyck',
    series: 'Hunter x Hunter',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/2/327920.jpg',
    genre: 'Shounen',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['killua', 'zoldyck'],
    hints: {
      tr: ['Efsanevi suikastçı ailesinin varisi', 'Nen gücü elektrik temellidir (Godspeed)', 'Yo-yo ve kaykay kullanır'],
      en: ['Heir to a legendary assassin family', 'His Nen is electricity-based (Godspeed)', 'Uses yo-yos and a skateboard'],
      ja: ['伝説の暗殺一家の跡継ぎ', '電気系の念能力（ゴッドスピード）', 'ヨーヨーとスケボーを使う'],
      fr: ['Héritier d\'une famille d\'assassins légendaire', 'Son Nen est basé sur l\'électricité (Godspeed)', 'Utilise des yo-yos et un skateboard'],
    },
  },
  {
    id: 'char_15',
    name: 'Spike Spiegel',
    series: 'Cowboy Bebop',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/11/516853.jpg',
    genre: 'Classic/Sci-Fi',
    seriesPopularity: 3,
    characterFame: 4,
    aliases: ['spike', 'spiegel'],
    hints: {
      tr: ['Bebop gemisinde ödül avcısı', 'Jeet Kune Do dövüş stili', '"Bang" repliğiyle tarihe geçti'],
      en: ['A bounty hunter on the Bebop', 'Jeet Kune Do fighting style', 'Immortalized by the line "Bang"'],
      ja: ['ボベップ号の賞金稼ぎ', 'ジークンドーを駆使', '「Bang」の台詞で有名'],
      fr: ['Chasseur de primes sur le Bebop', 'Style de combat Jeet Kune Do', 'Rendu célèbre par la réplique « Bang »'],
    },
  },
  {
    id: 'char_16',
    name: 'Sung Jin-Woo',
    series: 'Solo Leveling',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/2/540692.jpg',
    genre: 'Action/Fantasy',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['sung jin woo', 'jinwoo', 'jin woo', 'sung jin-woo'],
    hints: {
      tr: ['Gölge Hükümdarı (Shadow Monarch)', '"Arise" (Uyan) komutu', 'En zayıf E-seviye avcıdan tek başına level atlayan efsaneye'],
      en: ['The Shadow Monarch', 'Commands with "Arise"', 'Went from the weakest E-rank hunter to a legend'],
      ja: ['影の君主', '「起きろ」の命令', '最弱のE級ハンターから伝説へ'],
      fr: ['Le Monarque des Ombres', 'Commande avec « Arise »', 'Passé du plus faible chasseur de rang E à une légende'],
    },
  },
  {
    id: 'char_17',
    name: 'Taro Sakamoto',
    series: 'Sakamoto Days',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/7/508475.jpg',
    genre: 'Shounen',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['sakamoto', 'taro'],
    hints: {
      tr: ['Eski efsanevi suikastçı', 'Huzurlu bir market işletmecisi ve aile babası', 'Kavga anında zayıflayıp eski formuna döner'],
      en: ['A former legendary assassin', 'Runs a peaceful grocery store and is a family man', 'Slims down and returns to his old form when fighting'],
      ja: ['元伝説の殺し屋', '平和な商店を営む家族思いの男', '戦うと痩せて元の姿に戻る'],
      fr: ['Un ancien assassin légendaire', 'Tient une épicerie paisible et est un père de famille', 'Mincit et retrouve sa forme d\'antan en combattant'],
    },
  },
  {
    id: 'char_18',
    name: 'Thorfinn',
    series: 'Vinland Saga',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/9/309871.jpg',
    genre: 'Seinen',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['thorfinn'],
    hints: {
      tr: ['Thors\'un oğlu', 'Askeladd\'dan intikam almak için yıllarca savaştı', '"Benim hiç düşmanım yok" felsefesini benimsedi'],
      en: ['Son of Thors', 'Fought for years to avenge Askeladd', 'Adopted the philosophy "I have no enemies"'],
      ja: ['トールズの息子', 'アシェラッドへの復讐のために長年戦った', '「俺に敵はいない」という思想を持つ'],
      fr: ['Fils de Thors', 'A combattu des années pour venger Askeladd', 'A adopté la philosophie « Je n\'ai pas d\'ennemis »'],
    },
  },
  {
    id: 'char_19',
    name: 'Ken Kaneki',
    series: 'Tokyo Ghoul',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/15/307255.jpg',
    genre: 'Dark Fantasy',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['kaneki', 'ken'],
    hints: {
      tr: ['Tek Gözlü Hortlak (One-Eyed Ghoul)', 'Beyaz saç ve kırkayak kagune', 'Parmak çıtlatma alışkanlığı'],
      en: ['The One-Eyed Ghoul', 'White hair and a centipede kagune', 'Habit of cracking his fingers'],
      ja: ['隻眼の喰種', '白髪とムカデの赫子', '指を鳴らす癖'],
      fr: ['Le Ghoul à un œil', 'Cheveux blancs et kagune de mille-pattes', 'A l\'habitude de faire craquer ses doigts'],
    },
  },
  {
    id: 'char_20',
    name: 'Tanjiro Kamado',
    series: 'Demon Slayer: Kimetsu no Yaiba',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/6/386735.jpg',
    genre: 'Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['tanjiro', 'kamado', 'kimetsu no yaiba'],
    hints: {
      tr: ['Su ve Güneş Nefesi kullanıcısı', 'Kız kardeşi Nezuko\'yu insana dönüştürmeye çalışır', 'Koku alma duyusu son derece gelişmiştir'],
      en: ['User of Water and Sun Breathing', 'Tries to turn his sister Nezuko human again', 'Has an extremely keen sense of smell'],
      ja: ['水の呼吸と日の呼吸の使い手', '妹の禰豆子を人間に戻そうとする', '異常に鋭い嗅覚'],
      fr: ['Utilise le Souffle de l\'Eau et du Soleil', 'Cherche à rendre humaine sa sœur Nezuko', 'A un odorat extrêmement développé'],
    },
  },
  {
    id: 'char_21',
    name: 'Shinji Ikari',
    series: 'Neon Genesis Evangelion',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/5/225177.jpg',
    genre: 'Mecha/Classic',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['shinji', 'ikari'],
    hints: {
      tr: ['EVA-01 pilotu, isteksiz bir genç', 'Melekler (Angel) adı verilen dev düşmanlarla savaşır', 'Babası Gendo ile karmaşık bir ilişkisi var'],
      en: ['Pilot of EVA-01, a reluctant teenager', 'Fights giant enemies called Angels', 'Has a complicated relationship with his father Gendo'],
      ja: ['EVA-01のパイロットで、乗り気ではない少年', '使徒と呼ばれる巨大な敵と戦う', '父のゲンドウとの複雑な関係'],
      fr: ['Pilote de l\'EVA-01, un adolescent réticent', 'Combat des ennemis géants appelés Anges', 'A une relation compliquée avec son père Gendo'],
    },
  },
  {
    id: 'char_22',
    name: 'Lelouch Lamperouge',
    series: 'Code Geass: Hangyaku no Lelouch',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/8/406163.jpg',
    genre: 'Mecha',
    seriesPopularity: 4,
    characterFame: 5,
    aliases: ['lelouch', 'lamperouge', 'zero'],
    hints: {
      tr: ['Göz temasıyla insanlara emretme gücü (Geass)', 'Sürgündeki Britannia prensi', 'Zihin gücüyle bir isyanı yönetir'],
      en: ['Geass power lets him command people by eye contact', 'An exiled prince of Britannia', 'Leads a rebellion with a brilliant mind'],
      ja: ['目が合った相手に命令できるギアスの力', 'ブリタニアの追放された王子', '頭脳で反乱を率いる'],
      fr: ['Le Geass lui permet de commander par le regard', 'Un prince de Britannia en exil', 'Dirige une rébellion par son intelligence'],
    },
  },
  {
    id: 'char_23',
    name: 'Simon',
    series: 'Tengen Toppa Gurren Lagann',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/10/28353.jpg',
    genre: 'Mecha',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['simon'],
    hints: {
      tr: ['Yeraltında yaşayan, matkap kullanan genç', 'Gurren Lagann robotunun pilotu', 'Kamino ile birlikte yüzeye çıkmak için savaşır'],
      en: ['A young man from underground who uses a drill', 'Pilot of the Gurren Lagann robot', 'Fights to reach the surface together with Kamina'],
      ja: ['地下で暮らす、ドリルを使う青年', 'ガレンラガンのパイロット', 'カミナと一緒に地上を目指して戦う'],
      fr: ['Un jeune homme du dessous qui utilise une perceuse', 'Pilote du robot Gurren Lagann', 'Combat pour atteindre la surface avec Kamina'],
    },
  },
  {
    id: 'char_24',
    name: 'Usagi Tsukino',
    series: 'Sailor Moon',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/4/312776.jpg',
    genre: 'Shoujo/Classic',
    seriesPopularity: 5,
    characterFame: 4,
    aliases: ['usagi', 'tsukino', 'sailor moon'],
    hints: {
      tr: ['Ay Savaşçısı (Sailor Moon) kimliği', 'Kedisi Luna ona görevini anlatır', 'Okulda tembel ama kalbi iyidir'],
      en: ['Her identity is Sailor Moon, a Moon warrior', 'Her cat Luna guides her', 'Lazy at school but kind-hearted'],
      ja: ['月の戦士セーラームーン', '猫のルナが彼女を導く', '学校では怠け者だが優しい'],
      fr: ['Son identité est Sailor Moon, guerrière de la Lune', 'Son chat Luna la guide', 'Paresseuse à l\'école mais au grand cœur'],
    },
  },
  {
    id: 'char_25',
    name: 'Tohru Honda',
    series: 'Fruits Basket',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/2/384113.jpg',
    genre: 'Shoujo/Romance',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['tohru', 'tooru', 'honda'],
    hints: {
      tr: ['Sohma ailesiyle birlikte yaşayan iyi kalpli kız', 'Zodyak laneti sahipleriyle tanışır', 'Empatisi ve neşesiyle çevresini iyileştirir'],
      en: ['A kind girl who lives with the Sohma family', 'Meets the bearers of a zodiac curse', 'Improves lives around her with empathy and cheer'],
      ja: ['草摩家と暮らす優しい女の子', '十二支の呪いを持つ者たちに出会う', '優しさと明るさで周りを癒やす'],
      fr: ['Une fille gentille qui vit avec la famille Sohma', 'Rencontre les porteurs d\'une malédiction du zodiaque', 'Adoucit les autres par sa gentillesse et sa joie'],
    },
  },
  {
    id: 'char_26',
    name: 'Kaguya Shinomiya',
    series: 'Kaguya-sama wa Kokurasetai',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/2/504723.jpg',
    genre: 'Romance/Comedy',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['kaguya', 'shinomiya'],
    hints: {
      tr: ['Öğrenci konseyi başkan yardımcısı', 'Başkan Shirogane ile bir itiraf ettirme savaşında', 'Sevgisini belli etmemeye çalışır'],
      en: ['Student council vice-president', 'In a confession battle with President Shirogane', 'Tries not to show her feelings'],
      ja: ['生徒会の副会長', '白銀会長と告白させる戦いをしている', '好きな気持ちを隠そうとする'],
      fr: ['Vice-présidente du conseil des élèves', 'En duel pour faire avouer le président Shirogane', 'Essaie de cacher ses sentiments'],
    },
  },
  {
    id: 'char_27',
    name: 'Marin Kitagawa',
    series: 'Sono Bisque Doll wa Koi wo Suru',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/10/459773.jpg',
    genre: 'Romance',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['marin', 'kitagawa'],
    hints: {
      tr: ['Cosplay yapmayı seven neşeli lise öğrencisi', 'Gojo Wakana ile birlikte kostüm diker', 'Dışa dönük ve arkadaş canlısıdır'],
      en: ['A cheerful high-school cosplay lover', 'Makes costumes together with Wakana Gojo', 'Outgoing and friendly'],
      ja: ['コスプレ好きな明るい高校生', '五条ワカナと衣装を作る', '社交的で明るい'],
      fr: ['Une lycéenne joyeuse qui aime le cosplay', 'Confectionne des costumes avec Wakana Gojo', 'Sociable et joyeuse'],
    },
  },
  {
    id: 'char_28',
    name: 'Anya Forger',
    series: 'Spy x Family',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/4/457933.jpg',
    genre: 'Comedy/Daily',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['anya', 'forger'],
    hints: {
      tr: ['Zihin okuyabilen küçük kız', 'Forger ailesinin evlatlık kızı', 'Yer fıstığı ve casus çizgi filmlerine bayılır'],
      en: ['A little girl who can read minds', 'Adopted daughter of the Forger family', 'Loves peanuts and spy cartoons'],
      ja: ['人の心を読める小さな女の子', 'フォージャー家の養女', '落花生とスパイのアニメが好き'],
      fr: ['Une petite fille qui lit dans les pensées', 'Fille adoptive de la famille Forger', 'Aime les cacahuètes et les dessins animés d\'espionnage'],
    },
  },
  {
    id: 'char_29',
    name: 'Shoyo Hinata',
    series: 'Haikyu!!',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/11/243919.jpg',
    genre: 'Sports',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['shoyo', 'shouyou', 'hinata'],
    hints: {
      tr: ['Küçük boyuna rağmen smaçör voleybolcu', '"Küçük Dev" olma hayali kurar', 'Kageyama ile rakip ve takım arkadaşı'],
      en: ['A volleyball spiker despite his small height', 'Dreams of becoming the "Little Giant"', 'Rival and teammate of Kageyama'],
      ja: ['小さい体でも活躍するバレーのアタッカー', '「小さな巨人」を目指す', '影山のライバルでチームメイト'],
      fr: ['Un volleyeur attaquant malgré sa petite taille', 'Rêve de devenir le « Petit Géant »', 'Rival et coéquipier de Kageyama'],
    },
  },
  {
    id: 'char_30',
    name: 'Victor Nikiforov',
    series: 'Yuri!!! on Ice',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/13/318419.jpg',
    genre: 'Sports/Romance',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['victor', 'nikiforov'],
    hints: {
      tr: ['Efsanevi Rus artistik patenci', 'Yuri Katsuki\'nin koçu olur', 'Köpeği Makkachin ile ünlüdür'],
      en: ['Legendary Russian figure skater', 'Becomes the coach of Yuri Katsuki', 'Famous together with his dog Makkachin'],
      ja: ['伝説のロシアのフィギュアスケーター', 'ユーリ・カツキのコーチになる', '犬のマカチンと一緒に有名'],
      fr: ['Patineur artistique russe légendaire', 'Devient le coach de Yuri Katsuki', 'Célèbre avec son chien Makkachin'],
    },
  },
  {
    id: 'char_31',
    name: 'Shigeo Kageyama',
    series: 'Mob Psycho 100',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/6/343344.jpg',
    genre: 'Comedy/Supernatural',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['shigeo', 'kageyama', 'mob'],
    hints: {
      tr: ['"Mob" lakaplı sakin ortaokul öğrencisi', 'Güçlü psikik güçleri var', 'Duyguları taşarsa gücü büyür'],
      en: ['A calm middle-schooler nicknamed "Mob"', 'Has strong psychic powers', 'His power grows when his emotions overflow'],
      ja: ['「モブ」と呼ばれる静かな中学生', '強い超能力を持つ', '感情があふれると力が強くなる'],
      fr: ['Un collégien calme surnommé « Mob »', 'Possède de forts pouvoirs psychiques', 'Son pouvoir grandit quand ses émotions débordent'],
    },
  },
  {
    id: 'char_32',
    name: 'Johan Liebert',
    series: 'Monster',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/4/316522.jpg',
    genre: 'Seinen',
    seriesPopularity: 2,
    characterFame: 2,
    aliases: ['johan', 'liebert'],
    hints: {
      tr: ['Sessiz ve gizemli bir genç', 'Çevresindeki insanları manipüle eder', '"Canavar" hikâyesinin merkezindeki isim'],
      en: ['A quiet and mysterious young man', 'Manipulates the people around him', 'The name at the center of the "Monster" tale'],
      ja: ['静かで謎の多い青年', '周りの人を操る', '「怪物」の物語の中心人物'],
      fr: ['Un jeune homme calme et mystérieux', 'Manipule les gens autour de lui', 'Le nom au centre de l\'histoire du « Monstre »'],
    },
  },
  {
    id: 'char_33',
    name: 'Makima',
    series: 'Chainsaw Man',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/4/489561.jpg',
    genre: 'Seinen',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['makima'],
    hints: {
      tr: ['Kamu Güvenliği Şeytan Avcılarının lideri', 'Sakin ve gülümseyen bir tavrı var', 'Denji\'yi işe alan gizemli kadın'],
      en: ['Leader of the Public Safety Devil Hunters', 'Calm and smiling demeanor', 'The mysterious woman who recruited Denji'],
      ja: ['公安の悪魔狩りのリーダー', '穏やかで笑顔を見せる', 'デンジを採用した謎の女性'],
      fr: ['Cheffe des chasseurs de démons de la Sécurité publique', 'Calme et souriante', 'La femme mystérieuse qui a recruté Denji'],
    },
  },
  {
    id: 'char_34',
    name: 'Son Goku',
    series: 'Dragon Ball',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/15/72546.jpg',
    genre: 'Classic/Shounen',
    seriesPopularity: 5,
    characterFame: 5,
    aliases: ['goku', 'gokuu', 'son gokuu', 'kakarot'],
    hints: {
      tr: ['Dünyada büyüyen bir Saiyan', 'Ejder Topları (Dragon Balls) peşinde', 'Kamehameha saldırısıyla bilinir'],
      en: ['A Saiyan raised on Earth', 'Searches for the Dragon Balls', 'Known for the Kamehameha attack'],
      ja: ['地球で育ったサイヤ人', 'ドラゴンボールを探す', 'かめはめ波で有名'],
      fr: ['Un Saiyan élevé sur Terre', 'Cherche les Boules de Dragon', 'Connu pour l\'attaque Kamehameha'],
    },
  },
  {
    id: 'char_35',
    name: 'Kenshin Himura',
    series: 'Rurouni Kenshin',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/8/73810.jpg',
    genre: 'Classic',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['kenshin', 'himura', 'battosai'],
    hints: {
      tr: ['Kılıcını insanları korumak için kullanır', '"Battosai" lakaplı eski suikastçı', 'Gezgin bir ronin olarak yaşar'],
      en: ['A swordsman who uses his sword to protect', 'A former assassin nicknamed "Battosai"', 'Lives as a wandering ronin'],
      ja: ['人を守るために剣を使う剣士', '「抜刀斎」の異名を持つ元暗殺者', '放浪の浪人として暮らす'],
      fr: ['Un épéiste qui utilise son sabre pour protéger', 'Ancien assassin surnommé « Battosai »', 'Vit comme un rōnin itinérant'],
    },
  },
  {
    id: 'char_36',
    name: 'Inuyasha',
    series: 'Inuyasha',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/4/89606.jpg',
    genre: 'Classic/Fantasy',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['inuyasha'],
    hints: {
      tr: ['Yarım iblis genç', 'Tessaiga kılıcını kullanır', 'Shikon Mücevheri\'nin peşinde'],
      en: ['A half-demon young man', 'Wields the Tessaiga sword', 'Searches for the Shikon Jewel'],
      ja: ['半妖の青年', '鉄砕牙の剣を持つ', '四魂の玉を探している'],
      fr: ['Un jeune mi-démon', 'Manie l\'épée Tessaiga', 'Cherche la Pierre des Quatre Âmes'],
    },
  },
  {
    id: 'char_37',
    name: 'Lupin III',
    series: 'Lupin III',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/5/313502.jpg',
    genre: 'Classic/Comedy',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['lupin', 'lupin iii'],
    hints: {
      tr: ['Centilmen bir hırsız', 'Adını dedesi Arsène Lupin\'den almıştır', 'Caz müziği ve eski arabasıyla bilinir'],
      en: ['A gentleman thief', 'Took his name from his grandfather Arsène Lupin', 'Known for jazz music and his old car'],
      ja: ['紳士的な大泥棒', '祖父のアルセーヌ・ルパンから名を受け継いだ', 'ジャズと古い車が好き'],
      fr: ['Un voleur gentleman', 'A pris son nom de son grand-père Arsène Lupin', 'Connu pour le jazz et sa vieille voiture'],
    },
  },
  {
    id: 'char_38',
    name: 'Conan Edogawa',
    series: 'Detective Conan',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/11/308347.jpg',
    genre: 'Classic/Mystery',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['conan', 'edogawa'],
    hints: {
      tr: ['Çocuk bedenli genç dedektif', '"Gerçek her zaman birdir" repliğiyle ünlü', 'Gizemli bir ilaç içip küçülmüştür'],
      en: ['A young detective in a child\'s body', 'Famous for the line "The truth is always one"', 'Shrank after taking a mysterious medicine'],
      ja: ['子供の体を持つ若い探偵', '「真実はいつもひとつ」の台詞で有名', '謎の薬を飲んで小さくなった'],
      fr: ['Un jeune détective dans un corps d\'enfant', 'Célèbre pour la réplique « La vérité est toujours unique »', 'A rapetissé après un médicament mystérieux'],
    },
  },
  {
    id: 'char_39',
    name: 'Megumin',
    series: 'KonoSuba',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/14/349249.jpg',
    genre: 'Comedy/Fantasy',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['megumin'],
    hints: {
      tr: ['Sadece patlama büyüsü kullanan büyücü', 'Günde bir kez güçlü büyü atar', 'Patlamalara ve unvanına takıntılıdır'],
      en: ['A wizard who only uses explosion magic', 'Casts one powerful spell per day', 'Obsessed with explosions and her wizard title'],
      ja: ['爆裂魔法しか使わない魔法使い', '1日1回だけ強力な魔法を唱える', '爆発と魔法使いの称号にこだわる'],
      fr: ['Une magicienne qui n\'utilise que la magie explosive', 'Lance un sort puissant par jour', 'Obsédée par les explosions et le titre de magicienne'],
    },
  },
  {
    id: 'char_40',
    name: 'Rem',
    series: 'Re:Zero kara Hajimeru Isekai Seikatsu',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/9/311327.jpg',
    genre: 'Fantasy',
    seriesPopularity: 4,
    characterFame: 4,
    aliases: ['rem'],
    hints: {
      tr: ['Mavi saçlı hizmetçi kız', 'Ram\'in ikiz kardeşi', 'Buz büyüsü kullanır ve Subaru\'ya bağlıdır'],
      en: ['A blue-haired maid', 'The twin sister of Ram', 'Uses ice magic and is devoted to Subaru'],
      ja: ['青髪のメイド', 'ラムの双子の妹', '氷の魔法を使い、スバルを大切にする'],
      fr: ['Une femme de chambre aux cheveux bleus', 'La sœur jumelle de Ram', 'Utilise la magie de glace et tient à Subaru'],
    },
  },
  {
    id: 'char_41',
    name: 'Hitori Gotou',
    series: 'Bocchi the Rock!',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/4/509913.jpg',
    genre: 'Slice of Life/Comedy',
    seriesPopularity: 3,
    characterFame: 3,
    aliases: ['bocchi', 'hitori', 'gotou'],
    hints: {
      tr: ['"Bocchi" lakaplı çok utangaç gitarist', 'Kessoku Band grubunda gitar çalar', 'İnsanlarla konuşmakta zorlanır'],
      en: ['A very shy guitarist nicknamed "Bocchi"', 'Plays guitar in the Kessoku Band', 'Has trouble talking to people'],
      ja: ['「ぼっち」と呼ばれる人見知りのギタリスト', '結束バンドでギターを弾く', '人と話すのが苦手'],
      fr: ['Une guitariste très timide surnommée « Bocchi »', 'Joue de la guitare dans le groupe Kessoku Band', 'A du mal à parler aux gens'],
    },
  },
  {
    id: 'char_42',
    name: 'Amuro Ray',
    series: 'Mobile Suit Gundam',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/11/324745.jpg',
    genre: 'Mecha/Classic',
    seriesPopularity: 3,
    characterFame: 2,
    aliases: ['amuro', 'ray'],
    hints: {
      tr: ['İlk Gundam\'ın pilotu genç', 'Newtype olarak bilinen duyarlı pilot', 'Char Aznable ile ünlü rekabeti'],
      en: ['The young pilot of the first Gundam', 'A sensitive pilot known as a Newtype', 'Famous rivalry with Char Aznable'],
      ja: ['初代ガンダムのパイロット', 'ニュータイプと呼ばれる敏感なパイロット', 'シャア・アズナブルとの有名な対立'],
      fr: ['Le jeune pilote du premier Gundam', 'Un pilote sensible appelé Newtype', 'Sa célèbre rivalité avec Char Aznable'],
    },
  },
  {
    id: 'char_43',
    name: 'Alucard',
    series: 'Hellsing',
    imageUrl: 'https://cdn.myanimelist.net/images/characters/15/74607.jpg',
    genre: 'Seinen/Classic',
    seriesPopularity: 3,
    characterFame: 4,
    aliases: ['alucard'],
    hints: {
      tr: ['Hellsing örgütüne hizmet eden vampir', 'İkiz tabancalarıyla savaşır', 'Vampir olmasına rağmen insanları korur'],
      en: ['The vampire serving the Hellsing organization', 'Fights with twin pistols', 'Despite being a vampire, he protects people'],
      ja: ['ヘルシング機関に仕える吸血鬼', '二丁拳銃で戦う', '吸血鬼でも人を守る'],
      fr: ['Le vampire au service de l\'organisation Hellsing', 'Combat avec deux pistolets', 'Malgré son statut de vampire, il protège les gens'],
    },
  },
];

/** Zorluk bilinirlikten türetilir: karakter %60 + serisi %40. */
export const CHARACTERS_POOL: DleCharacter[] = CHARACTER_SEEDS.map((seed) => ({
  ...seed,
  difficulty: difficultyFromFame(seed.characterFame, seed.seriesPopularity),
}));

/** İpuçlarını dile göre döndürür; o dil yoksa TR'ye düşer. */
export function getCharacterHints(character: DleCharacter, language: string): string[] {
  const code = (language || 'tr').split('-')[0].toLowerCase() as DleHintLanguage;
  return character.hints[code]?.length ? character.hints[code] : character.hints.tr;
}

/**
 * Tahmin normalizasyonu: aksan, noktalama ve büyük/küçük harf farklarını
 * yok sayar. "Monkey D. Luffy" ≡ "monkey d luffy".
 */
export function normalizeCharacterName(value: string): string {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Bir tahminin doğru karakteri gösterip göstermediğini belirler.
 * Tam ad, takma adlar ve 4+ harfli ad parçaları kabul edilir
 * (örn. "Luffy", "Gojo", "Levi", "Thorfinn").
 */
export function matchesCharacter(character: DleCharacter, guess: string): boolean {
  const normalizedGuess = normalizeCharacterName(guess);
  if (!normalizedGuess) return false;

  const candidates = [character.name, ...(character.aliases ?? [])]
    .map(normalizeCharacterName)
    .filter(Boolean);
  if (candidates.includes(normalizedGuess)) return true;

  const fullName = normalizeCharacterName(character.name);
  const nameTokens = fullName.split(' ').filter((token) => token.length >= 4);
  return nameTokens.includes(normalizedGuess);
}

/**
 * Günün karakteri — TR takvim gününe göre deterministik, döngüsel permütasyonla seçilir.
 * Aynı gün herkes aynı karakteri görür; her `CHARACTERS_POOL.length` günlük döngüde
 * sıra yeniden karışır ve karakter döngü içinde tekrar etmez.
 */
export function getDailyCharacter(date: Date = new Date()): DleCharacter {
  const dateKey = getDailyDateKey(date);
  const dayNumber = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86_400_000);
  const index = dailyIndex(dayNumber, CHARACTERS_POOL.length, 'anisyncdle');
  return CHARACTERS_POOL[index];
}

/**
 * Antrenman turu seçimi — zorluk tur ilerledikçe artar.
 * İlk iki tur kolay ağırlıklı, 4. turdan sonra zor karakterler belirginleşir.
 */
export function getPracticeCharacter(
  roundIndex: number,
  excludeId?: string,
  rng: () => number = Math.random,
): DleCharacter {
  return (
    pickPracticeCharacter(
      CHARACTERS_POOL,
      (character) => character.difficulty,
      roundIndex,
      (character) => !!excludeId && character.id === excludeId,
      rng,
    ) ?? CHARACTERS_POOL[0]
  );
}
