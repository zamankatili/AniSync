import { Anime } from '../types';

// NOT: Bu listeler EVERGREEN ("hiç eskimiyor") klasiklerdir — canlı/sezon verisi DEĞİLDİR.
// "Top airing / güncel sezon" yollarında servis edilmemelidir; yalnızca
// film/popüler/yaklaşan tahminleri ve çevrimdışı arama için kullanılırlar.
export const FALLBACK_LISTS: Record<string, Anime[]> = {
  'evergreen_picks': [
    {
      mal_id: 52991,
      title: 'Sousou no Frieren',
      title_english: 'Frieren: Beyond Journey\'s End',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1015/138006l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1015/138006l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1015/138006l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1015/138006l.webp' } },
      synopsis: 'Elf büyücü Frieren, kahramanlar partisinin zaferinden sonra zamanın ve arkadaşlığın anlamını keşfediyor.',
      score: 9.35,
      episodes: 28,
      status: 'Finished Airing',
      genres: [{ mal_id: 2, name: 'Adventure' }, { mal_id: 10, name: 'Fantasy' }],
      year: 2023
    },
    {
      mal_id: 52299,
      title: 'Ore dake Tsugou Ii Level Up na Ken',
      title_english: 'Solo Leveling',
      images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png' } },
      synopsis: 'Dünyanın en zayıf avcısı Sung Jinwoo, gizemli bir zindan görevinde ölümle yüzleştikten sonra benzersiz bir seviye atlama yeteneği kazanır.',
      score: 8.51,
      episodes: 12,
      status: 'Finished Airing',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 10, name: 'Fantasy' }],
      year: 2024
    },
    {
      mal_id: 40748,
      title: 'Jujutsu Kaisen',
      title_english: 'Jujutsu Kaisen',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1171/109222l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1171/109222l.webp' } },
      synopsis: 'Lanet parmağını yutan Yuji Itadori, lanetlerin ve büyücülerin dünyasına adım atar.',
      score: 8.6,
      episodes: 24,
      status: 'Finished Airing',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 37, name: 'Supernatural' }],
      year: 2020
    },
    {
      mal_id: 54492,
      title: 'Kusuriya no Hitorigoto',
      title_english: 'The Apothecary Diaries',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1708/138033l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1708/138033l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1708/138033l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1708/138033l.webp' } },
      synopsis: 'Eczacı Maomao, imparatorluk sarayındaki gizemli tıbbi vakaları çözmek için zekasını kullanır.',
      score: 8.78,
      episodes: 24,
      status: 'Finished Airing',
      genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 7, name: 'Mystery' }],
      year: 2023
    },
    {
      mal_id: 57334,
      title: 'Dandadan',
      title_english: 'Dandadan',
      images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg' } },
      synopsis: 'Hayaletlere inanan Momo ve uzaylılara inanan Okarun inanılmaz bir doğaüstü maceraya çekilir.',
      score: 8.65,
      episodes: 12,
      status: 'Currently Airing',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 4, name: 'Comedy' }, { mal_id: 37, name: 'Supernatural' }],
      year: 2024
    }
  ],
  'evergreen_upcoming': [
    {
      mal_id: 57555,
      title: 'Chainsaw Man Movie: Reze-hen',
      title_english: 'Chainsaw Man the Movie: Reze Arc',
      images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171627-ZN9D7P46yHnw.png', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171627-ZN9D7P46yHnw.png' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171627-ZN9D7P46yHnw.png', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171627-ZN9D7P46yHnw.png' } },
      synopsis: 'Denji, Reze adında gizemli bir kızla tanışır ve hayatı tehlikeli bir romantik yöne kayar.',
      score: 8.9,
      episodes: 1,
      status: 'Not yet aired',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 37, name: 'Supernatural' }],
      year: 2025
    },
    {
      mal_id: 52807,
      title: 'One Punch Man 3rd Season',
      title_english: 'One Punch Man Season 3',
      images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153800-8SpzdHOaZCoU.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153800-8SpzdHOaZCoU.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153800-8SpzdHOaZCoU.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153800-8SpzdHOaZCoU.jpg' } },
      synopsis: 'Saitama ve Kahramanlar Derneği, Canavarlar Derneği ile nihai savaşa girmeye hazırlanıyor.',
      score: 8.8,
      episodes: 12,
      status: 'Not yet aired',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 4, name: 'Comedy' }],
      year: 2025
    }
  ],
  'evergreen_popular': [
    {
      mal_id: 5114,
      title: 'Fullmetal Alchemist: Brotherhood',
      title_english: 'Fullmetal Alchemist: Brotherhood',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1208/94745l.webp' } },
      synopsis: 'Simya kurallarını çiğneyen Elric kardeşlerin efsanevi bedenlerini geri alma mücadelesi.',
      score: 9.1,
      episodes: 64,
      status: 'Finished Airing',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 2, name: 'Adventure' }, { mal_id: 10, name: 'Fantasy' }],
      year: 2009
    },
    {
      mal_id: 1535,
      title: 'Death Note',
      title_english: 'Death Note',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1079/138100l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1079/138100l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1079/138100l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1079/138100l.webp' } },
      synopsis: 'Yagami Light, ismini yazdığı kişiyi öldüren efsanevi bir defter bulur.',
      score: 8.62,
      episodes: 37,
      status: 'Finished Airing',
      genres: [{ mal_id: 37, name: 'Supernatural' }, { mal_id: 41, name: 'Suspense' }],
      year: 2006
    },
    {
      mal_id: 16498,
      title: 'Shingeki no Kyojin',
      title_english: 'Attack on Titan',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/10/47347l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/10/47347l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/10/47347l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/10/47347l.webp' } },
      synopsis: 'Devlerin insanlığı yok etme noktasına getirdiği dünyada Eren Yeager surların ötesindeki özgürlüğü arar.',
      score: 8.55,
      episodes: 25,
      status: 'Finished Airing',
      genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 8, name: 'Drama' }],
      year: 2013
    }
  ],
  'evergreen_movies': [
    {
      mal_id: 32281,
      title: 'Kimi no Na wa.',
      title_english: 'Your Name.',
      images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.webp' } },
      synopsis: 'Mitsuha ve Taki beklenmedik bir şekilde beden değiştirmeye başlar.',
      score: 8.84,
      episodes: 1,
      status: 'Finished Airing',
      genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 22, name: 'Romance' }],
      year: 2016
    },
    {
      mal_id: 28851,
      title: 'Koe no Katachi',
      title_english: 'A Silent Voice',
      images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx20954-sYRfE5jQRtSB.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx20954-sYRfE5jQRtSB.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx20954-sYRfE5jQRtSB.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx20954-sYRfE5jQRtSB.jpg' } },
      synopsis: 'İşitme engelli bir kıza zorbalık eden Shouya, geçmişteki hatalarıyla yüzleşir.',
      score: 8.93,
      episodes: 1,
      status: 'Finished Airing',
      genres: [{ mal_id: 8, name: 'Drama' }],
      year: 2016
    }
  ]
};

