import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRadioStore, RADIO_STATIONS } from '../store/useRadioStore';
import { 
  Radio, Play, Pause, SkipForward, SkipBack, 
  ChevronDown, ChevronUp, Music, Disc3, Sparkles, Loader2, X, Trophy 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { SoundStateIcon } from './icons/SoundIcons';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { feedback } from '../lib/feedback';

export const AnimeRadioPlayer: React.FC = () => {
  const navigate = useNavigate();
  const {
    isPlaying,
    isBuffering,
    volume,
    isMuted,
    currentStationIndex,
    isPlayerOpen,
    togglePlay,
    setStation,
    nextStation,
    prevStation,
    setVolume,
    toggleMute,
    setPlayerOpen,
    setIsBuffering
  } = useRadioStore();
  const { t } = useAppTranslation();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [streamError, setStreamError] = useState(false);
  const currentStation = RADIO_STATIONS[currentStationIndex];

  // Sync Audio playback with state
  useEffect(() => {
    if (!audioRef.current) return;

    if (isPlaying) {
      setStreamError(false);
      // Aynı istasyonda src'yi yeniden yükleme; yalnızca istasyon değişince kur.
      if (audioRef.current.dataset.station !== currentStation.id) {
        audioRef.current.src = currentStation.streamUrl;
        audioRef.current.dataset.station = currentStation.id;
        audioRef.current.load();
      }
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch((error) => {
          console.warn("Audio autoplay blocked or stream error:", error);
          setStreamError(true);
        });
      }
    } else {
      audioRef.current.pause();
    }
  }, [isPlaying, currentStationIndex, currentStation.streamUrl, currentStation.id]);

  // Sync Volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  return (
    <>
      {/* Invisible HTML5 Audio Tag */}
      <audio
        ref={audioRef}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => { setIsBuffering(false); setStreamError(false); }}
        onError={() => { setIsBuffering(false); setStreamError(true); }}
        preload="none"
      />

      {/* Floating Radio Widget (Bottom Left) */}
      <div className="fixed bottom-20 md:bottom-6 left-4 md:left-6 z-40 flex flex-col items-start select-none">
        <AnimatePresence>
          {isPlayerOpen && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className={cn(
                "bg-black border-4 border-white neo-shadow-white p-4 w-76 sm:w-88 mb-3 flex flex-col gap-3 radio-strip",
                isPlaying && !streamError && "radio-strip-live"
              )}
            >
              {/* Boombox Deck Header */}
              <div className="flex items-center justify-between border-b-2 border-white/20 pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 border border-white bg-rose-600 flex items-center justify-center text-white">
                    <Disc3 size={16} className={cn(isPlaying && "animate-spin")} />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-white uppercase tracking-wider">
                      {t('anime_radio_title')}
                    </h4>
                    <p className={cn("text-[9px] font-bold uppercase tracking-widest", streamError ? "text-rose-400" : "text-amber-400")}>
                      {streamError ? t('data_load_error_desc') : t('anime_radio_live_stream')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPlayerOpen(false)}
                  aria-label={t('close_label')}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center text-white hover:text-rose-500 hover:bg-white/10 transition-colors shrink-0"
                >
                  <X size={18} strokeWidth={2.5} />
                </button>
              </div>

              {/* Station Info Display */}
              <div className="bg-neutral-950 border-2 border-white/20 p-3 flex items-center gap-3 relative overflow-hidden">
                <div className="w-12 h-12 bg-neutral-900 border border-white/30 flex items-center justify-center shrink-0">
                  <Music size={22} className={cn("text-white", isPlaying && "text-rose-500 animate-pulse")} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span 
                      className="text-[9px] font-black px-1.5 py-0.2 border border-black uppercase tracking-wider"
                      style={{ backgroundColor: currentStation.color, color: currentStation.id.includes('kpop') || currentStation.id.includes('nightwave') ? '#000' : '#fff' }}
                    >
                      {currentStation.badge}
                    </span>
                    {isPlaying && !streamError && (
                      <span className="flex items-center gap-1 text-[9px] text-emerald-400 font-bold uppercase">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                        {t('anime_radio_live')}
                      </span>
                    )}
                  </div>

                  <h5 className="font-black text-xs text-white uppercase truncate">
                    {currentStation.name}
                  </h5>
                  <p className="text-[10px] text-neutral-400 font-bold truncate">
                    {currentStation.genre}
                  </p>
                </div>

                {/* Equalizer Visualizer Bars */}
                {isPlaying && (
                  <SoundStateIcon state="playing" size={24} className="text-rose-500" />
                )}
              </div>

              {/* Station Preset Buttons */}
              <div className="grid grid-cols-2 gap-1.5">
                {RADIO_STATIONS.map((st, idx) => (
                  <button
                    key={st.id}
                    onClick={() => setStation(idx)}
                    className={cn(
                      "px-2 py-1.5 border text-[10px] font-black uppercase tracking-wider text-left truncate transition-colors cursor-pointer",
                      currentStationIndex === idx
                        ? "bg-white text-black border-white neo-shadow-white"
                        : "bg-neutral-900 text-neutral-300 border-white/20 hover:border-white/50"
                    )}
                  >
                    <span>{t('anime_radio_ch', { n: idx + 1 })}: {st.badge}</span>
                  </button>
                ))}
              </div>

              {/* Player Controls */}
              <div className="flex items-center justify-between border-t border-white/20 pt-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={prevStation}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center bg-neutral-900 text-white hover:bg-neutral-800 border border-white/20 transition-colors cursor-pointer"
                    title={t('anime_radio_title_prev')}
                    aria-label={t('anime_radio_title_prev')}
                  >
                    <SkipBack size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlay}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center bg-rose-600 text-white hover:bg-white hover:text-black font-black border-2 border-white transition-colors cursor-pointer"
                    title={isPlaying ? t('anime_radio_title_pause') : t('anime_radio_title_play')}
                    aria-label={isPlaying ? t('anime_radio_title_pause') : t('anime_radio_title_play')}
                  >
                    {isBuffering ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : isPlaying ? (
                      <Pause size={16} strokeWidth={3} />
                    ) : (
                      <Play size={16} strokeWidth={3} className="translate-x-[1px]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={nextStation}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center bg-neutral-900 text-white hover:bg-neutral-800 border border-white/20 transition-colors cursor-pointer"
                    title={t('anime_radio_title_next')}
                    aria-label={t('anime_radio_title_next')}
                  >
                    <SkipForward size={14} />
                  </button>
                </div>

                {/* Volume Slider */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !isMuted;
                      toggleMute();
                      feedback(nextMuted ? 'toggleOff' : 'toggleOn');
                    }}
                    aria-label={t('als_volume')}
                    aria-pressed={isMuted}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center text-neutral-400 hover:text-white transition-colors cursor-pointer active:scale-95"
                  >
                    <span className="fb-pop" key={isMuted ? 'muted' : 'on'}>
                      {isMuted || volume === 0 ? <SoundStateIcon state="muted" size={16} /> : <SoundStateIcon state="on" size={16} />}
                    </span>
                  </button>
                  <input
                    type="range"
                    aria-label={t('als_volume')}
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => setVolume(parseFloat(e.target.value))}
                    className="w-18 accent-rose-600 cursor-pointer h-1.5 bg-neutral-800"
                  />
                </div>
              </div>

              {/* Music Quiz Banner */}
              <button
                onClick={() => {
                  navigate('/music-quiz');
                  setPlayerOpen(false);
                }}
                className="w-full mt-2 py-1.5 px-2 bg-amber-400 hover:bg-amber-300 text-black border border-black font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-transform active:translate-y-0.5 cursor-pointer neo-shadow-2-white"
              >
                <Trophy size={13} className="text-black" />
                <span>{t('anime_radio_banner')}</span>
              </button>

              <p className="text-[8px] text-neutral-500 font-bold uppercase tracking-wider text-center mt-1">
                {t('anime_radio_footer')}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapsed Pill Button */}
        {!isPlayerOpen && (
          <div
            className={cn(
              "flex items-center gap-1.5 bg-black border-2 border-white neo-shadow-white p-1.5 pr-3 hover:border-amber-400 transition-colors group cursor-pointer radio-strip radio-strip-sm",
              isPlaying && !streamError && "radio-strip-live"
            )}
          >
            <button
              onClick={togglePlay}
              className={cn(
                "w-11 h-11 flex items-center justify-center border font-black transition-colors shrink-0",
                isPlaying
                  ? "bg-rose-600 text-white border-rose-500"
                  : "bg-white text-black border-white hover:bg-amber-400"
              )}
              title={isPlaying ? t('anime_radio_title_pause_pill') : t('anime_radio_title_play_pill')}
              aria-label={isPlaying ? t('anime_radio_title_pause_pill') : t('anime_radio_title_play_pill')}
            >
              {isBuffering ? (
                <Loader2 size={14} className="animate-spin" />
              ) : isPlaying ? (
                <Pause size={14} strokeWidth={3} />
              ) : (
                <Play size={14} strokeWidth={3} className="translate-x-[1px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setPlayerOpen(true)}
              aria-label={t('anime_radio_pill_title')}
              className="flex items-center gap-2 pl-1 cursor-pointer text-left"
            >
              <div className="flex flex-col">
                <span className="text-[9px] font-black uppercase text-amber-400 flex items-center gap-1 leading-none">
                  <Radio size={10} />
                  <span>{t('anime_radio_pill_title')}</span>
                </span>
                <span className="text-[10px] font-black uppercase text-white truncate max-w-[120px] mt-0.5 leading-none">
                  {currentStation.badge}
                </span>
              </div>

              {isPlaying && (
                <SoundStateIcon state="playing" size={16} className="text-rose-500" />
              )}

              <ChevronUp size={14} className="text-neutral-400 group-hover:text-white transition-colors" />
            </button>
          </div>
        )}
      </div>
    </>
  );
};
