import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  FileText,
  MessageCircle,
  Move,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Shuffle,
  X,
} from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { ConfessionComposer, type ConfessionDraft } from '../components/confessions/ConfessionComposer';
import { ConfessionNoteCard, type NoteLayout } from '../components/confessions/ConfessionNoteCard';
import {
  ConfessionThreadPanel,
  type ConfessionReaction,
} from '../components/confessions/ConfessionThreadPanel';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useMediaQuery } from '../lib/useMediaQuery';
import { cn } from '../lib/utils';
import { formatRelativeTime } from '../lib/relativeTime';
import { feedback } from '../lib/feedback';
import { useToastStore } from '../store/useToastStore';
import {
  CONFESSION_TOPICS,
  CONFESSION_TOPIC_KEY,
  SEED_CONFESSIONS,
  parseConfessionNotes,
  type ConfessionComment,
  type ConfessionNote,
  type ConfessionTopic,
} from '../data/confessions';

const STORAGE_NOTES_KEY = 'anisync_confession_board_v1';
const STORAGE_OFFSETS_KEY = 'anisync_confession_offsets_v1';
const ZERO_OFFSET = { x: 0, y: 0 };

type Offsets = Record<string, { x: number; y: number }>;
type TopicFilter = ConfessionTopic | 'all';

const hash01 = (value: number): number => {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

const loadNotes = (): ConfessionNote[] => {
  if (typeof window === 'undefined') return SEED_CONFESSIONS;
  try {
    const raw = window.localStorage.getItem(STORAGE_NOTES_KEY);
    if (!raw) return SEED_CONFESSIONS;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_CONFESSIONS;
    const valid = parseConfessionNotes(parsed);
    // Boş dizi kullanıcının tüm notları bilinçli olarak kaldırdığı anlamına gelir;
    // dolu ama tamamen bozuk kayıt ise örnek panoya geri düşer.
    if (parsed.length > 0 && valid.length === 0) return SEED_CONFESSIONS;
    return valid;
  } catch {
    return SEED_CONFESSIONS;
  }
};

const loadOffsets = (): Offsets => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_OFFSETS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const next: Offsets = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object') continue;
      const point = value as { x?: unknown; y?: unknown };
      if (typeof point.x === 'number' && typeof point.y === 'number') {
        next[key] = { x: point.x, y: point.y };
      }
    }
    return next;
  } catch {
    return {};
  }
};

const CORK_STYLE: CSSProperties = {
  backgroundColor: '#1b120c',
  backgroundImage:
    'radial-gradient(circle at 1px 1px, rgba(255, 214, 170, 0.1) 1px, transparent 0), radial-gradient(circle at 3px 3px, rgba(0, 0, 0, 0.42) 1px, transparent 0), linear-gradient(120deg, #2a1a10 0%, #1a110b 46%, #25170e 100%)',
  backgroundSize: '9px 9px, 13px 13px, 100% 100%',
};

const CONFESSION_FILTERS: TopicFilter[] = ['all', ...CONFESSION_TOPICS];

const filterKey = (filter: TopicFilter): string =>
  filter === 'all' ? 'confession_filter_all' : CONFESSION_TOPIC_KEY[filter];

