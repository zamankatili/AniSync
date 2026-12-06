import { create } from 'zustand';
import { useModalStore } from './useModalStore';

const SEEN_KEY = 'anisync_how_it_works_seen_v1';

const readSeen = (): boolean => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

interface HowItWorksState {
  isOpen: boolean;
  hasSeen: boolean;
  open: () => void;
  close: () => void;
  markSeen: () => void;
  maybeAutoOpen: () => void;
}

export const useHowItWorksStore = create<HowItWorksState>((set, get) => ({
  isOpen: false,
  hasSeen: readSeen(),
  open: () => {
    set({ isOpen: true });
    useModalStore.getState().open('howItWorks');
  },
  close: () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    set({ isOpen: false, hasSeen: true });
    useModalStore.getState().close('howItWorks');
  },
  markSeen: () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    set({ hasSeen: true });
  },
  maybeAutoOpen: () => {
    if (get().hasSeen || get().isOpen) return;
    set({ isOpen: true });
    useModalStore.getState().open('howItWorks');
  },
}));
