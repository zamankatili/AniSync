import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Tv2, Plus, Search, Play, Pause, Flame, Sparkles, 
  ArrowLeft, Crown, Share2, Film, Check, ExternalLink, Bookmark 
} from 'lucide-react';
import { useWatchPartyStore } from '../store/useWatchPartyStore';
import { VideoPlayerDeck } from '../components/WatchParty/VideoPlayerDeck';
import { WatchPartyChat } from '../components/WatchParty/WatchPartyChat';
import { CreateWatchPartyModal } from '../components/WatchParty/CreateWatchPartyModal';
import { useAppStore } from '../context/AppStore';
import { useToastStore } from '../store/useToastStore';
import { cn } from '../lib/utils';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { fetchAnimeFallback } from '../lib/api/animeBridge';
import { db } from '../firebase';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useXpStore } from '../store/useXpStore';
import { getDailyDateKey } from '../lib/dailyDate';

export const WatchParty: React.FC = () => {
  const { roomId } = useParams<{ roomId?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser, userProfile, addToWatchlist, watchlist } = useAppStore();
  const { addToast } = useToastStore();
  const { t } = useAppTranslation();

  const {
    rooms,
    activeRoom,
    fetchRooms,
    joinRoom,
    leaveRoom,
    seekTo,
    isLoading: roomsLoading,
    roomsError
  } = useWatchPartyStore();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [isJoiningByCode, setIsJoiningByCode] = useState(false);

  // Detay sayfasındaki "Birlikte izle" butonundan gelen anime bilgisi.
  const initialAnime = useMemo(() => {
    const rawId = Number(searchParams.get('anime'));
    const title = searchParams.get('title') || '';
    if (!Number.isFinite(rawId) || rawId <= 0) return undefined;
    return {
      id: rawId,
      title: title || `MAL #${rawId}`,
      image: searchParams.get('img') || undefined
    };
  }, [searchParams]);

  // Deep link ile gelindiyse oluşturma modalını ön doldurulmuş olarak aç.
  useEffect(() => {
    if (!initialAnime || roomId) return;
    setIsCreateModalOpen(true);
  }, [initialAnime, roomId]);

  const closeCreateModal = () => {
    setIsCreateModalOpen(false);
    if (searchParams.has('anime')) {
      const next = new URLSearchParams(searchParams);
      next.delete('anime');
      next.delete('title');
      next.delete('img');
      setSearchParams(next, { replace: true });
    }
  };

  // Active user data
  const currentSafeUser = {
    uid: currentUser?.uid || 'guest-' + (userProfile?.name || 'otaku'),
    displayName: userProfile?.name || currentUser?.displayName || 'AnimeSever',
    photoURL: (userProfile as any)?.avatar || userProfile?.avatarSeed || currentUser?.photoURL || null
  };

  // Fetch rooms on lobby mount
  const roomsUnsubRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    roomsUnsubRef.current = fetchRooms();
    return () => {
      roomsUnsubRef.current?.();
      roomsUnsubRef.current = null;
    };
  }, [fetchRooms]);

  const retryRooms = () => {
    roomsUnsubRef.current?.();
    roomsUnsubRef.current = fetchRooms();
  };

  const award = useXpStore((state) => state.award);

  // Join room when roomId is in URL
  useEffect(() => {
    if (roomId) {
      // XP: bir odaya katılmak (günde 1 hak, 20 XP)
      const result = award({ action: 'watch_party', key: `watch_party:${getDailyDateKey()}` });
      if (result.awarded > 0) {
        addToast(t('xp_award_toast', { xp: result.awarded }), 'success');
      }
      const unsub = joinRoom(roomId, currentSafeUser);
      return () => {
        unsub();
        leaveRoom();
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, joinRoom, leaveRoom]);

  // Filtered rooms in Lobby
  const filteredRooms = rooms.filter((r) => {
    const matchesCat = selectedCategory === 'all' || r.category === selectedCategory;
    const matchesQuery = 
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.animeTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.roomCode.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = roomCodeInput.trim();
    if (!code || isJoiningByCode) return;
    const found = rooms.find(
      r => r.roomCode.toLowerCase() === code.toLowerCase()
    );
    if (found) {
      navigate(`/watch-party/${found.id}`);
      return;
    }
    // Yüklenen 30 odada yoksa sunucuda kodla ara. Kodlar büyük harfle saklanır;
    // giriş kutusunun CSS uppercase'i değeri değiştirmez, sorguyu normalize et.
    setIsJoiningByCode(true);
    try {
      const snap = await getDocs(query(collection(db, 'watchPartyRooms'), where('roomCode', '==', code.toUpperCase()), limit(1)));
      const match = snap.docs[0];
      if (match) {
        navigate(`/watch-party/${match.id}`);
        return;
      }
    } catch (err) {
      // Sorgu hatası "bulunamadı" değildir; dürüstçe ayrılır.
      console.warn('Room code lookup failed:', err);
      addToast(t('wp_room_code_lookup_failed'), 'error');
      return;
    } finally {
      setIsJoiningByCode(false);
    }
    addToast(t('watch_party_room_not_found_by_code'), 'error');
  };

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      addToast(t('wp_copy_link_failed'), 'error');
      return;
    }
    setCopiedRoomCode(true);
    setTimeout(() => setCopiedRoomCode(false), 2000);
  };

  const handleQuickAddWatchlist = async (animeTitle: string, animeId: number) => {
    if (!Number.isFinite(animeId) || animeId <= 0) {
      // Uydurma MAL kimliği/metadata ile liste doldurma; gerçek kayıt yoksa dürüstçe uyar.
      addToast(t('watch_party_add_needs_real_id'), 'error');
      return;
    }
    // Listeye her zaman gerçek AniList/Jikan kaydını ekle; uydurma puan/bölüm yazma.
    const anime = await fetchAnimeFallback(animeId);
    if (!anime) {
      addToast(t('watch_party_add_failed', { title: animeTitle }), 'error');
      return;
    }
    addToWatchlist(anime, 'watching');
    addToast(t('watch_party_added_to_watchlist', { title: animeTitle }), 'success');
  };

  // --------------------------------------------------------------------------
  // ROOM VIEW (When inside a specific room)
  // --------------------------------------------------------------------------
  if (roomId) {
    const currentRoom = activeRoom || rooms.find(r => r.id === roomId);

    if (!currentRoom) {
      if (roomsLoading) {
        return (
          <div className="max-w-4xl mx-auto py-16 text-center px-4">
            <p role="status" className="text-sm text-neutral-600 font-black uppercase">{t('loading')}</p>
          </div>
        );
      }
      if (roomsError) {
        return (
          <div className="max-w-4xl mx-auto py-16 text-center px-4 space-y-4">
            <Tv2 size={48} className="mx-auto text-rose-500" />
            <h2 className="text-xl font-black uppercase text-black">{t('data_load_error_title')}</h2>
            <p className="text-sm text-neutral-600 font-bold">{t('data_load_error_desc')}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={retryRooms}
                className="min-h-[44px] px-6 py-2.5 bg-black text-white border-4 border-black font-black uppercase text-xs neo-shadow-white cursor-pointer"
              >
                {t('retry')}
              </button>
              <button
                onClick={() => navigate('/watch-party')}
                className="min-h-[44px] px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-black border-4 border-black font-black uppercase text-xs neo-shadow cursor-pointer"
              >
                {t('watch_party_back_to_lobby')}
              </button>
            </div>
          </div>
        );
      }
      return (
        <div className="max-w-4xl mx-auto py-16 text-center px-4">
          <Tv2 size={48} className="mx-auto mb-4 text-neutral-400" />
          <h2 className="text-xl font-black uppercase text-black mb-2">{t('watch_party_room_not_found')}</h2>
          <p className="text-sm text-neutral-600 mb-6 font-bold">
            {t('watch_party_room_invalid_link')}
          </p>
          <button
            onClick={() => navigate('/watch-party')}
            className="min-h-[44px] px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-black border-4 border-black font-black uppercase text-xs neo-shadow cursor-pointer"
          >
            {t('watch_party_back_to_lobby')}
          </button>
        </div>
      );
    }

    const isHost = currentRoom.hostId === currentSafeUser.uid;
    const canControl = isHost || !currentRoom.isLocked;
    const isAlreadyInList = watchlist.some(w => w.anime.mal_id === currentRoom.animeId);

    return (
      <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
        {/* Top Breadcrumb & Room Info */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border-4 border-black neo-shadow p-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/watch-party')}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 bg-neutral-100 hover:bg-amber-400 border-2 border-black font-black text-xs uppercase gap-1 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>{t('watch_party_lobby')}</span>
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-sm uppercase text-black">
                  {currentRoom.title}
                </span>
                <span className="bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.2 border border-black uppercase">
                  {currentRoom.category}
                </span>
              </div>
              <p className="text-[11px] text-neutral-600 font-bold truncate max-w-md">
                {currentRoom.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-neutral-100 border-2 border-black px-2.5 py-1 text-xs font-mono font-black">
              <span className="text-neutral-500 text-[10px]">{t('watch_party_room_code_label')}</span>
              <span className="text-rose-600">{currentRoom.roomCode}</span>
            </div>

            <button
              type="button"
              onClick={() => void copyInviteLink()}
              className="min-h-[44px] px-3 py-1 bg-amber-400 hover:bg-amber-300 border-2 border-black font-black text-xs uppercase text-black flex items-center gap-1 cursor-pointer shadow-[2px_2px_0px_0px_#000]"
            >
              {copiedRoomCode ? <Check size={12} /> : <Share2 size={12} />}
              <span>{copiedRoomCode ? t('watch_party_copied') : t('watch_party_invite')}</span>
            </button>
            <span role="status" aria-live="polite" className="sr-only">
              {copiedRoomCode ? t('watch_party_copied') : ''}
            </span>
          </div>
        </div>

        {/* Main Watch Theatre Grid: Left Video / Right Synced Chat */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Left Column: Video & Anime Info */}
          <div className="lg:col-span-2 space-y-4">
            <VideoPlayerDeck
              room={currentRoom}
              isHost={isHost}
              canControl={canControl}
              currentUser={currentSafeUser}
            />

            {/* Anime Info Card & Quick Actions */}
            <div className="bg-white border-4 border-black neo-shadow p-4 flex flex-col sm:flex-row gap-4 items-start">
              <img
                src={currentRoom.animeImage}
                alt={currentRoom.animeTitle}
                className="w-24 h-34 object-cover border-2 border-black shadow-[3px_3px_0px_0px_#000] shrink-0" loading="lazy" decoding="async" />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <h4 className="font-black text-base uppercase text-black">
                    {currentRoom.animeTitle}
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleQuickAddWatchlist(currentRoom.animeTitle, currentRoom.animeId)}
                    className={cn(
                      "min-h-[44px] px-3 py-1.5 border-2 border-black font-black text-xs uppercase flex items-center gap-1.5 transition-transform active:translate-y-0.5 cursor-pointer shadow-[2px_2px_0px_0px_#000]",
                      isAlreadyInList
                        ? "bg-emerald-400 text-black"
                        : "bg-rose-500 hover:bg-rose-400 text-white"
                    )}
                  >
                    <Bookmark size={13} />
                    <span>{isAlreadyInList ? t('watch_party_in_list') : t('watch_party_add_to_list')}</span>
                  </button>
                </div>

                <p className="text-xs text-neutral-700 font-bold leading-relaxed mb-3">
                  {currentRoom.description}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase text-neutral-600">
                  {currentRoom.animeId > 0 && (
                    <span className="bg-neutral-100 px-2 py-0.5 border border-black">
                      {t('watch_party_mal_id', { id: currentRoom.animeId })}
                    </span>
                  )}
                  <span className="bg-cyan-100 text-cyan-900 px-2 py-0.5 border border-black">
                    {t('watch_party_sync_active')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Chat & Participants */}
          <div className="lg:col-span-1 h-[600px] flex flex-col">
            <WatchPartyChat
              room={currentRoom}
              currentUser={currentSafeUser}
              currentVideoTime={currentRoom.currentTime || 0}
              onJumpToTime={(seconds) => seekTo(currentRoom.id, seconds)}
            />
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // LOBBY VIEW (List of active rooms)
  // --------------------------------------------------------------------------
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Hero Header */}
      <div className="bg-amber-400 border-4 border-black neo-shadow p-6 relative overflow-hidden">
        <div className="relative z-10 max-w-3xl">
          <div className="flex items-center gap-2 mb-2">
            <span className="bg-black text-amber-400 font-black text-xs px-2 py-0.5 uppercase tracking-wider flex items-center gap-1">
              <Tv2 size={14} /> {t('watch_party_live_rooms')}
            </span>
            <span className="bg-white text-black font-black text-xs px-2 py-0.5 border border-black uppercase flex items-center gap-1">
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              {t('watch_party_sync_playback')}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-black leading-none mb-3">
            {t('watch_party_watch_together')}
          </h1>

          <p className="text-xs sm:text-sm font-bold text-neutral-900 leading-relaxed max-w-2xl">
            {t('watch_party_hero_desc')}
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-5">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="min-h-[44px] px-5 py-2.5 bg-black hover:bg-neutral-800 text-white font-black text-xs uppercase flex items-center gap-2 border-2 border-black transition-transform active:translate-y-0.5 cursor-pointer shadow-[3px_3px_0px_0px_#fff]"
            >
              <Plus size={16} />
              <span>{t('watch_party_create_room')}</span>
            </button>

            {/* Join by Code Form */}
            <form onSubmit={handleJoinByCode} className="flex items-center">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder={t('watch_party_room_code_placeholder')}
                aria-label={t('watch_party_room_code_label')}
                disabled={isJoiningByCode}
                autoComplete="off"
                className="min-h-[44px] px-3 py-2 bg-white text-black border-2 border-black border-r-0 font-mono font-bold text-xs uppercase focus:outline-none w-32 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isJoiningByCode || !roomCodeInput.trim()}
                className="min-h-[44px] px-3 py-2 bg-rose-600 hover:bg-rose-500 disabled:bg-neutral-400 text-white border-2 border-black font-black text-xs uppercase cursor-pointer disabled:cursor-not-allowed"
              >
                {t('watch_party_join_by_code')}
              </button>
            </form>
          </div>
        </div>

        {/* Decorative corner icon */}
        <Film size={180} aria-hidden="true" className="absolute -right-10 -bottom-10 text-black/10 pointer-events-none" />
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border-4 border-black neo-shadow p-3">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {[
            { id: 'all', label: t('watch_party_category_all') },
            { id: 'fragman', label: t('watch_party_category_trailers') },
            { id: 'sezon-ozel', label: t('watch_party_category_seasonal') },
            { id: 'amv', label: t('watch_party_category_amv') },
            { id: 'bolum-tartisma', label: t('watch_party_category_episode_analysis') }
          ].map((cat) => (
            <button
              type="button"
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              aria-pressed={selectedCategory === cat.id}
              className={cn(
                "min-h-[44px] px-3 py-1.5 border-2 border-black font-black text-[11px] uppercase whitespace-nowrap cursor-pointer transition-colors",
                selectedCategory === cat.id
                  ? "bg-black text-amber-400 neo-shadow"
                  : "bg-neutral-100 hover:bg-neutral-200 text-black"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('watch_party_search_placeholder')}
            aria-label={t('watch_party_search_placeholder')}
            className="w-full min-h-[44px] px-3 py-1.5 pl-8 border-2 border-black font-bold text-xs bg-neutral-50 focus:bg-white focus:outline-none"
          />
          <Search size={14} aria-hidden="true" className="absolute left-2.5 top-3.5 text-neutral-500" />
        </div>
      </div>

      {/* Rooms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredRooms.map((r) => {
          const roomAgeMs = Date.now() - new Date(r.updatedAt).getTime();
          const isStaleRoom = !Number.isFinite(roomAgeMs) || roomAgeMs > 6 * 60 * 60 * 1000;
          return (
          <div
            key={r.id}
            tabIndex={0}
            role="button"
            aria-label={r.title}
            onClick={() => navigate(`/watch-party/${r.id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate(`/watch-party/${r.id}`);
              }
            }}
            className="group bg-white border-4 border-black neo-shadow hover:translate-x-1 hover:-translate-y-1 transition-all cursor-pointer flex flex-col justify-between overflow-hidden"
          >
            {/* Room Card Thumbnail */}
            <div className="relative aspect-video w-full bg-neutral-900 overflow-hidden border-b-2 border-black">
              <img
                src={r.animeImage}
                alt={r.animeTitle}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" decoding="async" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

              {/* Status Pill Top Left */}
              <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/90 text-white px-2 py-0.5 border border-white/30 text-[9px] font-black uppercase">
                <span aria-hidden="true" className={cn("w-1.5 h-1.5 rounded-full", isStaleRoom ? "bg-neutral-500" : "bg-emerald-400 animate-ping")} />
                <span>{isStaleRoom ? t('data_stale_badge') : t('watch_party_live')}</span>
              </div>

              {/* Big Play Overlay on Hover */}
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                <div className="w-12 h-12 rounded-full bg-rose-600 border-2 border-white flex items-center justify-center text-white shadow-lg">
                  <Play size={20} className="translate-x-0.5" strokeWidth={3} />
                </div>
              </div>

              {/* Bottom anime tag */}
              <div className="absolute bottom-2 left-2 right-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block truncate">
                  {r.animeTitle}
                </span>
              </div>
            </div>

            {/* Room Details Body */}
            <div className="p-3.5 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="font-black text-sm uppercase text-black line-clamp-2 leading-snug group-hover:text-rose-600 transition-colors mb-1.5">
                  {r.title}
                </h3>
                <p className="text-[11px] text-neutral-600 font-bold line-clamp-2 mb-3">
                  {r.description}
                </p>
              </div>

              {/* Footer row — katılımcı sayısı burada gösterilmez: alan
                  (participantCount) oluşturulurken 1 yazılır ve hiç
                  güncellenmez; uydurma sayaç yerine etiket hiç konmadı. */}
              <div className="pt-2 border-t-2 border-black flex items-center justify-between text-[10px] font-black uppercase">
                <div className="flex items-center gap-1 text-neutral-600">
                  <Crown size={11} className="text-amber-500" />
                  <span>{t('watch_party_host_label')} {r.hostName}</span>
                </div>

                <div className="text-rose-600 font-mono">
                  #{r.roomCode}
                </div>
              </div>
            </div>
          </div>
          );
        })}
      </div>

      {filteredRooms.length === 0 && roomsLoading && (
        <div className="bg-white border-4 border-black neo-shadow p-12 text-center max-w-lg mx-auto">
          <p role="status" className="text-sm text-neutral-600 font-black uppercase">{t('loading')}</p>
        </div>
      )}

      {filteredRooms.length === 0 && !roomsLoading && roomsError && (
        <div className="bg-white border-4 border-rose-500 neo-shadow p-12 text-center max-w-lg mx-auto space-y-4">
          <h4 className="font-black text-sm uppercase text-rose-600">{t('data_load_error_title')}</h4>
          <p className="text-xs text-neutral-600 font-bold">{t('data_load_error_desc')}</p>
          <button
            onClick={retryRooms}
            className="min-h-[44px] px-6 py-2.5 bg-black text-white border-4 border-black font-black uppercase text-xs neo-shadow-white cursor-pointer"
          >
            {t('retry')}
          </button>
        </div>
      )}

      {filteredRooms.length === 0 && !roomsLoading && !roomsError && (
        <div className="bg-white border-4 border-black neo-shadow p-12 text-center max-w-lg mx-auto">
          <Tv2 size={40} className="mx-auto mb-2 text-neutral-400" />
          <h4 className="font-black text-sm uppercase text-black mb-1">{t('watch_party_no_rooms_title')}</h4>
          <p className="text-xs text-neutral-600 font-bold mb-4">
            {t('watch_party_no_rooms_desc')}
          </p>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="min-h-[44px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-black border-2 border-black font-black text-xs uppercase neo-shadow cursor-pointer"
          >
            {t('watch_party_create_first')}
          </button>
        </div>
      )}

      {/* Create Watch Party Modal */}
      <CreateWatchPartyModal
        isOpen={isCreateModalOpen}
        onClose={closeCreateModal}
        currentUser={currentSafeUser}
        initialAnime={initialAnime}
        onRoomCreated={(newId) => {
          closeCreateModal();
          navigate(`/watch-party/${newId}`);
        }}
      />
    </div>
  );
};
