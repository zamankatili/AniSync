/**
 * Haftalık meydan okuma sorularının Fransızca çevirileri.
 * `options` dizisi bankadaki seçenek sırasıyla bire bir hizalıdır.
 * Kapsam birim testiyle zorlanır (weeklyChallengeTranslations.test.ts).
 */
import type { WeeklyQuestionTranslation } from './weeklyChallengeTranslations';

export const WEEKLY_QUESTION_TRANSLATIONS_FR: Record<string, WeeklyQuestionTranslation> = {
  // ---- Lundi : Shounen & Systèmes de pouvoir ----
  "mon-1": {
    question: "Dans Hunter x Hunter, laquelle des six grandes catégories du Nen permet de changer les propriétés de son aura (par exemple, la rendre électrique ou caoutchouteuse) ?",
    options: ["Renforcement (Enhancement)", "Transmutation", "Matérialisation (Conjuration)", "Émission"],
    explanation: "La Transmutation permet de changer les propriétés de son aura — la rendre électrique comme Killua, ou caoutchouteuse comme le Bungee Gum de Hisoka.",
  },
  "mon-2": {
    question: "À ton avis, quel fut le combat shounen le plus épique de l'histoire, en termes de chorégraphie et d'explosion émotionnelle ?",
    options: [
      "Gon vs Pitou (Hunter x Hunter)",
      "Naruto vs Sasuke (Vallée de la Fin / Finale)",
      "Kakashi vs Obito (Dimension Kamui)",
      "Luffy vs Rob Lucci (Enies Lobby)",
    ],
    explanation: "Alors que Kakashi vs Obito et Naruto vs Sasuke se disputent la tête dans les sondages communautaires, Gon vs Pitou rivalise au sommet par son poids émotionnel.",
  },
  "mon-3": {
    question: "Dans One Piece, quel héros de Wano a utilisé avant Roronoa Zoro le légendaire sabre Enma, la lame qui a blessé Kaido ?",
    options: ["Shimotsuki Ryuma", "Kozuki Oden", "Kozuki Sukiyaki", "Shimotsuki Ushimaru"],
    explanation: "Enma appartenait à Kozuki Oden, le légendaire samouraï de Wano qui a ouvert l'immense plaie dans la poitrine de Kaido. Sa fille Hiyori l'a transmis à Zoro.",
  },
  "mon-4": {
    question: "La philosophie pour atteindre son objectif de qui te semblait la plus cohérente et convaincante au sein de son propre univers ?",
    options: [
      "Pain / Nagato (Préserver la paix en faisant goûter la douleur au monde)",
      "Madara Uchiha (Une paix infinie, même mensongère : Tsukuyomi Infini)",
      "Sosuke Aizen (Renverser le Roi des Âmes, marionnette corrompue)",
      "Meruem (Le sommet évolutif de son espèce et une justice fondée sur la capacité)",
    ],
    explanation: "La thèse de Pain selon laquelle « ceux qui ne connaissent pas la douleur ne peuvent comprendre la vraie paix » est l'un des dilemmes moraux les plus débattus de l'histoire de l'anime.",
  },
  "mon-5": {
    question: "Dans la technique « Sans Limites » de Satoru Gojo, quelle technique de déchirure spatiale naît lorsque le Rouge (répulsion) et le Bleu (attraction) se combinent ?",
    options: ["Éclair Noir (Black Flash)", "Violet Creux (Hollow Purple)", "Vide Infini (Infinite Void)", "Six Yeux (Six Eyes)"],
    explanation: "Le choc de l'attraction (Bleu) et de la répulsion (Rouge) produit le Violet Creux, une explosion d'énergie massique imaginaire.",
  },
  "mon-6": {
    question: "Quelle scène de transformation dans l'histoire de l'anime t'a donné le plus la chair de poule au premier visionnage ?",
    options: [
      "Le premier éveil Super Saiyan de Goku (Namek)",
      "Luffy Gear 5 — Tambours de la Libération",
      "La forme adulte de Gon / Le sacrifice de tout son avenir",
      "Ichigo entièrement Hollow (Vasto Lorde vs Ulquiorra)",
    ],
    explanation: "Goku devenant Super Saiyan après la perte de Krillin a posé la fondation du genre shounen, tandis que la transformation de Gon en est le sommet dramatique.",
  },

  // ---- Mardi : Seinen & Intelligence psychologique ----
  "tue-1": {
    question: "Dans Monster de Naoki Urasawa, quel enfant génial le neurochirurgien Dr Kenzo Tenma a-t-il choisi d'opérer et de sauver à la place du maire ?",
    options: ["Johan Liebert", "Wolfgang Grimmer", "Dieter", "Roberto"],
    explanation: "En brisant la politique de l'hôpital et en sauvant l'orphelin Johan — le premier patient arrivé — le Dr Tenma a enclenché la chaîne sombre de l'histoire.",
  },
  "tue-2": {
    question: "À ton avis, le duel d'intelligence tactique le plus tranchant de l'histoire opposait quels deux esprits ?",
    options: [
      "Light Yagami vs L (Death Note)",
      "Lelouch vs Schneizel (Code Geass)",
      "Yang Wen-li vs Reinhard (Legend of the Galactic Heroes)",
      "Kaiji vs Tonegawa (Jeu E-Card)",
    ],
    explanation: "Le jeu du chat et de la souris psychologique entre Light et L est considéré dans le monde entier comme le duel d'intelligence le plus emblématique de l'histoire de l'anime.",
  },
  "tue-3": {
    question: "Dans Berserk, quel est le nom de la légendaire compagnie de mercenaires fondée par Griffith, que Guts a rejointe comme escrimeur ?",
    options: ["La Bande du Faucon", "Les Dragons Rouges", "Les Chevaliers de la Chaîne de Fer Sacré", "Les Chevaliers du Chien Noir"],
    explanation: "La Bande du Faucon a enchaîné les victoires dans le Royaume de Midland, avant de connaître sa fin tragique par le sacrifice de Griffith lors de l'Éclipse.",
  },
  "tue-4": {
    question: "Quel chef-d'œuvre seinen ébranle le plus profondément, mentalement et philosophiquement ?",
    options: [
      "Berserk (Douleur, destin et volonté humaine)",
      "Vinland Saga (L'éveil de la vengeance à la paix)",
      "Monster (L'origine du mal pur en nous)",
      "Vagabond (La philosophie de l'épée, du soi et de l'existence)",
    ],
    explanation: "Ces quatre œuvres explorent de manière unique le vide apporté par la violence et la quête humaine de salut intérieur.",
  },
  "tue-5": {
    question: "Dans Vinland Saga saison 2 (arc Farmland), quel principe fondamental Thorfinn adopte-t-il en se libérant de la spirale de la violence ?",
    options: [
      "Je n'ai aucun ennemi",
      "Atteindre le Valhalla en combattant",
      "Renverser le roi Canute",
      "Devenir marchand et s'enrichir",
    ],
    explanation: "L'héritage de son père Thors — « Tu n'as aucun ennemi, tu n'as personne à blesser » — a fait de Thorfinn un vrai guerrier.",
  },
  "tue-6": {
    question: "Les actes moralement sans limites de qui pourraient paraître les plus justifiés au nom de sa propre cause ?",
    options: [
      "Eren Yeager (Écraser le monde entier pour la survie de Paradis)",
      "Lelouch vi Britannia (Attirer la haine sur lui par le Requiem Zéro)",
      "Light Yagami (Éradiquer la guerre et le crime en semant la peur)",
      "Kiritsugu Emiya (Sacrifier la minorité pour que la majorité survive)",
    ],
    explanation: "Alors que le sacrifice ultime de Lelouch était d'attirer la haine sur lui-même et de mourir, le Grondement d'Eren visait l'anéantissement absolu.",
  },

  // ---- Mercredi : Romance & Tranche de vie ----
  "wed-1": {
    question: "Dans Kaguya-sama: Love is War, qui est le président du conseil des élèves de l'académie Shuchiin et son élève de génie ?",
    options: ["Miyuki Shirogane", "Yu Ishigami", "Chika Fujiwara", "Miko Iino"],
    explanation: "Miyuki Shirogane mène une bataille d'intelligence pour ne pas être le premier à avouer son amour à Kaguya, fille de la riche famille Shinomiya.",
  },
  "wed-2": {
    question: "Quelle œuvre d'anime a rendu le plus impossible — au plus proche — de retenir ses larmes ?",
    options: [
      "Clannad: After Story (Tomoya & Ushio)",
      "Your Lie in April (La lettre d'adieu de Kaori)",
      "Anohana (La scène « nous avons trouvé Menma »)",
      "Violet Evergarden (Épisode 10 — les lettres de la mère)",
    ],
    explanation: "Ces quatre œuvres sont connues dans la communauté anime comme les légendes qui épuisent les mouchoirs, par leurs sommets émotionnels.",
  },
  "wed-3": {
    question: "Dans Your Name (Kimi no Na wa) de Makoto Shinkai, quel concept ancien symbolise les liens du temps, du fil et du destin ?",
    options: ["Musubi (Liens du Temps et du Fil)", "Kataware-doki", "La comète Tiamat", "L'amulette Omamori"],
    explanation: "Comme l'explique grand-mère Hitoha : Musubi — les fils qui se tordent, se nouent, se dénouent et se rejoignent — est l'écoulement du temps.",
  },
  "wed-4": {
    question: "Quel est le couple d'anime le plus emblématique de l'histoire, par la chimie et la manière dont ils se complètent ?",
    options: [
      "Okabe & Kurisu (Steins;Gate)",
      "Holo & Lawrence (Spice and Wolf)",
      "Tomoya & Nagisa (Clannad)",
      "Hori & Miyamura (Horimiya)",
    ],
    explanation: "Le partenariat scientifique et émotionnel d'Okabe et Kurisu transcendant les lignes temporelles est un habitué de cette liste.",
  },
  "wed-5": {
    question: "Dans A Silent Voice (Koe no Katachi), pendant la période où Shoya Ishida ne pouvait pas croiser le regard des gens, quel symbole voyait-il sur leurs visages ?",
    options: ["Des « X » bleus", "Des points noirs", "Des masques blancs", "Un brouillard flou"],
    explanation: "À cause de la culpabilité et de la honte, les marques « X » sur les visages des gens tombent au sol quand Ishida se pardonne et s'ouvre au monde.",
  },
  "wed-6": {
    question: "Quelle série « Iyashikei » (apaisante) repose le plus ton âme après une journée épuisante ?",
    options: [
      "Yuru Camp (Feu de camp tranquille et nature)",
      "Natsume Yuujinchou (Esprits et amitiés paisibles)",
      "Mushishi (L'équilibre philosophique mystérieux de la nature)",
      "Bocchi the Rock ! (Anxiété sociale et joie de la musique)",
    ],
    explanation: "Le genre iyashikei est connu pour ses récits chaleureux et minimalistes qui libèrent du stress quotidien.",
  },

  // ---- Jeudi : Isekai & Mondes fantastiques ----
  "thu-1": {
    question: "Dans Re:Zero, quel est le nom de la mystérieuse capacité qui renvoie Natsuki Subaru dans le temps lorsqu'il meurt ?",
    options: ["Retour par la Mort", "Saut temporel", "La renaissance de la Sorcière", "Le cycle du Samsara"],
    explanation: "Grâce à cette capacité offerte par la Sorcière de la Jalousie, Satella, Subaru revient à son point de contrôle après chaque mort en gardant ses souvenirs.",
  },
  "thu-2": {
    question: "Quel univers isekai réussit le mieux en matière de world-building, de détails géographiques et de règles de magie ?",
    options: [
      "Mushoku Tensei (Le Monde aux Six Faces)",
      "Re:Zero (Lugnica et le lore du Culte de la Sorcière)",
      "Overlord (Nazarick et la politique du Nouveau Monde)",
      "Tensura (La construction de la Fédération Tempest de Jura)",
    ],
    explanation: "Avec son world-building complet des langues à l'économie, Mushoku Tensei fait partie des pionniers du genre isekai.",
  },
  "thu-3": {
    question: "Dans Overlord, quel est le nom humain réel d'Ainz Ooal Gown, souverain absolu du Grand Tombeau de Nazarick ?",
    options: ["Suzuki Satoru", "Tanaka Kenji", "Yamamoto Hiroshi", "Satou Kazuma"],
    explanation: "Ainz Ooal Gown est Suzuki Satoru, un salarié solitaire vivant dans un futur dystopique.",
  },
  "thu-4": {
    question: "Quel casting comique se moque le plus intelligemment des clichés isekai ?",
    options: [
      "KonoSuba (Kazuma, Aqua, Megumin, Darkness)",
      "The Eminence in Shadow (Le fantasme chuunibyou de Cid Kagenou)",
      "Cautious Hero (Le héros excessivement prudent)",
      "Uncle from Another World (L'oncle fan de Sega)",
    ],
    explanation: "L'inutilité du casting de KonoSuba et les crises de nerfs réalistes de Kazuma sont la comédie au sommet du genre.",
  },
  "thu-5": {
    question: "Dans Frieren : Beyond Journey's End, qui est le chef du Groupe du Héros ayant vaincu le Roi Démon et le héros qui a inspiré Frieren ?",
    options: ["Himmel", "Heiter", "Eisen", "Flamme"],
    explanation: "Le héros Himmel, gentil et désintéressé, est l'étincelle qui lance Frieren dans son nouveau voyage pour comprendre le cœur humain.",
  },
  "thu-6": {
    question: "Si tu ne pouvais utiliser qu'un seul sort, une seule fois, dans la vraie vie — lequel voudrais-tu lâcher ?",
    options: [
      "L'explosion nucléaire « EXPLOSION ! » de Megumin",
      "Le coup « I... AM... ATOMIC » de Cid Kagenou",
      "La porte au trésor « Gate of Babylon » de Gilgamesh",
      "L'Inventaire Infini et la Téléportation interdimensionnelle",
    ],
    explanation: "L'Explosion de Megumin, lancée jusqu'à épuisement de son mana, et l'« Atomic » murmure par Cid sont des phénomènes de la culture pop.",
  },

  // ---- Vendredi : Musique, Art & Studios ----
  "fri-1": {
    question: "Qui a interprété « A Cruel Angel's Thesis » (Zankoku na Tenshi no Teze), la chanson d'ouverture légendaire de Neon Genesis Evangelion ?",
    options: ["Yoko Takahashi", "LiSA", "Aimer", "Hikaru Utada"],
    explanation: "En 1995, Yoko Takahashi a interprété la chanson, créant le titre le plus joué dans les karaokés et dans l'histoire de l'anime.",
  },
  "fri-2": {
    question: "Quel studio est actuellement au sommet en matière de spectacle visuel, d'effets de particules et de fluidité des combats ?",
    options: [
      "Ufotable (Demon Slayer, Fate/stay night)",
      "MAPPA (Jujutsu Kaisen, Chainsaw Man)",
      "Kyoto Animation (Violet Evergarden, Hyouka)",
      "Wit Studio (AOT saisons 1-3, Vinland Saga S1)",
    ],
    explanation: "La compositing numérique 3D et l'éclairage dynamique d'Ufotable ont établi la barre dans le monde de l'anime.",
  },
  "fri-3": {
    question: "Qui est le maestro qui a composé les musiques orchestrales palpitantes d'Attack on Titan, Solo Leveling et Kill la Kill ?",
    options: ["Hiroyuki Sawano", "Yoko Kanno", "Joe Hisaishi", "Yuki Kajiura"],
    explanation: "Hiroyuki Sawano (SawanoDrop) est le roi de la musique épique, avec ses tambours orchestraux explosifs et ses voix féminines puissantes.",
  },
  "fri-4": {
    question: "Quelle ouverture shounen ne lasse jamais d'être écoutée — celle dont tu ne passes jamais l'intro ?",
    options: [
      "Unravel — TK from Ling Tosite Sigure (Tokyo Ghoul)",
      "Silhouette — KANA-BOON (Naruto Shippuden)",
      "Gurenge — LiSA (Demon Slayer)",
      "Again — YUI (Fullmetal Alchemist: Brotherhood)",
    ],
    explanation: "Unravel de Tokyo Ghoul et Silhouette de Naruto ont atteint des centaines de millions d'écoutes sur YouTube.",
  },
  "fri-5": {
    question: "Qui est la légende qui a composé les musiques de piano et d'orchestre de presque tous les classiques emblématiques de Studio Ghibli (Le Voyage de Chihiro, Le Château ambulant, Princesse Mononoke) ?",
    options: ["Joe Hisaishi", "Hiroyuki Sawano", "Susumu Hirasawa", "Shirou Sagisu"],
    explanation: "Le partenariat Joe Hisaishi et Hayao Miyazaki est l'une des plus grandes collaborations musique-réalisateur de l'histoire du cinéma.",
  },
  "fri-6": {
    question: "Quel doubleur japonais élève instantanément l'aura d'un personnage à un tout autre niveau dès que tu entends sa voix ?",
    options: [
      "Kenjiro Tsuda (Kento Nanami, Kishibe, Seto Kaiba)",
      "Hiroshi Kamiya (Levi Ackerman, Trafalgar Law)",
      "Mamoru Miyano (Light Yagami, Okabe Rintaro)",
      "Takehito Koyasu (Dio Brando, Toji Fushiguro)",
    ],
    explanation: "La voix de baryton profond de Kenjiro Tsuda et les répliques de Levi par Kamiya sont des sommets de l'art du doublage anime.",
  },

  // ---- Samedi : Philosophie & Grands Dilemmes ----
  "sat-1": {
    question: "Dans Fullmetal Alchemist, quelle est la loi fondatrice de l'alchimie qui dit « pour obtenir quelque chose, quelque chose de valeur égale doit être sacrifié » ?",
    options: ["La Loi de l'Échange Équivalent", "Le Principe de la Pierre Philosophale", "Le Cercle de l'Ouroboros", "L'Ordre de la Vérité"],
    explanation: "Les corps perdus par Edward et Alphonse Elric en tentant de ressusciter leur mère leur ont appris que cette loi ne peut être enfreinte.",
  },
  "sat-2": {
    question: "Si le Death Note tombait entre tes mains dans le monde réel, l'utiliserais-tu pour punir les criminels ?",
    options: [
      "Jamais ! Personne ne peut être juge de la vie et de la mort.",
      "Uniquement pour les meurtriers endurcis et prouvés.",
      "Comme Kira, je l'utiliserais pour purger complètement le monde.",
      "Je brûlerais immédiatement le carnet et oublierais son existence.",
    ],
    explanation: "Dans les sondages communautaires, 50 % défendent la destruction du carnet par peur que le pouvoir corrompe, tandis que 35 % envisageraient la punition pour les criminels endurcis.",
  },
  "sat-3": {
    question: "Dans Steins;Gate, quelle capacité permet à Okabe Rintaro de garder les souvenirs des lignes temporelles précédentes même quand les world lines changent ?",
    options: ["Reading Steiner", "Perception de divergence", "Mémoire Amadeus", "Champ attracteur"],
    explanation: "Grâce à sa capacité « Reading Steiner », Okabe garde son esprit intact lors des fractures temporelles, mais porte la solitude de se souvenir seul de chaque tragédie.",
  },
  "sat-4": {
    question: "La décision du « Grondement » d'Eren Yeager était-elle la seule vraie voie de salut pour l'île de Paradis ?",
    options: [
      "Oui, le monde extérieur avait juré de détruire complètement Paradis.",
      "Non, la diplomatie et une dissuasion partielle auraient dû être essayées.",
      "Le plan d'euthanasie sans effusion de sang de Zeke était plus moral.",
      "C'était un cycle de haine inévitable, il n'y a pas de camp clairement juste.",
    ],
    explanation: "La finale d'Attack on Titan met à nu le désespoir créé par le cycle de la haine et le fascisme international.",
  },
  "sat-5": {
    question: "Dans l'univers de Fate/stay night, combien de Maîtres et combien de Servants s'affrontent lors de la Guerre du Graal de Fuyuki ?",
    options: ["7 Maîtres et 7 Servants", "5 Maîtres et 5 Servants", "9 Maîtres et 9 Servants", "12 Maîtres et 12 Servants"],
    explanation: "La Guerre du Graal traditionnelle de Fuyuki se déroule à travers 7 classes (Saber, Archer, Lancer, Rider, Caster, Assassin, Berserker).",
  },
  "sat-6": {
    question: "Vivre des milliers d'années comme Frieren en regardant tes proches vieillir et partir — ou vivre une vie mortelle normale ?",
    options: [
      "Vivre des milliers d'années comme Frieren et découvrir le monde et la magie",
      "Vivre en humain mortel, vieillissant en chérissant chaque instant",
    ],
    explanation: "Le thème central de Frieren est la valeur inestimable qu'une vie limitée ajoute aux moments partagés.",
  },

  // ---- Dimanche : Duels de la semaine & Vote des fans ----
  "sun-1": {
    question: "Quel est le chef-d'œuvre d'anime le plus grand et incontesté de tous les temps, parfaitement construit ?",
    options: ["Fullmetal Alchemist: Brotherhood", "Attack on Titan", "Steins;Gate", "Hunter x Hunter (2011)"],
    explanation: "FMAB et Attack on Titan sont les séries au sommet les mieux notées, les plus votées sur MyAnimeList et dans le monde entier.",
  },
  "sun-2": {
    question: "La série dont le manga surpasse de loin l'anime en art visuel et en narration ?",
    options: [
      "Berserk (Le détail du dessin de Miura est inégalé)",
      "Tokyo Ghoul (:re et l'intégrité de l'histoire originale)",
      "Vagabond (L'art du pinceau d'Inoue)",
      "One Punch Man (La merveille de dessin de Murata)",
    ],
    explanation: "Qu'aucune adaptation 3D hormis l'anime Berserk de 1997 ne se soit approchée de la plume de Miura a rendu le manga indiscutable.",
  },
  "sun-3": {
    question: "Quelle sortie à venir attends-tu avec la plus grande impatience ?",
    options: [
      "La trilogie de films Demon Slayer : Château Infini",
      "Le film Chainsaw Man : Arc Reze",
      "Jujutsu Kaisen saison 3 (Culling Game)",
      "The One Piece (Remake Wit Studio)",
    ],
    explanation: "La trilogie du Château Infini et le Culling Game de JJK sont des méga-projets qui briseront les records du cinéma et du streaming.",
  },
  "sun-4": {
    question: "Quelle œuvre culte tout fan d'anime doit-il regarder du début à la fin au moins une fois dans sa vie ?",
    options: [
      "Cowboy Bebop (1998 — Jazz et Mélancolie Spatiale)",
      "Neon Genesis Evangelion (1995 — Effondrement Psychologique)",
      "Death Note (2006 — La Porte d'Entrée)",
      "Le Voyage de Chihiro (L'oscarisé Voyage de Chihiro)",
    ],
    explanation: "Avec ses thèmes adultes, sa musique et sa philosophie, Cowboy Bebop est le chef-d'œuvre qui a fait accepter l'anime en Occident.",
  },
  "sun-5": {
    question: "Qui est le compagnon le plus loyal de l'histoire, prêt à risquer sa vie pour un ami sans hésiter ?",
    options: [
      "Roronoa Zoro (Prenant sur lui seul la douleur de Luffy : « Rien ne s'est passé »)",
      "Rem (Sauver la vie de Subaru en lui disant de « recommencer à zéro »)",
      "Robert E. O. Speedwagon (L'ange gardien de la lignée Joestar)",
      "Killua Zoldyck (S'opposer à sa famille pour la lumière de Gon)",
    ],
    explanation: "La scène « Rien ne s'est passé » de Zoro face à Kuma à Thriller Bark est le sommet de la loyauté.",
  },
  "sun-6": {
    question: "Quelle fut l'année d'anime la plus inoubliable de l'histoire, par la densité et la qualité de ses séries ?",
    options: [
      "2011 (HxH, Steins;Gate, Fate/Zero, Madoka Magica)",
      "2019 (Demon Slayer S1, Vinland S1, Mob Psycho S2, The Promised Neverland)",
      "2022 (Bleach TYBW, Chainsaw Man, Spy x Family, Bocchi)",
      "2023 (Frieren, JJK S2 Shibuya, Oshi no Ko, Vinland S2)",
    ],
    explanation: "En 2011, des chefs-d'œuvre comme Steins;Gate, HxH et Fate/Zero ont tous atteint les spectateurs la même année.",
  },

  // ---- Grande Finale ----
  "finale-1": {
    question: "Dans Bleach, quel est le vrai nom du Zanpakuto de Kurosaki Ichigo ?",
    options: ["Senbonzakura", "Zangetsu (Coupe-Lune)", "Zabimaru", "Hyorinmaru"],
    explanation: "La lame d'Ichigo, Zangetsu (Coupe-Lune), est l'union des pouvoirs Quincy et Hollow en lui.",
  },
  "finale-2": {
    question: "Dans Psycho-Pass, quel est le nom du système central qui calcule la propension criminelle des citoyens et contrôle les armes Dominator ?",
    options: ["Le Système Sibyl", "Le Protocole Dominator", "Le Supercalculateur MAGI", "La Matrice Enigma"],
    explanation: "Le Système Sibyl est un réseau cérébral collectif asymptomatique qui gouverne le destin humain en calculant le coefficient de crime.",
  },
  "finale-3": {
    question: "Dans Toradora, quel est le célèbre surnom donné à Taiga Aisaka pour sa petite taille et son caractère fougueux ?",
    options: ["Tigre de Poche (Palmtop Tiger)", "Petit Dragon", "Lion Doré", "Ours Polaire"],
    explanation: "Parce qu'elle tient tête à tout le monde malgré sa petite taille, Taiga est surnommée à l'école « Tenori Taiga » (Tigre de Poche).",
  },
  "finale-4": {
    question: "Dans That Time I Got Reincarnated as a Slime, quel nom de famille partagé Rimuru et le Dragon de Tempête Veldora se donnent-ils ?",
    options: ["Tempest", "Veldora", "Jura", "Chaos"],
    explanation: "Le Dragon de Tempête Veldora et Rimuru se sont donné le nom « Tempest », jurant égalité spirituelle et amitié.",
  },
  "finale-5": {
    question: "Dans Bocchi the Rock!, quel est le nom du groupe de musique formé par Hitori Gotoh et ses amies ?",
    options: ["Kessoku Band", "After-School Tea Time", "The Given", "Mongolian Chop Squad"],
    explanation: "Les noms de famille des membres de Kessoku Band ont été inspirés par les membres du légendaire Asian Kung-Fu Generation.",
  },
  "finale-6": {
    question: "Dans Neon Genesis Evangelion, quel est le plan ultime visant à dissoudre les limites de l'ego individuel de l'humanité et à rassembler toutes les âmes en une seule conscience ?",
    options: ["Le Projet d'Instrumentalité Humaine", "Les Manuscrits de la Mer Morte", "Le Protocole du Troisième Impact", "Le Plan d'Éveil d'Adam"],
    explanation: "Le projet mené par SEELE et Gendo Ikari vise à fusionner les âmes dans la mer de LCL pour éliminer la douleur de la solitude et de la méscommunication.",
  },
  "finale-7": {
    question: "Le Tsukuyomi Infini de Madara Uchiha promettait un rêve sans douleur ni guerre, où le souhait de chacun se réalise. Céderais-tu à ce rêve ?",
    options: [
      "Oui, un rêve éternel de paix vaut mieux que les guerres et les souffrances du monde réel.",
      "Non, je choisirais une vie libre et réelle, douloureuse soit-elle, plutôt qu'un paradis factice et sans volonté.",
    ],
    explanation: "Dans les sondages communautaires, la majorité dit « la vraie liberté, douleur comprise », mais la promesse de Madara porte une validité philosophique profonde.",
  },
  "finale-8": {
    question: "Que représentent le plus pour toi le fait de regarder des animes et d'appartenir à cette communauté ?",
    options: [
      "Échapper à la monotonie du quotidien et une pure excitation d'aventure",
      "Des analyses de personnages philosophiques profondes et un élargissement des horizons mentaux",
      "Un art moderne unique par ses musiques, ses dessins et sa réalisation",
      "Créer des liens et débattre avec des amis partageant la même passion",
    ],
    explanation: "Félicitations à tous nos amis Otaku qui ont terminé notre défi hebdomadaire de 50 questions !",
  },
};
