/**
 * Haftalık meydan okuma sorularının (weeklyChallengeBank) dil çevirileri.
 *
 * Bank dosyası Türkçe kaynak metinleri tutar; buradaki overlay soru
 * id'sine göre EN çevirileri sağlar. `options` dizisi bankadaki seçenek
 * sırasıyla bire bir hizalıdır (indeks üzerinden eşlenir). Bir çeviri
 * yoksa UI Türkçe kaynak metne düşer; testler kapsamı zorlar ki sessiz
 * eksik kalmasın. Yeni dil eklenirken aynı desenle ikinci bir kayıt
 * (örn. WEEKLY_JA) açılır; helperlar weeklyChallengeLocalization'dadır.
 */
export interface WeeklyQuestionTranslation {
  question: string;
  /** Bankadaki seçenek sırasıyla hizalı çeviriler. */
  options: string[];
  explanation?: string;
}

export const WEEKLY_QUESTION_TRANSLATIONS_EN: Record<string, WeeklyQuestionTranslation> = {
  // ---- Pazartesi: Shounen & Güç Sistemleri ----
  "mon-1": {
    question: "In Hunter x Hunter, which of Nen's six main categories lets its user change the properties of their aura (for example, making it electric or rubber-like)?",
    options: ["Enhancement", "Transmutation", "Conjuration", "Emission"],
    explanation: "Transmutation lets the user change the properties of their aura — turning it electric, like Killua's, or rubber-like, like Hisoka's Bungee Gum.",
  },
  "mon-2": {
    question: "In your opinion, which was the most epic shounen fight in history in terms of choreography and emotional impact?",
    options: [
      "Gon vs Pitou (Hunter x Hunter)",
      "Naruto vs Sasuke (Valley of the End / Finale)",
      "Kakashi vs Obito (Kamui Dimension)",
      "Luffy vs Rob Lucci (Enies Lobby)",
    ],
    explanation: "While Kakashi vs Obito and Naruto vs Sasuke run neck and neck in community polls, Gon vs Pitou competes for the top with its emotional weight.",
  },
  "mon-3": {
    question: "In One Piece, who was the Wano hero who used the legendary sword Enma — the blade that wounded Kaido — before Roronoa Zoro?",
    options: ["Shimotsuki Ryuma", "Kozuki Oden", "Kozuki Sukiyaki", "Shimotsuki Ushimaru"],
    explanation: "Enma belonged to Kozuki Oden, the legendary Wano samurai who opened the huge wound on Kaido's chest. His daughter Hiyori passed it on to Zoro.",
  },
  "mon-4": {
    question: "Whose philosophy for achieving their goal felt most consistent and convincing within their own universe?",
    options: [
      "Pain / Nagato (Keeping peace by making the world taste pain)",
      "Madara Uchiha (Infinite peace, even if it's a lie: Infinite Tsukuyomi)",
      "Sosuke Aizen (Overthrowing the corrupted puppet Soul King)",
      "Meruem (The evolutionary peak of his species and ability-based justice)",
    ],
    explanation: "Pain's thesis that 'those who do not know pain cannot understand true peace' is one of the most debated moral dilemmas in anime history.",
  },
  "mon-5": {
    question: "In Satoru Gojo's Limitless technique, what space-tearing technique emerges when Red (repulsion) and Blue (attraction) are combined?",
    options: ["Black Flash", "Hollow Purple", "Infinite Void", "Six Eyes"],
    explanation: "The clash of attraction (Blue) and repulsion (Red) produces Hollow Purple, an explosion of imaginary mass-energy.",
  },
  "mon-6": {
    question: "Which transformation scene in anime history gave you the biggest goosebumps the first time you watched it?",
    options: [
      "Goku's First Super Saiyan Awakening (Namek)",
      "Luffy Gear 5 — Drums of Liberation",
      "Gon's Adult Form / Sacrificing His Entire Future",
      "Ichigo's Full Hollow Form (Vasto Lorde vs Ulquiorra)",
    ],
    explanation: "Goku turning Super Saiyan after losing Krillin laid the foundation stone of the shounen genre, while Gon's transformation is its dramatic peak.",
  },

  // ---- Salı: Seinen & Psikolojik Zeka ----
  "tue-1": {
    question: "In Naoki Urasawa's Monster, which genius child did brain surgeon Dr. Kenzo Tenma choose to operate on and save instead of the mayor?",
    options: ["Johan Liebert", "Wolfgang Grimmer", "Dieter", "Roberto"],
    explanation: "By breaking hospital politics and saving the orphan Johan — the first patient to arrive — Dr. Tenma set the story's dark chain of events in motion.",
  },
  "tue-2": {
    question: "In your opinion, the sharpest tactical battle of wits in history was between which two minds?",
    options: [
      "Light Yagami vs L (Death Note)",
      "Lelouch vs Schneizel (Code Geass)",
      "Yang Wen-li vs Reinhard (Legend of the Galactic Heroes)",
      "Kaiji vs Tonegawa (E-Card Gamble)",
    ],
    explanation: "The psychological cat-and-mouse game between Light and L is considered anime history's most iconic battle of wits worldwide.",
  },
  "tue-3": {
    question: "In Berserk, what is the name of the legendary mercenary band founded by Griffith that Guts joined as its swordsman?",
    options: ["The Band of the Hawk", "The Red Dragons", "The Holy Iron Chain Knights", "The Knights of the Black Dog"],
    explanation: "The Band of the Hawk went from victory to victory in the Kingdom of Midland, only to meet its tragic end through Griffith's sacrifice at the Eclipse.",
  },
  "tue-4": {
    question: "Which seinen masterpiece shakes a person most deeply, mentally and philosophically?",
    options: [
      "Berserk (Pain, fate and human will)",
      "Vinland Saga (Awakening from the cycle of revenge to peace)",
      "Monster (The origin of the pure evil within us)",
      "Vagabond (The philosophy of the sword, the self and existence)",
    ],
    explanation: "All four works uniquely explore the emptiness that violence brings and humanity's search for inner salvation.",
  },
  "tue-5": {
    question: "In Vinland Saga Season 2 (Farmland Arc), what core principle does Thorfinn adopt as he frees himself from the spiral of violence?",
    options: [
      "I have no enemies",
      "Reach Valhalla by fighting",
      "Overthrow King Canute",
      "Become a merchant and get rich",
    ],
    explanation: "His father Thors' legacy — 'You have no enemies; you have no one to hurt' — is what made Thorfinn a true warrior.",
  },
  "tue-6": {
    question: "Whose morally boundless actions could be seen as more justified in the name of their own cause?",
    options: [
      "Eren Yeager (Crush the entire world for Paradis' survival)",
      "Lelouch vi Britannia (Drawing hatred onto himself through the Zero Requiem)",
      "Light Yagami (Eradicating war and crime by spreading fear)",
      "Kiritsugu Emiya (Sacrificing the few so the many survive)",
    ],
    explanation: "While Lelouch's ultimate sacrifice was to draw hatred onto himself and die, Eren's Rumbling aimed at absolute annihilation.",
  },

  // ---- Çarşamba: Romantizm & Slice of Life ----
  "wed-1": {
    question: "In Kaguya-sama: Love is War, who is the student council president of Shuchiin Academy and its genius student?",
    options: ["Miyuki Shirogane", "Yu Ishigami", "Chika Fujiwara", "Miko Iino"],
    explanation: "Miyuki Shirogane wages a battle of wits so that he won't be the first to confess his love to Kaguya, daughter of the wealthy Shinomiya family.",
  },
  "wed-2": {
    question: "Which anime made it hardest — closest to impossible — to hold back your tears?",
    options: [
      "Clannad: After Story (Tomoya & Ushio)",
      "Your Lie in April (Kaori's farewell letter)",
      "Anohana (The 'we found Menma' scene)",
      "Violet Evergarden (Episode 10 — the mother's letters)",
    ],
    explanation: "These four works are known in the anime community as the tissue-consuming legends for their emotional climaxes.",
  },
  "wed-3": {
    question: "In Makoto Shinkai's Your Name (Kimi no Na wa), what is the ancient concept symbolizing the bonds of time, thread and fate?",
    options: ["Musubi (Bonds of Time and Thread)", "Kataware-doki", "Tiamat Comet", "Omamori Charm"],
    explanation: "As Grandma Hitoha explains: Musubi — threads twisting, knotting, unraveling and rejoining — is the flow of time.",
  },
  "wed-4": {
    question: "Who is the most iconic anime couple in history, by chemistry and by the way they complete each other?",
    options: [
      "Okabe & Kurisu (Steins;Gate)",
      "Holo & Lawrence (Spice and Wolf)",
      "Tomoya & Nagisa (Clannad)",
      "Hori & Miyamura (Horimiya)",
    ],
    explanation: "Okabe and Kurisu's scientific and emotional partnership transcending timelines is a staple of this list.",
  },
  "wed-5": {
    question: "In A Silent Voice (Koe no Katachi), during the period when Shoya Ishida could not make eye contact with people, what symbol did he see on their faces?",
    options: ["Blue 'X' marks", "Black dots", "White masks", "Blurry fog"],
    explanation: "Due to guilt and shame, the 'X' marks on people's faces fall to the ground when Ishida forgives himself and opens up to the world.",
  },
  "wed-6": {
    question: "Which 'Iyashikei' (healing) series soothes your soul most after an exhausting day?",
    options: [
      "Yuru Camp (A calm campfire and nature)",
      "Natsume Yuujinchou (Spirits and quiet friendships)",
      "Mushishi (Nature's mysterious philosophical balance)",
      "Bocchi the Rock! (Social anxiety and the joy of music)",
    ],
    explanation: "The iyashikei genre is known for its warm, minimalist storytelling that frees you from daily stress.",
  },

  // ---- Perşembe: Isekai & Fantastik Dünyalar ----
  "thu-1": {
    question: "In Re:Zero, what is the name of the mysterious ability that sends Natsuki Subaru back in time when he dies?",
    options: ["Return by Death", "Time Leap", "The Witch's Rebirth", "The Samsara Cycle"],
    explanation: "Thanks to this ability granted by the Witch of Jealousy, Satella, Subaru returns to his checkpoint after every death, keeping his memories.",
  },
  "thu-2": {
    question: "Which isekai universe is most successful in world-building, geographic detail and rules of magic?",
    options: [
      "Mushoku Tensei: Jobless Reincarnation (The Six-Faced World)",
      "Re:Zero (Lugnica and the Witch Cult lore)",
      "Overlord (Nazarick and New World politics)",
      "Tensura (The building of the Jura Tempest Federation)",
    ],
    explanation: "With its comprehensive world-building from languages to the economy, Mushoku Tensei is among the pioneers of the isekai genre.",
  },
  "thu-3": {
    question: "In Overlord, what is the real-world human name of Ainz Ooal Gown, absolute ruler of the Great Tomb of Nazarick?",
    options: ["Suzuki Satoru", "Tanaka Kenji", "Yamamoto Hiroshi", "Satou Kazuma"],
    explanation: "Ainz Ooal Gown is Suzuki Satoru, a lonely salaryman living in a dystopian future.",
  },
  "thu-4": {
    question: "Which comedy cast mocks isekai clichés most cleverly?",
    options: [
      "KonoSuba (Kazuma, Aqua, Megumin, Darkness)",
      "The Eminence in Shadow (Cid Kagenou's chuunibyou fantasy)",
      "Cautious Hero (The excessively cautious hero)",
      "Uncle from Another World (The Sega-loving uncle)",
    ],
    explanation: "KonoSuba cast's uselessness and Kazuma's realistic nervous breakdowns are the peak comedy of the genre.",
  },
  "thu-5": {
    question: "In Frieren: Beyond Journey's End, who is the leader of the Hero Party that defeated the Demon King and the hero who inspired Frieren?",
    options: ["Himmel", "Heiter", "Eisen", "Flamme"],
    explanation: "The hero Himmel, kind and selfless by nature, is the spark that sets Frieren off on her new journey to understand the human heart.",
  },
  "thu-6": {
    question: "If you could use only one spell, just once, in real life — which would you want to unleash?",
    options: [
      "Megumin's 'EXPLOSION!' nuclear blast spell",
      "Cid Kagenou's 'I... AM... ATOMIC' strike",
      "Gilgamesh's 'Gate of Babylon' treasure gate",
      "Infinite Inventory and Interdimensional Teleportation",
    ],
    explanation: "Megumin's Explosion, cast until her mana runs dry, and Cid's whispered 'Atomic' are pop-culture phenomena.",
  },

  // ---- Cuma: Müzik, Sanat & Stüdyolar ----
  "fri-1": {
    question: "Who performed 'A Cruel Angel's Thesis' (Zankoku na Tenshi no Teze), the legendary opening song of Neon Genesis Evangelion?",
    options: ["Yoko Takahashi", "LiSA", "Aimer", "Hikaru Utada"],
    explanation: "In 1995, Yoko Takahashi performed the song, creating the most-played track in karaoke halls and anime history.",
  },
  "fri-2": {
    question: "Which studio is currently at the top when it comes to visual spectacle, particle effects and fight fluidity?",
    options: [
      "Ufotable (Demon Slayer, Fate/stay night)",
      "MAPPA (Jujutsu Kaisen, Chainsaw Man)",
      "Kyoto Animation (Violet Evergarden, Hyouka)",
      "Wit Studio (AOT seasons 1–3, Vinland Saga S1)",
    ],
    explanation: "Ufotable's 3D digital compositing and dynamic lighting have set the bar in the anime world.",
  },
  "fri-3": {
    question: "Who is the maestro who composed the thrilling orchestral scores of Attack on Titan, Solo Leveling and Kill la Kill?",
    options: ["Hiroyuki Sawano", "Yoko Kanno", "Joe Hisaishi", "Yuki Kajiura"],
    explanation: "Hiroyuki Sawano (SawanoDrop) is the king of epic music, with his explosive orchestral drums and powerful female vocals.",
  },
  "fri-4": {
    question: "Which shounen opening never gets old to listen to — one whose intro you never skip?",
    options: [
      "Unravel — TK from Ling Tosite Sigure (Tokyo Ghoul)",
      "Silhouette — KANA-BOON (Naruto Shippuden)",
      "Gurenge — LiSA (Demon Slayer)",
      "Again — YUI (Fullmetal Alchemist: Brotherhood)",
    ],
    explanation: "Tokyo Ghoul's Unravel and Naruto's Silhouette have reached hundreds of millions of plays on YouTube.",
  },
  "fri-5": {
    question: "Who is the legend who composed the piano and orchestral scores of almost all of Studio Ghibli's iconic classics (Spirited Away, Howl's Moving Castle, Princess Mononoke)?",
    options: ["Joe Hisaishi", "Hiroyuki Sawano", "Susumu Hirasawa", "Shirou Sagisu"],
    explanation: "The Joe Hisaishi and Hayao Miyazaki partnership is one of cinema history's greatest music-and-director collaborations.",
  },
  "fri-6": {
    question: "Which Japanese voice actor instantly elevates a character's aura to a whole new level the moment you hear their voice?",
    options: [
      "Kenjiro Tsuda (Kento Nanami, Kishibe, Seto Kaiba)",
      "Hiroshi Kamiya (Levi Ackerman, Trafalgar Law)",
      "Mamoru Miyano (Light Yagami, Okabe Rintaro)",
      "Takehito Koyasu (Dio Brando, Toji Fushiguro)",
    ],
    explanation: "Kenjiro Tsuda's deep baritone voice and Kamiya's Levi lines are peaks of anime voice acting artistry.",
  },

  // ---- Cumartesi: Felsefe & Büyük İkilemler ----
  "sat-1": {
    question: "In Fullmetal Alchemist, what is the law at the foundation of alchemy that says 'to obtain something, something of equal value must be sacrificed'?",
    options: ["The Law of Equivalent Exchange", "The Philosopher's Stone Principle", "The Ouroboros Circle", "The Order of Truth"],
    explanation: "The bodies Edward and Alphonse Elric lost while trying to revive their mother taught them that this law cannot be broken.",
  },
  "sat-2": {
    question: "If the Death Note notebook fell into your hands in the real world, would you use it to punish criminals?",
    options: [
      "Never! No one can be the judge of life and death.",
      "Only for proven, hardened murderers.",
      "Like Kira, I would use it to completely cleanse the world.",
      "I would burn the notebook immediately and forget it ever existed.",
    ],
    explanation: "In community polls, 50% defend destroying the notebook for fear that power corrupts, while 35% would consider punishment for hardened criminals.",
  },
  "sat-3": {
    question: "In Steins;Gate, what ability keeps Okabe Rintaro's memories of previous timelines even when world lines change?",
    options: ["Reading Steiner", "Divergence Sense", "Amadeus Memory", "Attractor Field"],
    explanation: "Thanks to his 'Reading Steiner' ability, Okabe keeps his mind intact through time fractures, yet bears the loneliness of remembering every tragedy alone.",
  },
  "sat-4": {
    question: "Was Eren Yeager's Rumbling decision the only true path to salvation for Paradis Island?",
    options: [
      "Yes, the outside world had sworn to completely destroy Paradis.",
      "No, diplomacy and partial deterrence should have been tried.",
      "Zeke's bloodless euthanasia plan was more moral.",
      "It was an inevitable cycle of hatred; there is no clearly right side.",
    ],
    explanation: "Attack on Titan's finale lays bare the helplessness created by the cycle of hatred and international fascism.",
  },
  "sat-5": {
    question: "In the Fate/stay night universe, how many Masters and how many Servants clash in the Fuyuki Holy Grail War?",
    options: ["7 Masters and 7 Servants", "5 Masters and 5 Servants", "9 Masters and 9 Servants", "12 Masters and 12 Servants"],
    explanation: "The traditional Fuyuki Holy Grail War is fought through 7 classes (Saber, Archer, Lancer, Rider, Caster, Assassin, Berserker).",
  },
  "sat-6": {
    question: "Live for thousands of years like Frieren, watching your loved ones age and leave — or live a normal mortal life?",
    options: [
      "Live for thousands of years like Frieren and explore the world and magic",
      "Live as a mortal human, aging while cherishing every moment",
    ],
    explanation: "Frieren's core theme is the priceless value that a limited life adds to shared moments.",
  },

  // ---- Pazar: Haftanın Karşılaşmaları & Fan Oylaması ----
  "sun-1": {
    question: "Which is the undisputed greatest anime masterpiece of all time, perfectly crafted?",
    options: ["Fullmetal Alchemist: Brotherhood", "Attack on Titan", "Steins;Gate", "Hunter x Hunter (2011)"],
    explanation: "FMAB and Attack on Titan are the top-rated peak series, the most voted on MyAnimeList and worldwide.",
  },
  "sun-2": {
    question: "Which series' manga is miles ahead of its anime in visual art and storytelling?",
    options: [
      "Berserk (Miura's drawing detail is unmatched)",
      "Tokyo Ghoul (The :re arc and the integrity of the original story)",
      "Vagabond (Inoue's brush artistry)",
      "One Punch Man (Murata's drawing masterpiece)",
    ],
    explanation: "That no adaptation besides the 1997 Berserk anime has come close to Miura's pen made the manga indisputable.",
  },
  "sun-3": {
    question: "Which upcoming release are you waiting for with the greatest impatience?",
    options: [
      "Demon Slayer: Infinity Castle Movie Trilogy",
      "Chainsaw Man: Reze Arc Film",
      "Jujutsu Kaisen Season 3 (Culling Game)",
      "The One Piece (Wit Studio Remake)",
    ],
    explanation: "The Infinity Castle trilogy and JJK's Culling Game are mega-projects that will break cinema and streaming records.",
  },
  "sun-4": {
    question: "Which cult classic must every anime fan watch from start to finish at least once in their life?",
    options: [
      "Cowboy Bebop (1998 — Jazz and Space Melancholy)",
      "Neon Genesis Evangelion (1995 — Psychological Collapse)",
      "Death Note (2006 — The Gateway)",
      "Spirited Away (The Oscar-winning Spirited Away)",
    ],
    explanation: "With its adult themes, music and philosophy, Cowboy Bebop is the masterpiece that got anime accepted in the West.",
  },
  "sun-5": {
    question: "Who is the most loyal companion in history, ready to lay down their life for a friend without blinking?",
    options: [
      "Roronoa Zoro (Taking Luffy's pain upon himself alone: 'Nothing happened')",
      "Rem (Saving Subaru's life by telling him to 'start from zero')",
      "Robert E. O. Speedwagon (The guardian angel of the Joestar line)",
      "Killua Zoldyck (Standing against his family for Gon's light)",
    ],
    explanation: "Zoro's 'Nothing happened' scene before Kuma at Thriller Bark is the pinnacle of loyalty.",
  },
  "sun-6": {
    question: "Which was the most unforgettable anime year, for the density and quality of its series?",
    options: [
      "2011 (HxH, Steins;Gate, Fate/Zero, Madoka Magica)",
      "2019 (Demon Slayer S1, Vinland S1, Mob Psycho S2, The Promised Neverland)",
      "2022 (Bleach TYBW, Chainsaw Man, Spy x Family, Bocchi)",
      "2023 (Frieren, JJK S2 Shibuya, Oshi no Ko, Vinland S2)",
    ],
    explanation: "In 2011, masterpieces like Steins;Gate, HxH and Fate/Zero all reached viewers in the same year.",
  },

  // ---- Büyük Final ----
  "finale-1": {
    question: "In Bleach, what is the true name of Kurosaki Ichigo's Zanpakuto?",
    options: ["Senbonzakura", "Zangetsu (Moon Slayer)", "Zabimaru", "Hyorinmaru"],
    explanation: "Ichigo's blade, Zangetsu (Moon Slayer), is the union of the Quincy and Hollow powers within him.",
  },
  "finale-2": {
    question: "In Psycho-Pass, what is the name of the central system that calculates citizens' crime propensity and controls the Dominator weapons?",
    options: ["The Sibyl System", "The Dominator Protocol", "The MAGI Supercomputer", "The Enigma Matrix"],
    explanation: "The Sibyl System is a collective asymptomatic brain network that governs human fate by calculating the crime coefficient.",
  },
  "finale-3": {
    question: "In Toradora, what is the famous nickname given to Taiga Aisaka for her tiny stature and fierce nature?",
    options: ["Palmtop Tiger", "Little Dragon", "Golden Lion", "Polar Bear"],
    explanation: "Because she stands up to everyone despite her small frame, Taiga is known at school as 'Tenori Taiga' (Palmtop Tiger).",
  },
  "finale-4": {
    question: "In That Time I Got Reincarnated as a Slime, what shared family surname do Rimuru and the Storm Dragon Veldora give each other?",
    options: ["Tempest", "Veldora", "Jura", "Chaos"],
    explanation: "Storm Dragon Veldora and Rimuru gave each other the surname 'Tempest', swearing spiritual equality and friendship.",
  },
  "finale-5": {
    question: "In Bocchi the Rock!, what is the name of the music group formed by Hitori Gotoh and her friends?",
    options: ["Kessoku Band", "After-School Tea Time", "The Given", "Mongolian Chop Squad"],
    explanation: "Kessoku Band's members' surnames were inspired by members of the legendary Asian Kung-Fu Generation.",
  },
  "finale-6": {
    question: "In Neon Genesis Evangelion, what is the ultimate plan aimed at dissolving humanity's individual ego boundaries and gathering all souls into a single consciousness?",
    options: ["The Human Instrumentality Project", "The Dead Sea Scrolls", "The Third Impact Protocol", "The Adam Awakening Plan"],
    explanation: "The project run by SEELE and Gendo Ikari aims to merge souls in the LCL sea to eliminate humanity's pain of loneliness and miscommunication.",
  },
  "finale-7": {
    question: "Madara Uchiha's Infinite Tsukuyomi promised a flawless dream without pain or war, where everyone's wish comes true. Would you surrender to this dream?",
    options: [
      "Yes, an eternal peaceful dream is better than the real world's wars and suffering.",
      "No, I would choose a free and real life, painful as it may be, over a fake, will-less paradise.",
    ],
    explanation: "In community polls the majority says 'true freedom, pain and all', yet Madara's promise carries a deep philosophical validity.",
  },
  "finale-8": {
    question: "What does watching anime and being part of this community express most for you?",
    options: [
      "Escaping the monotony of everyday life and pure adventure excitement",
      "Deep philosophical character analysis and a broadening of mental horizons",
      "A unique modern art form with its music, drawings and directing",
      "Bonding and debating with friends who share the same passion",
    ],
    explanation: "Congratulations to all our Otaku friends who completed our 50-question weekly challenge!",
  },
};
