import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X, Video, Sparkles, Youtube, Lock, Plus, AlertCircle
} from 'lucide-react';
import { extractYouTubeId, type WatchPartyRoomData } from '../../data/watchPartySeed';
import { useWatchPartyStore } from '../../store/useWatchPartyStore';
import { useModalStore } from '../../store/useModalStore';
import { cn, FALLBACK_ANIME_COVER } from '../../lib/utils';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useDialogA11y } from '../../hooks/useDialogA11y';

interface CreateWatchPartyModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { uid: string; displayName?: string | null; photoURL?: string | null };
  onRoomCreated: (roomId: string) => void;
  /** Detay sayfasından "Birlikte izle" ile gelindiğinde başlık/kapak ön doldurulur. */
  initialAnime?: { id: number; title: string; image?: string };
}

type WatchPartyCategory = WatchPartyRoomData['category'];

const PRESET_VIDEOS: Array<{
  title: string;
  animeTitle: string;
  animeImage: string;
  url: string;
  category: WatchPartyCategory;
}> = [
  {
    title: 'Demon Slayer: Infinity Castle – Official Trailer',
    animeTitle: 'Kimetsu no Yaiba: Infinity Castle',
    animeImage: 'https://cdn.myanimelist.net/images/anime/1792/138022l.jpg',
    url: 'https://www.youtube.com/watch?v=4d_Jd2zY3jY',
    category: 'fragman'
  },
  {
    title: 'Attack on Titan Final Season – The Final Chapters',
    animeTitle: 'Shingeki no Kyojin',
    animeImage: 'https://cdn.myanimelist.net/images/anime/1000/110531l.jpg',
    url: 'https://www.youtube.com/watch?v=E7WytQMFlSF',
    category: 'sezon-ozel'
  },
  {
    title: 'Chainsaw Man: Reze Arc Teaser',
    animeTitle: 'Chainsaw Man: Reze-hen',
    animeImage: 'https://cdn.myanimelist.net/images/anime/1806/126216l.jpg',
    url: 'https://www.youtube.com/watch?v=jk6jK7X3m3U',
    category: 'fragman'
  }
];

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const CreateWatchPartyModal: React.FC<CreateWatchPartyModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onRoomCreated,
  initialAnime
}) => {
  const { createRoom } = useWatchPartyStore();
  const { t } = useAppTranslation();

  const [title, setTitle] = useState('');
  const [animeTitle, setAnimeTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [animeImage, setAnimeImage] = useState('');
  const [category, setCategory] = useState<WatchPartyCategory>('fragman');
  const [isLocked, setIsLocked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [titleError, setTitleError] = useState('');
  const [videoUrlError, setVideoUrlError] = useState('');
  const [coverUrlError, setCoverUrlError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const appliedAnimeIdRef = useRef<number | null>(null);

  // Gönderim sürerken modal kapatılamaz (Esc dahil): kayıt tamamlanmadan
  // kullanıcı odayı terk etmiş görünmesin, başarılı sonuç da kaybolmasın.
  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };
  useDialogA11y(panelRef, { active: isOpen, onClose: handleClose });

  // Merkezi modal kaydına kendini yazdır (DailyPollModal deseni).
  useEffect(() => {
    if (!isOpen) return;
    useModalStore.getState().open('createWatchParty');
    return () => {
      useModalStore.getState().close('createWatchParty');
    };
  }, [isOpen]);

  const resetForm = useCallback(() => {
    setTitle('');
    setAnimeTitle('');
    setVideoUrl('');
    setAnimeImage('');
    setCategory('fragman');
    setIsLocked(false);
    setTitleError('');
    setVideoUrlError('');
    setCoverUrlError('');
    setSubmitError('');
  }, []);

  const initialAnimeId = initialAnime?.id;
  const initialAnimeTitle = initialAnime?.title;
  const initialAnimeImage = initialAnime?.image;

  // Deep-link ön doldurması yalnız açılış anında (ve açıkken gerçekten yeni
  // bir anime id'si gelirse) uygulanır. Modal kapalıyken hiçbir şey set
  // edilmez; aynı anime için tekrar render, kullanıcının yazdığını ezemez.
  // Her açılış taze formla başlar: önceki odanın verisi yeni odaya sızmaz.
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      appliedAnimeIdRef.current = null;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;

    if (initialAnimeId != null && appliedAnimeIdRef.current !== initialAnimeId) {
      if (justOpened) resetForm();
      setAnimeTitle(initialAnimeTitle || '');
      setAnimeImage(initialAnimeImage || '');
      setTitle(initialAnimeTitle ? t('wp_room_title_default', { title: initialAnimeTitle }) : '');
      appliedAnimeIdRef.current = initialAnimeId;
    } else if (justOpened) {
      resetForm();
    }
  }, [isOpen, initialAnimeId, initialAnimeTitle, initialAnimeImage, t, resetForm]);

  if (!isOpen) return null;

  const categoryOptions: Array<{ id: WatchPartyCategory; label: string }> = [
    { id: 'fragman', label: t('watch_party_category_trailers') },
    { id: 'sezon-ozel', label: t('watch_party_category_seasonal') },
    { id: 'amv', label: t('watch_party_category_amv') },
    { id: 'bolum-tartisma', label: t('watch_party_category_episode_analysis') }
  ];

  const handleApplyPreset = (preset: (typeof PRESET_VIDEOS)[number]) => {
    setTitle(preset.title);
    setAnimeTitle(preset.animeTitle);
    setVideoUrl(preset.url);
    setAnimeImage(preset.animeImage);
    setCategory(preset.category);
    setTitleError('');
    setVideoUrlError('');
    setCoverUrlError('');
    setSubmitError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    let hasError = false;
    if (!title.trim()) {
      setTitleError(t('wp_title_required'));
      hasError = true;
    } else {
      setTitleError('');
    }

    if (!videoUrl.trim()) {
      setVideoUrlError(t('wp_video_url_required'));
      hasError = true;
    } else if (!extractYouTubeId(videoUrl) || extractYouTubeId(videoUrl).length !== 11) {
      // extractYouTubeId eşleşme yoksa girdiyi aynen döner; 11 haneli değilse YouTube ID değildir.
      setVideoUrlError(t('watch_party_modal_error_youtube'));
      hasError = true;
    } else {
      setVideoUrlError('');
    }

    if (animeImage.trim() && !isValidHttpUrl(animeImage.trim())) {
      setCoverUrlError(t('wp_cover_url_invalid'));
      hasError = true;
    } else {
      setCoverUrlError('');
    }

    if (hasError) {
      setSubmitError('');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const createdId = await createRoom({
        title: title.trim(),
        animeTitle: animeTitle.trim() || t('watch_party_modal_default_anime_title'),
        animeId: initialAnime?.id,
        animeImage: animeImage.trim() || FALLBACK_ANIME_COVER,
        videoUrl: videoUrl.trim(),
        category,
        isLocked
      }, currentUser);

      // Kayıt onaylandıktan sonra başarı sayılır; form temizlenir ve veriler
      // bir sonraki açılışta hayalet olarak geri dönmez.
      resetForm();
      appliedAnimeIdRef.current = null;
      onClose();
      onRoomCreated(createdId);
    } catch (err) {
      // Hata durumunda form verisi korunur; kullanıcı düzeltip tekrar dene(yebilsin).
      console.error(err);
      const isLoginRequired = err instanceof Error && err.message === 'LOGIN_REQUIRED';
      setSubmitError(isLoginRequired ? t('login_required') : t('watch_party_modal_error_create'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const videoUrlDescribedBy = [
    'wp-video-url-helper',
    videoUrlError ? 'wp-video-url-error' : ''
  ].filter(Boolean).join(' ');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="create-watch-party-title" className="w-full max-w-xl bg-white border-4 border-black neo-shadow flex flex-col max-h-[90vh] outline-none">
        {/* Modal Header */}
        <div className="p-3 bg-neutral-900 text-white border-b-4 border-black flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Video size={18} className="text-amber-400" />
            <h2 id="create-watch-party-title" className="font-black text-sm uppercase tracking-wider">
              {t('watch_party_modal_header')}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label={t('close_label')}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} aria-busy={isSubmitting || undefined} className="p-4 overflow-y-auto space-y-4">
          {submitError && (
            <div role="alert" className="p-2.5 bg-rose-100 border-2 border-rose-500 text-rose-800 text-xs font-black flex items-center gap-2">
              <AlertCircle size={14} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Quick Preset Buttons */}
          <div>
            <span id="wp-preset-label" className="text-[10px] font-black uppercase text-neutral-500 block mb-1.5 flex items-center gap-1">
              <Sparkles size={11} className="text-amber-500" />
              {t('watch_party_modal_preset_label')}
            </span>
            <div role="group" aria-labelledby="wp-preset-label" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PRESET_VIDEOS.map((preset) => (
                <button
                  type="button"
                  key={preset.url}
                  disabled={isSubmitting}
                  onClick={() => handleApplyPreset(preset)}
                  className="min-h-[44px] p-2 bg-neutral-50 hover:bg-amber-100 border-2 border-black font-bold text-[10px] text-left uppercase truncate transition-colors cursor-pointer shadow-[1px_1px_0px_0px_#000] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {preset.animeTitle}
                </button>
              ))}
            </div>
          </div>

          {/* Room Title */}
          <div>
            <label htmlFor="wp-room-title" className="text-xs font-black uppercase text-black block mb-1">
              {t('watch_party_modal_room_title')}
            </label>
            <input
              id="wp-room-title"
              type="text"
              required
              disabled={isSubmitting}
              maxLength={200}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError) setTitleError('');
              }}
              placeholder={t('watch_party_modal_room_title_placeholder')}
              aria-invalid={titleError ? true : undefined}
              aria-describedby={titleError ? 'wp-room-title-error' : undefined}
              className="w-full min-h-[44px] px-3 py-2 border-2 border-black font-bold text-xs bg-neutral-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-50"
            />
            {titleError && (
              <p id="wp-room-title-error" className="mt-1 text-[11px] font-black text-rose-700">
                {titleError}
              </p>
            )}
          </div>

          {/* Anime Name & Image */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="wp-anime-name" className="text-xs font-black uppercase text-black block mb-1">
                {t('watch_party_modal_anime_name')}
              </label>
              <input
                id="wp-anime-name"
                type="text"
                disabled={isSubmitting}
                maxLength={200}
                value={animeTitle}
                onChange={(e) => setAnimeTitle(e.target.value)}
                placeholder={t('watch_party_modal_anime_name_placeholder')}
                className="w-full min-h-[44px] px-3 py-2 border-2 border-black font-bold text-xs bg-neutral-50 focus:bg-white focus:outline-none disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="wp-cover-url" className="text-xs font-black uppercase text-black block mb-1">
                {t('watch_party_modal_cover_url')}
              </label>
              <input
                id="wp-cover-url"
                type="url"
                disabled={isSubmitting}
                value={animeImage}
                onChange={(e) => {
                  setAnimeImage(e.target.value);
                  if (coverUrlError) setCoverUrlError('');
                }}
                placeholder="https://..."
                aria-invalid={coverUrlError ? true : undefined}
                aria-describedby={coverUrlError ? 'wp-cover-url-error' : undefined}
                className="w-full min-h-[44px] px-3 py-2 border-2 border-black font-bold text-xs bg-neutral-50 focus:bg-white focus:outline-none disabled:opacity-50"
              />
              {coverUrlError && (
                <p id="wp-cover-url-error" className="mt-1 text-[11px] font-black text-rose-700">
                  {coverUrlError}
                </p>
              )}
            </div>
          </div>

          {/* Video URL */}
          <div>
            <label htmlFor="wp-video-url" className="text-xs font-black uppercase text-black block mb-1 flex items-center justify-between">
              <span>{t('watch_party_modal_video_url')}</span>
              <span id="wp-video-url-helper" className="text-[10px] text-neutral-500 font-bold">
                {t('watch_party_modal_video_url_helper')}
              </span>
            </label>
            <div className="relative">
              <input
                id="wp-video-url"
                type="url"
                required
                disabled={isSubmitting}
                value={videoUrl}
                onChange={(e) => {
                  setVideoUrl(e.target.value);
                  if (videoUrlError) setVideoUrlError('');
                }}
                placeholder="https://www.youtube.com/watch?v=..."
                aria-invalid={videoUrlError ? true : undefined}
                aria-describedby={videoUrlDescribedBy}
                className="w-full min-h-[44px] px-3 py-2 pl-8 border-2 border-black font-bold text-xs bg-neutral-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-50"
              />
              <Youtube size={14} className="absolute left-2.5 top-3 text-rose-600" />
            </div>
            {videoUrlError && (
              <p id="wp-video-url-error" className="mt-1 text-[11px] font-black text-rose-700">
                {videoUrlError}
              </p>
            )}
          </div>

          {/* Category */}
          <div>
            <span id="wp-category-label" className="text-xs font-black uppercase text-black block mb-1">
              {t('watch_party_modal_category')}
            </span>
            <div role="group" aria-labelledby="wp-category-label" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {categoryOptions.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  disabled={isSubmitting}
                  aria-pressed={category === cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    "min-h-[44px] p-2 border-2 border-black font-black text-[10px] uppercase transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                    category === cat.id
                      ? "bg-rose-500 text-white shadow-[2px_2px_0px_0px_#000]"
                      : "bg-neutral-100 text-black hover:bg-neutral-200"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Control Settings */}
          <div className="p-3 bg-neutral-100 border-2 border-black space-y-2">
            <label htmlFor="wp-lock-player" className="flex min-h-[44px] items-center justify-between cursor-pointer">
              <span className="flex items-center gap-2">
                <Lock size={14} className="text-neutral-700" />
                <span className="font-black text-xs uppercase text-black">
                  {t('watch_party_modal_lock_player')}
                </span>
              </span>
              <input
                id="wp-lock-player"
                type="checkbox"
                checked={isLocked}
                disabled={isSubmitting}
                onChange={(e) => setIsLocked(e.target.checked)}
                aria-describedby="wp-lock-desc"
                className="w-5 h-5 accent-amber-400 cursor-pointer disabled:opacity-50"
              />
            </label>
            <p id="wp-lock-desc" className="text-[10px] text-neutral-600 font-bold">
              {t('watch_party_modal_lock_desc')}
            </p>
          </div>

          {/* Submit Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t-2 border-black">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-4 py-2 border-2 border-black font-black text-xs uppercase bg-white hover:bg-neutral-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting || undefined}
              className="min-h-[44px] px-5 py-2 bg-amber-400 hover:bg-amber-300 border-2 border-black font-black text-xs uppercase text-black transition-transform active:translate-y-0.5 cursor-pointer shadow-[3px_3px_0px_0px_#000] flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus size={14} />
              <span>{isSubmitting ? t('watch_party_modal_creating') : t('watch_party_modal_open_start')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
