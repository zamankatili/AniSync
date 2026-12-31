/**
 * Anlık Firestore `config/app` dokümanını okuyan hook.
 * - 60 sn localStorage cache (ağ yokken açılışta uygulanır)
 * - Firestore'dan realtime onSnapshot ile güncellenir
 * - Okuma başarısızsa varsayılanlarla devam eder (bakım modu false)
 * - Bakım modu için bakımcı/admin geçişi (claims veya env e-postası) dışarıda yapılır
 *
 * P-11: abonelik modül düzeyinde paylaşılır (`useSyncExternalStore`). Birden
 * fazla bileşen (`AnnouncementBanner`, `MaintenanceGate`, `GlobalChat`,
 * `AdminPage`) aynı `config/app` dokümanı için tek onSnapshot kurar; ilk
 * abone başlatır, son abone ayrılınca dinleyici kapanır.
 */
import { useSyncExternalStore } from 'react';
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { db } from '../firebase';
import {
  DEFAULT_REMOTE_CONFIG,
  loadCachedRemoteConfig,
  saveCachedRemoteConfig,
  type RemoteConfig,
} from '../lib/adminConfig';

export interface RemoteConfigState {
  config: RemoteConfig;
  loaded: boolean;
  error: Error | null;
}

type Listener = () => void;

let state: RemoteConfigState = {
  config: loadCachedRemoteConfig() ?? DEFAULT_REMOTE_CONFIG,
  loaded: false,
  error: null,
};

const listeners = new Set<Listener>();
let unsubscribeSnapshot: Unsubscribe | null = null;

function emit(next: RemoteConfigState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function startSubscription() {
  if (unsubscribeSnapshot) return;
  const ref = doc(db, 'config', 'app');
  unsubscribeSnapshot = onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        saveCachedRemoteConfig(DEFAULT_REMOTE_CONFIG);
        emit({ config: DEFAULT_REMOTE_CONFIG, loaded: true, error: null });
        return;
      }
      const data = snapshot.data() as Partial<RemoteConfig>;
      const merged: RemoteConfig = {
        ...DEFAULT_REMOTE_CONFIG,
        ...data,
        featureFlags: { ...DEFAULT_REMOTE_CONFIG.featureFlags, ...(data.featureFlags ?? {}) },
        limits: data.limits,
      };
      saveCachedRemoteConfig(merged);
      emit({ config: merged, loaded: true, error: null });
    },
    (err) => {
      console.warn('[useRemoteConfig] could not read config/app:', err);
      // Güvensiz hatada bile uygulamayı kilitleme.
      emit({ ...state, error: err as Error, loaded: true });
    },
  );
}

function stopSubscription() {
  unsubscribeSnapshot?.();
  unsubscribeSnapshot = null;
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (listeners.size === 1) startSubscription();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopSubscription();
  };
}

function getSnapshot(): RemoteConfigState {
  return state;
}

function getServerSnapshot(): RemoteConfigState {
  return {
    config: DEFAULT_REMOTE_CONFIG,
    loaded: false,
    error: null,
  };
}

export function useRemoteConfig(): RemoteConfigState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Testler için: paylaşılan abonelik durumunu sıfırlar. */
export function resetRemoteConfigStoreForTests(): void {
  stopSubscription();
  listeners.clear();
  state = { config: DEFAULT_REMOTE_CONFIG, loaded: false, error: null };
}
