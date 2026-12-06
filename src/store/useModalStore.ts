import { create } from 'zustand';

/**
 * Modal orkestrasyon kaydı: hangi modalların açık olduğunu tek stack'te tutar.
 * Render kararı bileşenlerin kendisinde kalır; bu store yalnız koordinasyon
 * içindir (Ctrl+K guard'ı, günlük modal kuyruğu, Engagement ertelemesi).
 * Eski store'lar (HowItWorks/Reminder/ErrorConsole) façade ile senkronlanır.
 */
export type ModalId =
  | 'auth'
  | 'howItWorks'
  | 'dailyPoll'
  | 'dailyChallenge'
  | 'taste'
  | 'airingSchedule'
  | 'globalSearch'
  | 'errorConsole'
  | 'report'
  | 'createWatchParty'
  | 'globalChat'
  | 'mobileMoreNav'
  | 'roomQueue'
  | 'adminConfirm'
  | 'weeklyResetConfirm'
  | 'communityPulseCreate'
  | 'badgeDetail';

interface ModalState {
  stack: ModalId[];
  pendingDaily: ModalId | null;
  open: (id: ModalId) => void;
  close: (id?: ModalId) => void;
  requestDaily: (id: ModalId) => void;
  setPendingDaily: (id: ModalId | null) => void;
  isOpen: (id: ModalId) => boolean;
  top: () => ModalId | undefined;
}

export const useModalStore = create<ModalState>((set, get) => ({
  stack: [],
  pendingDaily: null,
  open: (id) =>
    set((s) => ({ stack: [...s.stack.filter((x) => x !== id), id] })),
  close: (id) =>
    set((s) => {
      const target = id ?? s.stack[s.stack.length - 1];
      if (!target) return s;
      return { stack: s.stack.filter((x) => x !== target) };
    }),
  requestDaily: (id) => {
    const s = get();
    if (s.stack.length === 0) s.open(id);
    else set({ pendingDaily: id });
  },
  setPendingDaily: (id) => set({ pendingDaily: id }),
  isOpen: (id) => get().stack.includes(id),
  top: () => get().stack[get().stack.length - 1],
}));
