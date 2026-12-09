import { Haptics, ImpactStyle } from '@capacitor/haptics';
import {
  playModalClose,
  playModalOpen,
  playReminderChime,
  playSoftConfirm,
  playToggleOn,
  playUiTap,
} from './gentleAudio';
import { currentSfxLevel, useSoundStore } from '../store/useSoundStore';

export type FeedbackKind =
  | 'open'
  | 'close'
  | 'toggleOn'
  | 'toggleOff'
  | 'reminderOn'
  | 'reminderOff'
  | 'preview'
  | 'success'
  | 'confirm'
  | 'tap';

const canVibrate = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const vibratePattern = (pattern: number | number[]): void => {
  // Capacitor Haptics (native); fire-and-forget, no-op on unsupported web.
  void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {
    if (canVibrate()) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // unsupported / blocked
      }
    }
  });
};

const HAPTIC: Record<FeedbackKind, number | number[]> = {
  open: 12,
  close: 8,
  toggleOn: [8, 30, 10],
  toggleOff: 8,
  reminderOn: [8, 30, 12],
  reminderOff: 8,
  preview: [10, 40, 14],
  success: [8, 25, 10],
  confirm: 10,
  tap: 6,
};

/**
 * Combined feedback for a real user gesture: haptic + (optional) sound + visual
 * pulse hook (caller applies `data-fb` / CSS class). Sound respects the global
 * SFX preference; the `toggleOn` case also plays when it is the action that
 * enables sound so the user gets an audible confirmation.
 */
export function feedback(
  kind: FeedbackKind,
  options?: { forceSound?: boolean; sound?: boolean },
): void {
  // Haptic is independent of sound preference (tactile != audio).
  vibratePattern(HAPTIC[kind]);

  if (options?.sound === false) return;

  const level = currentSfxLevel();
  const soundOn = level > 0 || options?.forceSound === true;
  if (!soundOn) {
    // Special case: enabling sound from an off state — play the confirmation
    // after the store flips. Callers should pass forceSound when appropriate;
    // otherwise we stay silent.
    return;
  }

  switch (kind) {
    case 'open':
      playModalOpen();
      break;
    case 'close':
      playModalClose();
      break;
    case 'toggleOn':
      playToggleOn();
      break;
    case 'toggleOff':
      // intentional silence (user is muting)
      break;
    case 'reminderOn':
      playSoftConfirm();
      break;
    case 'reminderOff':
      playUiTap();
      break;
    case 'preview':
      playReminderChime();
      break;
    case 'success':
      playSoftConfirm();
      break;
    case 'confirm':
      playSoftConfirm();
      break;
    case 'tap':
      playUiTap();
      break;
    default:
      playUiTap();
  }
}

/**
 * Toggle the global SFX setting with appropriate feedback.
 * When turning ON, plays an audible confirmation even though the previous
 * state was muted. When turning OFF, gives haptic-only confirmation.
 */
export function toggleSoundWithFeedback(): void {
  const store = useSoundStore.getState();
  const next = !store.enabled;
  store.setEnabled(next);
  feedback(next ? 'toggleOn' : 'toggleOff', { forceSound: next });
}