export const EXTENDED_RANDOM_CATALOG: Anime[] = [
  {
    mal_id: 1,
    title: 'Cowboy Bebop',
    title_english: 'Cowboy Bebop',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/4/19644l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/4/19644l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/4/19644l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/4/19644l.webp' } },
    synopsis: '2071 yılında güneş sisteminde ödül avcılığı yapan Spike Spiegel ve Bebop mürettebatının caz ritimli maceraları.',
    score: 8.75,
    episodes: 26,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 24, name: 'Sci-Fi' }],
    year: 1998
  },
  {
    mal_id: 2001,
    title: 'Tengen Toppa Gurren Lagann',
    title_english: 'Gurren Lagann',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/4/5123l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/4/5123l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/4/5123l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/4/5123l.webp' } },
    synopsis: 'Yeraltından göklere uzanan, galaksileri aşan dev robot savaşı ve irade gücü.',
    score: 8.63,
    episodes: 27,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 24, name: 'Sci-Fi' }],
    year: 2007
  },
  {
    mal_id: 30276,
    title: 'One Punch Man',
    title_english: 'One Punch Man',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/12/76049l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/12/76049l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/12/76049l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/12/76049l.webp' } },
    synopsis: 'Eğlenmek için kahramanlık yapan Saitama, tek yumrukta tüm düşmanlarını yenmekten sıkılmıştır.',
    score: 8.5,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 4, name: 'Comedy' }],
    year: 2015
  },
  {
    mal_id: 38000,
    title: 'Kimetsu no Yaiba',
    title_english: 'Demon Slayer',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1286/99889l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1286/99889l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1286/99889l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1286/99889l.webp' } },
    synopsis: 'İblise dönüşen kız kardeşini kurtarmak için iblis avcısı olan Tanjiro Kamado\'nun destansı öyküsü.',
    score: 8.48,
    episodes: 26,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 10, name: 'Fantasy' }],
    year: 2019
  },
  {
    mal_id: 37521,
    title: 'Vinland Saga',
    title_english: 'Vinland Saga',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1500/103005l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1500/103005l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1500/103005l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1500/103005l.webp' } },
    synopsis: 'Babasının intikamını almak isteyen Thorfinn, Viking savaşlarının ortasında gerçek bir savaşçının anlamını keşfeder.',
    score: 8.75,
    episodes: 24,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 8, name: 'Drama' }],
    year: 2019
  },
  {
    mal_id: 37779,
    title: 'Yakusoku no Neverland',
    title_english: 'The Promised Neverland',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1125/96929l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1125/96929l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1125/96929l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1125/96929l.jpg' } },
    synopsis: 'Grace Field Yetimhanesi\'nin karanlık gerçeğini öğrenen dahi çocuklar, kaçmak için plan yapar.',
    score: 8.5,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 7, name: 'Mystery' }, { mal_id: 41, name: 'Suspense' }],
    year: 2019
  },
  {
    mal_id: 40028,
    title: 'Shingeki no Kyojin: The Final Season',
    title_english: 'Attack on Titan Final Season',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1000/110531l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1000/110531l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1000/110531l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1000/110531l.webp' } },
    synopsis: 'Denizin ötesindeki Marley ve Paradis adası arasındaki nihai savaş başlar.',
    score: 8.8,
    episodes: 16,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 8, name: 'Drama' }],
    year: 2020
  },
  {
    mal_id: 32281,
    title: 'Kimi no Na wa.',
    title_english: 'Your Name.',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1935/127974l.webp' } },
    synopsis: 'Mitsuha ve Taki, rüyalarında birbirlerinin bedenine geçerek birbirlerini aramaya başlar.',
    score: 8.84,
    episodes: 1,
    status: 'Finished Airing',
    genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 22, name: 'Romance' }],
    year: 2016
  },
  {
    mal_id: 42310,
    title: 'Cyberpunk: Edgerunners',
    title_english: 'Cyberpunk: Edgerunners',
    images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx120377-ayZPoxiWt4Li.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx120377-ayZPoxiWt4Li.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx120377-ayZPoxiWt4Li.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx120377-ayZPoxiWt4Li.jpg' } },
    synopsis: 'Night City\'de her şeyini kaybeden David, sibernetik bir paralı askere (Edgerunner) dönüşür.',
    score: 8.6,
    episodes: 10,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 24, name: 'Sci-Fi' }],
    year: 2022
  },
  {
    mal_id: 48583,
    title: 'Shingeki no Kyojin: The Final Season Part 2',
    title_english: 'Attack on Titan Final Season Part 2',
    images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx131681-5ooUqvqNtee1.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx131681-5ooUqvqNtee1.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx131681-5ooUqvqNtee1.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx131681-5ooUqvqNtee1.jpg' } },
    synopsis: 'Kurucu Titanyumun uyanışı ve Gürleme tehdidi tüm insanlığı titretir.',
    score: 8.78,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 8, name: 'Drama' }],
    year: 2022
  },
  {
    mal_id: 47917,
    title: 'Bocchi the Rock!',
    title_english: 'Bocchi the Rock!',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1448/127956l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1448/127956l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1448/127956l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1448/127956l.webp' } },
    synopsis: 'Sosyal anksiyeteli lise öğrencisi Hitori Gotou, Kessoku Band grubuna katılarak müziğin gücünü keşfeder.',
    score: 8.76,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 4, name: 'Comedy' }],
    year: 2022
  },
  {
    mal_id: 19,
    title: 'Monster',
    title_english: 'Monster',
    images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx19-gtMC64182sm4.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx19-gtMC64182sm4.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx19-gtMC64182sm4.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx19-gtMC64182sm4.jpg' } },
    synopsis: 'Bir cerrahın kurtardığı çocuğun bir canavara dönüşmesi ve onu durdurmak için başlattığı amansız takip.',
    score: 8.87,
    episodes: 74,
    status: 'Finished Airing',
    genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 7, name: 'Mystery' }, { mal_id: 41, name: 'Suspense' }],
    year: 2004
  },
  {
    mal_id: 21,
    title: 'One Piece',
    title_english: 'One Piece',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/6/73245l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/6/73245l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/6/73245l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/6/73245l.jpg' } },
    synopsis: 'Monkey D. Luffy ve Hasır Şapka Korsanları, Korsanlar Kralı olmak ve efsanevi One Piece hazinesini bulmak için Grand Line\'a yelken açar.',
    score: 8.73,
    episodes: 1100,
    status: 'Currently Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 2, name: 'Adventure' }, { mal_id: 10, name: 'Fantasy' }],
    year: 1999
  },
  {
    mal_id: 1575,
    title: 'Code Geass: Hangyaku no Lelouch',
    title_english: 'Code Geass: Lelouch of the Rebellion',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1032/135088l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1032/135088l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1032/135088l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1032/135088l.webp' } },
    synopsis: 'Lelouch Lamperouge, Geass gücüyle dünyayı kardeşi için yeniden inşa etmeye karar verir.',
    score: 8.7,
    episodes: 25,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 8, name: 'Drama' }, { mal_id: 24, name: 'Sci-Fi' }],
    year: 2006
  },
  {
    mal_id: 22319,
    title: 'Tokyo Ghoul',
    title_english: 'Tokyo Ghoul',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/1498/134443l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/1498/134443l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/1498/134443l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/1498/134443l.webp' } },
    synopsis: 'Kaneki Ken, insan etiyle beslenen hortlakların dünyasına çekilir ve yarım hortlak haline gelir.',
    score: 7.79,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 14, name: 'Horror' }, { mal_id: 37, name: 'Supernatural' }],
    year: 2014
  },
  {
    mal_id: 37999,
    title: 'Kaguya-sama wa Kokurasetai: Tensai-tachi no Renai Zunousen',
    title_english: 'Kaguya-sama: Love is War',
    images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101921-ufrjLzhSz7L1.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101921-ufrjLzhSz7L1.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101921-ufrjLzhSz7L1.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101921-ufrjLzhSz7L1.jpg' } },
    synopsis: 'Aşk bir savaştır! İlk itiraf eden kaybeder. İki dahi öğrencinin kahkaha dolu itiraf ettirme oyunu.',
    score: 8.65,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 4, name: 'Comedy' }, { mal_id: 22, name: 'Romance' }],
    year: 2019
  },
  {
    mal_id: 2476,
    title: 'School Days',
    title_english: 'School Days',
    images: { jpg: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx2476-GSeJUpMGnj40.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx2476-GSeJUpMGnj40.jpg' }, webp: { image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx2476-GSeJUpMGnj40.jpg', large_image_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx2476-GSeJUpMGnj40.jpg' } },
    synopsis: 'Klasik bir lise aşk üçgeninin karanlık ve unutulmaz bir psikolojik drama dönüşmesi.',
    score: 5.6,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 22, name: 'Romance' }],
    year: 2007
  },
  {
    mal_id: 34599,
    title: 'Yuru Camp△',
    title_english: 'Laid-Back Camp',
    images: { jpg: { image_url: 'https://cdn.myanimelist.net/images/anime/4/89877l.jpg', large_image_url: 'https://cdn.myanimelist.net/images/anime/4/89877l.jpg' }, webp: { image_url: 'https://cdn.myanimelist.net/images/anime/4/89877l.webp', large_image_url: 'https://cdn.myanimelist.net/images/anime/4/89877l.webp' } },
    synopsis: 'Fuji Dağı eteklerinde göl kenarında huzurlu kamp yapan kızların iç ısıtan hikayesi.',
    score: 8.24,
    episodes: 12,
    status: 'Finished Airing',
    genres: [{ mal_id: 36, name: 'Slice of Life' }, { mal_id: 4, name: 'Comedy' }],
    year: 2018
  }
];
