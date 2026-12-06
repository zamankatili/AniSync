export interface WatchPartyRoomData {
  id: string;
  title: string;
  animeTitle: string;
  animeImage: string;
  animeId: number;
  videoUrl: string;
  youtubeId: string;
  hostId: string;
  hostName: string;
  hostAvatar: string;
  isPlaying: boolean;
  currentTime: number; // in seconds
  updatedAt: string;
  createdAt: string;
  /** Eski kayıtlarda kalabilir; yeni odalarda yazılmaz, UI'da gösterilmez. */
  participantCount?: number;
  isLocked: boolean; // only host can seek/play
  isPrivate: boolean;
  roomCode: string;
  category: 'fragman' | 'sezon-ozel' | 'amv' | 'bolum-tartisma';
  description: string;
}

export interface WatchPartyMessage {
  id: string;
  roomId: string;
  uid: string;
  userName: string;
  userAvatar: string;
  text: string;
  videoTimestamp?: number; // timestamp in seconds when sent
  createdAt: string;
  isHost?: boolean;
}

export interface FloatingReaction {
  id: string;
  roomId: string;
  uid: string;
  userName: string;
  emoji: string;
  label: string;
  color: string;
  createdAt: number;
  xOffset: number; // percentage from left (10% to 90%)
}

export const REACTION_TYPES = [
  { id: 'fire', emoji: '🔥', label: 'SUGOI!', color: '#f97316' },
  { id: 'cry', emoji: '😭', label: 'ANYA CRY', color: '#38bdf8' },
  { id: 'shock', emoji: '😱', label: 'NANI?!', color: '#eab308' },
  { id: 'king', emoji: '👑', label: 'KAIDOKU', color: '#a855f7' },
  { id: 'slash', emoji: '⚔️', label: 'BANKAI', color: '#ef4444' },
  { id: 'heart', emoji: '💖', label: 'KAWAII', color: '#ec4899' },
] as const;

export function extractYouTubeId(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const isValidId = (value: string): boolean => /^[A-Za-z0-9_-]{11}$/.test(value);
  if (isValidId(trimmed)) return trimmed;

  // Host doğrulaması: youtube.com / youtu.be olmayan bir URL'deki `v=`
  // parametresi geçerli sayılmaz. Önce URL olarak ayrıştır (şema yoksa ekle).
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) || trimmed.startsWith('//')
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const isYouTubeHost =
      host === 'youtube.com' || host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com');
    if (!isYouTubeHost) return '';

    const fromQuery = parsed.searchParams.get('v');
    if (fromQuery && isValidId(fromQuery)) return fromQuery;

    const segments = parsed.pathname.split('/').filter(Boolean);
    let idSegment: string | undefined;
    if (host === 'youtu.be') {
      idSegment = segments[0];
    } else if (segments[0] === 'u') {
      idSegment = segments[2];
    } else if (segments[0] && ['embed', 'shorts', 'live', 'v'].includes(segments[0])) {
      idSegment = segments[1];
    }
    return idSegment && isValidId(idSegment) ? idSegment : '';
  } catch {
    // URL olarak ayrıştırılamayan eski biçimler (örn. `/watch?v=...`) için
    // miras desenine düş; yine de ID karakter kümesi zorunludur.
  }

  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = trimmed.match(regExp);
  const legacyId = match?.[2] ?? '';
  return isValidId(legacyId) ? legacyId : '';
}

export function formatVideoTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

