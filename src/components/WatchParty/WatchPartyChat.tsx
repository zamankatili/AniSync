import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Send, MessageSquare, Users, Crown, Clock, 
  Sparkles, Check, Share2, Copy, ShieldCheck 
} from 'lucide-react';
import { WatchPartyRoomData, WatchPartyMessage, formatVideoTime } from '../../data/watchPartySeed';
import { useWatchPartyStore, PRESENCE_FRESH_MS } from '../../store/useWatchPartyStore';
import { cn } from '../../lib/utils';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useToastStore } from '../../store/useToastStore';

interface WatchPartyChatProps {
  room: WatchPartyRoomData;
  currentUser: { uid: string; displayName?: string | null; photoURL?: string | null };
  currentVideoTime: number;
  onJumpToTime: (seconds: number) => void;
}

export const WatchPartyChat: React.FC<WatchPartyChatProps> = ({
  room,
  currentUser,
  currentVideoTime,
  onJumpToTime
}) => {
  const { messages, presence, sendMessage } = useWatchPartyStore();
  const { t } = useAppTranslation();
  // Tazelik penceresi render anına göre sayılır; snapshot gelmese bile
  // bayat kayıtlar kısa sürede listeden düşer (30 sn'lik hafif tick).
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [inputText, setInputText] = useState('');
  const [activeTab, setActiveTab] = useState<'chat' | 'participants'>('chat');
  const [attachTimestamp, setAttachTimestamp] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sendError, setSendError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const { addToast } = useToastStore();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Misafir uid Firestore kurallarıyla yazamaz; form en baştan kapalı tutulur.
  const isGuest = !currentUser.uid || currentUser.uid.startsWith('guest-');

  // Katılımcı listesi: taze presence kaydı (son 90 sn kalp atışı) varsa
  // "şu an odada" sayılır. Presence hiç yoksa (örn. kural yayınlanmadıysa
  // veya herkes misafirse) mevcut dürüst fallback'e düşülür: oda sahibi +
  // sen + bu odada mesaj yazmış kullanıcılar. Misafir presence yazamadığı
  // için presence listesinde görünmez — UI bunu not metninde söyler.
  const participants = useMemo(() => {
    type Participant = { uid: string; name: string; isHost: boolean; present: boolean };
    const fresh = presence.filter((p) => p.at > 0 && nowTick - p.at < PRESENCE_FRESH_MS);
    if (fresh.length > 0) {
      return [...fresh]
        .sort((a, b) => {
          if (a.uid === room.hostId) return -1;
          if (b.uid === room.hostId) return 1;
          return a.name.localeCompare(b.name);
        })
        .map((p): Participant => ({
          uid: p.uid,
          name: p.name,
          isHost: p.uid === room.hostId,
          present: true,
        }));
    }
    const map = new Map<string, Participant>();
    map.set(room.hostId, { uid: room.hostId, name: room.hostName || t('watch_party_chat_room_host'), isHost: true, present: false });
    map.set(currentUser.uid, { uid: currentUser.uid, name: currentUser.displayName || t('watch_party_you'), isHost: currentUser.uid === room.hostId, present: false });
    for (const m of messages) {
      if (!map.has(m.uid)) map.set(m.uid, { uid: m.uid, name: m.userName, isHost: m.uid === room.hostId, present: false });
    }
    return Array.from(map.values());
  }, [presence, nowTick, room.hostId, room.hostName, currentUser.uid, currentUser.displayName, messages, t]);

  const hasPresence = participants.some((part) => part.present);

  useEffect(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    messagesEndRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = inputText.trim();
    if (!text || isGuest || isSending) return;

    // Store sendMessage void döner ve hatayı kendi içinde yutar; başarı,
    // mesajın listede gerçekten belirmesiyle doğrulanır (erken başarı yok).
    // Başarıda iyimser mesaj + dinleyici mesajı aynı metni tek kez taşır;
    // başarısızlıkta iyimser mesaj geri alınır, sayaç artmaz.
    const countMatching = () =>
      useWatchPartyStore.getState().messages.filter((m) => m.uid === currentUser.uid && m.text === text).length;
    const beforeCount = countMatching();

    const timeToSend = attachTimestamp ? currentVideoTime : undefined;
    setIsSending(true);
    setSendError('');
    try {
      await sendMessage(room.id, currentUser, text, timeToSend);
    } catch {
      setSendError(t('wp_chat_send_failed'));
      setIsSending(false);
      return;
    }
    setIsSending(false);

    if (countMatching() > beforeCount) {
      setInputText('');
      setAttachTimestamp(false);
    } else {
      // Metin korunur; kullanıcı tekrar deneyebilir.
      setSendError(t('wp_chat_send_failed'));
    }
  };

  const copyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      addToast(t('wp_copy_link_failed'), 'error');
      return;
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next =
      activeTab === 'chat'
        ? 'participants'
        : 'chat';
    setActiveTab(next);
    window.requestAnimationFrame(() => {
      document.getElementById(next === 'chat' ? 'wp-tab-chat' : 'wp-tab-participants')?.focus();
    });
  };

  return (
    <div className="flex flex-col h-full bg-white border-4 border-black neo-shadow flex-1 min-h-[460px]">
      {/* Chat / Tab Header */}
      <div className="bg-neutral-900 border-b-4 border-black p-2 flex items-center justify-between text-white">
        <div role="tablist" aria-label={t('wp_chat_tabs_label')} onKeyDown={handleTabKeyDown} className="flex items-center gap-1.5">
          <button
            type="button"
            id="wp-tab-chat"
            role="tab"
            aria-selected={activeTab === 'chat'}
            aria-controls="wp-panel-chat"
            tabIndex={activeTab === 'chat' ? 0 : -1}
            onClick={() => setActiveTab('chat')}
            className={cn(
              "min-h-[44px] px-3 py-1 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer",
              activeTab === 'chat'
                ? "bg-amber-400 text-black border-2 border-black neo-shadow"
                : "text-neutral-300 hover:text-white"
            )}
          >
            <MessageSquare size={13} />
            <span>{t('watch_party_chat_tab_chat', { count: messages.length })}</span>
          </button>

          <button
            type="button"
            id="wp-tab-participants"
            role="tab"
            aria-selected={activeTab === 'participants'}
            aria-controls="wp-panel-participants"
            tabIndex={activeTab === 'participants' ? 0 : -1}
            onClick={() => setActiveTab('participants')}
            className={cn(
              "min-h-[44px] px-3 py-1 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer",
              activeTab === 'participants'
                ? "bg-amber-400 text-black border-2 border-black neo-shadow"
                : "text-neutral-300 hover:text-white"
            )}
          >
            <Users size={13} />
            <span>{t('watch_party_chat_tab_participants', { count: participants.length })}</span>
          </button>
        </div>

        {/* Share Room Button */}
        <button
          type="button"
          onClick={copyRoomLink}
          aria-label={t('watch_party_chat_copy_link')}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-white/30 text-xs font-bold gap-1 transition-colors cursor-pointer"
          title={t('watch_party_chat_copy_link')}
        >
          {copiedLink ? <Check size={13} className="text-emerald-400" /> : <Share2 size={13} />}
          <span className="hidden sm:inline text-[10px] uppercase font-black">
            {copiedLink ? t('watch_party_chat_copied') : t('watch_party_chat_invite')}
          </span>
        </button>
      </div>

      {/* Content Area */}
      {activeTab === 'chat' ? (
        <div role="tabpanel" id="wp-panel-chat" aria-labelledby="wp-tab-chat" className="flex flex-col flex-1 min-h-0 bg-neutral-50">
          {/* Messages List */}
          <div role="log" aria-live="polite" aria-relevant="additions" className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {/* System welcome notice */}
            <div className="p-2.5 bg-amber-50 border-2 border-amber-300 text-amber-900 text-xs font-bold">
              <span className="font-black uppercase flex items-center gap-1 mb-0.5">
                <Sparkles size={13} className="text-amber-600" />
                {t('watch_party_chat_welcome')}
              </span>
              {t('watch_party_chat_welcome_desc')}
            </div>

            {messages.length === 0 ? (
              <div className="text-center py-10 text-neutral-400">
                <MessageSquare size={28} className="mx-auto mb-2 opacity-40" />
                <p className="font-black text-xs uppercase">
                  {t('watch_party_chat_no_messages')}
                </p>
                <p className="text-[11px] font-bold">
                  {t('watch_party_chat_start_chat')}
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.uid === currentUser.uid;
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex flex-col gap-1 text-xs",
                      isMe ? "items-end" : "items-start"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-black uppercase text-neutral-500">
                      <span>{msg.userName}</span>
                      {msg.isHost && (
                        <span className="bg-amber-400 text-black px-1 border border-black text-[9px] flex items-center gap-0.5">
                          <Crown size={9} /> {t('watch_party_chat_host')}
                        </span>
                      )}
                    </div>

                    <div
                      className={cn(
                        "p-2.5 max-w-[85%] border-2 border-black font-bold break-words",
                        isMe
                          ? "bg-rose-500 text-white shadow-[2px_2px_0px_0px_#000]"
                          : "bg-white text-black shadow-[2px_2px_0px_0px_#000]"
                      )}
                    >
                      {/* Video timestamp tag if present */}
                      {msg.videoTimestamp !== undefined && (
                        <button
                          type="button"
                          onClick={() => onJumpToTime(msg.videoTimestamp!)}
                          aria-label={t('wp_chat_jump_label', { time: formatVideoTime(msg.videoTimestamp) })}
                          className={cn(
                            "inline-flex min-h-[44px] items-center gap-1 text-[9px] font-mono font-black px-1.5 py-0.5 border border-black mb-1 mr-1.5 cursor-pointer uppercase",
                            isMe ? "bg-white text-black hover:bg-neutral-200" : "bg-neutral-900 text-amber-400 hover:bg-black"
                          )}
                          title={t('watch_party_chat_jump_to_time')}
                        >
                          <Clock size={10} />
                          <span>▶ {formatVideoTime(msg.videoTimestamp)}</span>
                        </button>
                      )}
                      <span>{msg.text}</span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Chat Form */}
          <form onSubmit={handleSend} className="p-2.5 bg-white border-t-2 border-black flex flex-col gap-1.5">
            {/* Timestamp Toggle */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setAttachTimestamp(!attachTimestamp)}
                aria-pressed={attachTimestamp}
                disabled={isGuest}
                className={cn(
                  "min-h-[44px] text-[10px] font-black uppercase px-2 py-0.5 border border-black flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
                  attachTimestamp
                    ? "bg-rose-600 text-white shadow-[1px_1px_0px_0px_#000]"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                )}
              >
                <Clock size={11} />
                <span>{t('watch_party_chat_timestamp_label')} ({formatVideoTime(currentVideoTime)})</span>
              </button>

              <span className="text-[9px] text-neutral-400 font-bold uppercase">
                {t('watch_party_chat_room_code')}: {room.roomCode}
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => { setInputText(e.target.value); if (sendError) setSendError(''); }}
                placeholder={t('watch_party_chat_placeholder')}
                aria-label={t('watch_party_chat_placeholder')}
                aria-describedby={isGuest ? 'wp-guest-hint' : sendError ? 'wp-send-error' : undefined}
                disabled={isGuest || isSending}
                maxLength={300}
                className="flex-1 min-h-[44px] px-3 py-2 border-2 border-black font-bold text-xs bg-neutral-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isGuest || isSending}
                aria-label={t('wp_chat_send_label')}
                title={t('wp_chat_send_label')}
                className="min-h-[44px] min-w-[44px] px-3.5 py-2 bg-amber-400 hover:bg-amber-300 disabled:bg-neutral-300 text-black border-2 border-black font-black text-xs uppercase flex items-center justify-center transition-transform active:translate-y-0.5 cursor-pointer shadow-[2px_2px_0px_0px_#000]"
              >
                <Send size={14} />
              </button>
            </div>

            {isGuest && (
              <p id="wp-guest-hint" className="text-[11px] font-bold text-neutral-600">
                {t('wp_chat_guest_cannot_write')}
              </p>
            )}
            {sendError && (
              <p id="wp-send-error" role="alert" className="text-[11px] font-black text-rose-700">
                {sendError}
              </p>
            )}
          </form>
        </div>
      ) : (
        /* Participants Tab */
        <div role="tabpanel" id="wp-panel-participants" aria-labelledby="wp-tab-participants" className="flex-1 p-3 bg-neutral-50 overflow-y-auto space-y-2">
          <div className="text-xs font-black uppercase text-neutral-500">
            {t(hasPresence ? 'fin_wp_presence_title' : 'wp_chat_participants_known_title', { count: participants.length })}
          </div>
          <p className="text-[11px] font-bold text-neutral-500">
            {t(hasPresence ? 'fin_wp_presence_note' : 'wp_chat_participants_note')}
          </p>

          {/* Presence varsa: taze kalp atışı olanlar (host listede ilk).
              Yoksa fallback: oda sahibi + sen + bu odada yazanlar. */}
          {participants.map((part) => {
            const isMe = part.uid === currentUser.uid;
            return (
              <div
                key={part.uid}
                className={cn(
                  "p-2 bg-white border-2 border-black flex items-center justify-between shadow-[2px_2px_0px_0px_#000]",
                  isMe && "border-rose-500 bg-rose-50"
                )}
              >
                <div className="flex items-center gap-2">
                  {part.present && (
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 border border-black" />
                  )}
                  <div className="w-7 h-7 rounded-full bg-neutral-200 border border-black flex items-center justify-center font-bold text-xs">
                    {(part.name || '?').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <span className="font-bold text-xs text-black">
                      {part.name} {isMe && `(${t('watch_party_you')})`}
                    </span>
                    {part.isHost && (
                      <p className="text-[9px] text-amber-700 font-black uppercase flex items-center gap-0.5">
                        <Crown size={9} /> {t('watch_party_chat_room_host')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