export const Confessions = () => {
  const { t, currentLang } = useAppTranslation();
  const { addToast } = useToastStore();
  const isDesktop = useMediaQuery('(min-width: 1280px)');
  const isTablet = useMediaQuery('(min-width: 768px)');
  const boardRef = useRef<HTMLDivElement>(null);

  const [notes, setNotes] = useState<ConfessionNote[]>(loadNotes);
  const [offsets, setOffsets] = useState<Offsets>(loadOffsets);
  const [query, setQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState<TopicFilter>('all');
  const [seedVersion, setSeedVersion] = useState(1);
  const [composerOpen, setComposerOpen] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(() => {
    const id = typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, '');
    return id && notes.some((note) => note.id === id) ? id : null;
  });

  const columns = isDesktop ? 4 : isTablet ? 3 : 2;
  const rowHeight = isDesktop ? 320 : isTablet ? 315 : 300;

  const totalComments = useMemo(
    () => notes.reduce((sum, note) => sum + note.comments.length, 0),
    [notes],
  );

  const filteredNotes = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(currentLang);
    return notes.filter((note) => {
      if (topicFilter !== 'all' && note.topic !== topicFilter) return false;
      if (!needle) return true;
      return (
        note.text.toLocaleLowerCase(currentLang).includes(needle) ||
        note.author.toLocaleLowerCase(currentLang).includes(needle)
      );
    });
  }, [notes, topicFilter, query, currentLang]);

  const layout = useMemo<NoteLayout[]>(() => {
    const cell = 100 / columns;
    return filteredNotes.map((_note, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const h1 = hash01(index * 13.7 + seedVersion * 101.3);
      const h2 = hash01(index * 7.1 + seedVersion * 53.9 + 17);
      const h3 = hash01(index * 3.3 + seedVersion * 29.1 + 71);
      return {
        left: `calc(${(col * cell).toFixed(4)}% + ${(8 + (h1 - 0.5) * 30).toFixed(1)}px)`,
        top: row * rowHeight + (h2 - 0.5) * 50 + (col % 2 === 1 ? 30 : 0),
        width: `calc(${cell.toFixed(4)}% - 26px)`,
        rotate: (h3 - 0.5) * 10,
        zIndex: 2 + Math.floor(hash01(index + seedVersion * 7.7) * 20),
      };
    });
  }, [filteredNotes, columns, rowHeight, seedVersion]);

  const boardHeight = Math.max(560, Math.ceil(filteredNotes.length / columns) * rowHeight + 120);
  const activeNote = notes.find((note) => note.id === activeNoteId) ?? null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_NOTES_KEY, JSON.stringify(notes));
      } catch {
        // Depolama kapalı/limitli olabilir; pano oturum içinde çalışmaya devam eder.
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [notes]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_OFFSETS_KEY, JSON.stringify(offsets));
      } catch {
        // Depolama kapalı/limitli olabilir.
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [offsets]);

  const openComposer = () => {
    feedback('open');
    setComposerOpen(true);
  };

  const closeComposer = () => {
    feedback('close');
    setComposerOpen(false);
  };

  const openNote = (noteId: string) => {
    feedback('open');
    setActiveNoteId(noteId);
  };

  const closeThread = () => {
    feedback('close');
    setActiveNoteId(null);
  };

  const handleComposerSubmit = (draft: ConfessionDraft) => {
    const note: ConfessionNote = {
      id: `conf-${Date.now()}`,
      text: draft.text,
      topic: draft.topic,
      color: draft.color,
      author: t('confession_you'),
      createdAt: new Date().toISOString(),
      hearts: 0,
      gasps: 0,
      same: 0,
      comments: [],
      hot: false,
    };
    setNotes((previous) => [note, ...previous]);
    setTopicFilter('all');
    setQuery('');
    setComposerOpen(false);
    feedback('success');
    addToast(t('confession_posted'), 'success');
    window.requestAnimationFrame(() => {
      boardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleHeart = (noteId: string) => {
    feedback('tap');
    setNotes((previous) =>
      previous.map((note) => (note.id === noteId ? { ...note, hearts: note.hearts + 1 } : note)),
    );
  };

  const handleReaction = (noteId: string, reaction: ConfessionReaction) => {
    feedback('tap');
    setNotes((previous) =>
      previous.map((note) =>
        note.id === noteId ? { ...note, [reaction]: note[reaction] + 1 } : note,
      ),
    );
  };

  const handleAddComment = (noteId: string, text: string) => {
    feedback('confirm');
    const comment: ConfessionComment = {
      id: `comment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author: t('confession_you'),
      text,
      createdAt: new Date().toISOString(),
      likes: 0,
    };
    setNotes((previous) =>
      previous.map((note) =>
        note.id === noteId ? { ...note, comments: [...note.comments, comment] } : note,
      ),
    );
  };

  const handleLikeComment = (noteId: string, commentId: string) => {
    feedback('tap');
    setNotes((previous) =>
      previous.map((note) =>
        note.id === noteId
          ? {
              ...note,
              comments: note.comments.map((comment) =>
                comment.id === commentId ? { ...comment, likes: comment.likes + 1 } : comment,
              ),
            }
          : note,
      ),
    );
  };

  const handleMove = (noteId: string, x: number, y: number) => {
    setOffsets((previous) => ({ ...previous, [noteId]: { x, y } }));
  };

  const handleShare = () => {
    if (!activeNote) return;
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard) {
      addToast(t('confession_share_failed'), 'error');
      return;
    }
    const url = `${window.location.origin}/confessions#${activeNote.id}`;
    void clipboard
      .writeText(url)
      .then(() => {
        feedback('success');
        addToast(t('confession_shared'), 'success');
      })
      .catch(() => addToast(t('confession_share_failed'), 'error'));
  };

  const handleReport = (noteId: string) => {
    feedback('tap');
    setNotes((previous) => previous.filter((note) => note.id !== noteId));
    setActiveNoteId(null);
    addToast(t('confession_reported'), 'info');
  };

  return (
    <div className="min-h-full bg-black text-white">
      <PageMeta
        title={`${t('confession_title')} | AniSync`}
        description={t('confession_subtitle')}
        noindex
      />

      <div className="mx-auto max-w-[1400px]">
        <header className="relative overflow-hidden border-4 border-white bg-neutral-950 p-5 shadow-[6px_6px_0_0_#fff] md:p-8">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-10 select-none font-black leading-none text-white/[0.045]"
            style={{ fontSize: 'clamp(120px, 22vw, 280px)' }}
          >
            ?
          </span>

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-mono text-[9px] font-black uppercase tracking-[0.35em] text-rose-400">
                <span className="h-1.5 w-1.5 bg-rose-500" aria-hidden="true" />
                {t('confession_badge')}
              </p>
              <h1 className="mt-2 text-[clamp(2.6rem,7.5vw,5.5rem)] font-black uppercase leading-[0.85] tracking-tighter">
                {t('confession_title')}
              </h1>
              <p className="mt-4 max-w-2xl text-sm font-bold leading-snug text-neutral-300 md:text-base">
                {t('confession_subtitle')}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <StatChip
                  icon={<FileText size={13} strokeWidth={2.75} />}
                  value={notes.length}
                  label={t('confession_notes_label')}
                />
                <StatChip
                  icon={<MessageCircle size={13} strokeWidth={2.75} />}
                  value={totalComments}
                  label={t('confession_comments_label')}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={openComposer}
              className="group relative w-full shrink-0 rotate-1 border-4 border-black bg-[#fde68a] p-4 text-left text-black shadow-[6px_6px_0_0_#fff] transition-all duration-200 hover:-translate-y-1 hover:rotate-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-600 sm:max-w-[280px]"
            >
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-2 border border-black/10 bg-white/60"
              />
              <span className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-black bg-black text-white transition-transform group-hover:rotate-90">
                  <Plus size={22} strokeWidth={3} />
                </span>
                <span className="min-w-0">
                  <span className="block font-mono text-[8px] font-black uppercase tracking-[0.2em] opacity-55">
                    {t('confession_badge')}
                  </span>
                  <span className="block text-lg font-black uppercase leading-none tracking-tight">
                    {t('confession_new')}
                  </span>
                </span>
              </span>
            </button>
          </div>
        </header>

        <div className="mt-4 border-2 border-white/20 bg-black/70 p-3">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={16}
                  strokeWidth={2.75}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('confession_search')}
                  aria-label={t('confession_search')}
                  className="w-full border-2 border-white/25 bg-black py-2.5 pl-9 pr-11 text-sm font-bold text-white outline-none transition-colors placeholder:text-neutral-500 focus:border-rose-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      feedback('tap');
                      setQuery('');
                    }}
                    aria-label={t('confession_close')}
                    className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-neutral-400 transition-colors hover:text-white"
                  >
                    <X size={14} strokeWidth={3} />
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    feedback('tap');
                    setSeedVersion((value) => value + 1);
                  }}
                  title={t('confession_shuffle')}
                  aria-label={t('confession_shuffle')}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 border-2 border-white/25 px-3 text-[9px] font-black uppercase tracking-widest text-neutral-300 transition-colors hover:border-white hover:bg-white hover:text-black sm:flex-none"
                >
                  <Shuffle size={15} strokeWidth={2.75} aria-hidden="true" />
                  <span className="hidden sm:inline">{t('confession_shuffle')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    feedback('tap');
                    setOffsets({});
                  }}
                  title={t('confession_reset')}
                  aria-label={t('confession_reset')}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 border-2 border-white/25 px-3 text-[9px] font-black uppercase tracking-widest text-neutral-300 transition-colors hover:border-white hover:bg-white hover:text-black sm:flex-none"
                >
                  <RotateCcw size={15} strokeWidth={2.75} aria-hidden="true" />
                  <span className="hidden sm:inline">{t('confession_reset')}</span>
                </button>
              </div>
            </div>

            <div className="hide-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {CONFESSION_FILTERS.map((filter) => {
                const active = filter === topicFilter;
                return (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      feedback('tap');
                      setTopicFilter(filter);
                    }}
                    className={cn(
                      'min-h-[44px] min-w-[44px] shrink-0 border-2 px-3 text-[9px] font-black uppercase tracking-widest transition-colors',
                      active
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-white/20 text-neutral-400 hover:border-white hover:text-white',
                    )}
                  >
                    {t(filterKey(filter))}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="mt-3 flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wide text-neutral-500">
          <Move size={12} strokeWidth={2.75} aria-hidden="true" />
          {t('confession_board_hint')}
        </p>

        <div
          ref={boardRef}
          role="region"
          aria-label={t('confession_title')}
          className="relative mt-2 overflow-hidden border-[10px] border-[#3d2717] shadow-[0_24px_70px_rgba(0,0,0,0.6),inset_0_0_90px_rgba(0,0,0,0.75)]"
          style={{ ...CORK_STYLE, height: boardHeight }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 border-2 border-black/40"
          />
          {['left-3 top-3', 'right-3 top-3', 'left-3 bottom-3', 'right-3 bottom-3'].map((position) => (
            <span
              key={position}
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute z-0 h-3 w-3 rounded-full border border-black bg-[#8a5a34] shadow-[inset_0_1px_1px_rgba(255,255,255,0.35)]',
                position,
              )}
            />
          ))}

          {filteredNotes.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center p-5">
              <div className="w-full max-w-md rotate-1 border-4 border-black bg-[#fde68a] p-5 text-black shadow-[8px_8px_0_rgba(0,0,0,0.5)] sm:p-7">
                <p className="font-mono text-[9px] font-black uppercase tracking-[0.25em] opacity-55">
                  {t('confession_badge')}
                </p>
                <h2 className="mt-2 text-2xl font-black uppercase leading-none tracking-tighter sm:text-3xl">
                  {t('confession_empty_title')}
                </h2>
                <p className="mt-2 text-[12px] font-bold leading-snug opacity-70">
                  {t('confession_empty_desc')}
                </p>
                <button
                  type="button"
                  onClick={openComposer}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 border-2 border-black bg-black px-4 text-[9px] font-black uppercase tracking-widest text-white transition-transform hover:-translate-y-0.5"
                >
                  <Plus size={14} strokeWidth={3} aria-hidden="true" />
                  {t('confession_empty_cta')}
                </button>
              </div>
            </div>
          ) : (
            filteredNotes.map((note, index) => {
              const noteLayout = layout[index];
              if (!noteLayout) return null;
              return (
                <ConfessionNoteCard
                  key={note.id}
                  note={note}
                  index={index}
                  layout={noteLayout}
                  offset={offsets[note.id] ?? ZERO_OFFSET}
                  topicLabel={t(CONFESSION_TOPIC_KEY[note.topic])}
                  timeLabel={formatRelativeTime(note.createdAt, currentLang)}
                  hotLabel={t('confession_hot')}
                  demoLabel={t('confession_demo_label')}
                  openLabel={t('confession_open')}
                  heartLabel={t('confession_heart')}
                  onOpen={openNote}
                  onHeart={handleHeart}
                  onMove={handleMove}
                />
              );
            })
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 border-l-4 border-rose-600 bg-rose-950/20 px-3 py-2.5">
          <ShieldAlert size={15} strokeWidth={2.75} className="mt-0.5 shrink-0 text-rose-400" aria-hidden="true" />
          <p className="text-[10px] font-bold leading-snug text-neutral-400">{t('confession_rules')}</p>
        </div>
      </div>

      <AnimatePresence>
        {composerOpen && (
          <ConfessionComposer
            key="confession-composer"
            onClose={closeComposer}
            onSubmit={handleComposerSubmit}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeNote && (
          <ConfessionThreadPanel
            key={activeNote.id}
            note={activeNote}
            onClose={closeThread}
            onReact={handleReaction}
            onLikeComment={handleLikeComment}
            onAddComment={handleAddComment}
            onReport={() => handleReport(activeNote.id)}
            onShare={handleShare}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

function StatChip({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: number;
  label: string;
}) {
  return (
    <span
      title={label}
      aria-label={`${value} ${label}`}
      className="inline-flex items-center gap-1.5 border border-white/20 bg-black/60 px-2.5 py-1.5 font-mono text-[10px] font-black uppercase tracking-wider text-neutral-300"
    >
      <span className="text-white" aria-hidden="true">
        {icon}
      </span>
      <span aria-hidden="true">{value}</span>
      <span aria-hidden="true" className="hidden text-[8px] text-neutral-500 sm:inline">
        {label}
      </span>
    </span>
  );
}
