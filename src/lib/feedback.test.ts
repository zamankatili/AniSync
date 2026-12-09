import { beforeEach, describe, expect, it, vi } from 'vitest';

const hapticsImpact = vi.fn();
const playModalOpen = vi.fn();
const playModalClose = vi.fn();
const playToggleOn = vi.fn();
const playSoftConfirm = vi.fn();
const playUiTap = vi.fn();
const playReminderChime = vi.fn();

let soundEnabled = false;
let soundVolume = 0.5;

vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: (...args: unknown[]) => hapticsImpact(...args) },
  ImpactStyle: { Light: 'LIGHT' },
}));

vi.mock('./gentleAudio', () => ({
  playModalOpen: (...args: unknown[]) => playModalOpen(...args),
  playModalClose: (...args: unknown[]) => playModalClose(...args),
  playToggleOn: (...args: unknown[]) => playToggleOn(...args),
  playSoftConfirm: (...args: unknown[]) => playSoftConfirm(...args),
  playUiTap: (...args: unknown[]) => playUiTap(...args),
  playReminderChime: (...args: unknown[]) => playReminderChime(...args),
}));

vi.mock('../store/useSoundStore', () => ({
  useSoundStore: {
    getState: () => ({
      enabled: soundEnabled,
      volume: soundVolume,
      setEnabled: (v: boolean) => {
        soundEnabled = v;
      },
    }),
  },
  currentSfxLevel: () => (soundEnabled ? soundVolume : 0),
}));

import { feedback, toggleSoundWithFeedback } from './feedback';

describe('feedback', () => {
  beforeEach(() => {
    soundEnabled = false;
    soundVolume = 0.5;
    hapticsImpact.mockReset();
    hapticsImpact.mockResolvedValue(undefined);
    playModalOpen.mockReset();
    playModalClose.mockReset();
    playToggleOn.mockReset();
    playSoftConfirm.mockReset();
    playUiTap.mockReset();
    playReminderChime.mockReset();
    // clean navigator.vibrate between tests
    Object.defineProperty(navigator, 'vibrate', {
      value: undefined,
      configurable: true,
      writable: true,
    });
  });

  it('plays no sound when SFX is off, but still attempts haptic', () => {
    feedback('open');
    expect(playModalOpen).not.toHaveBeenCalled();
    expect(hapticsImpact).toHaveBeenCalledTimes(1);
  });

  it('plays the matching motif when SFX is on', () => {
    soundEnabled = true;
    feedback('open');
    feedback('close');
    feedback('reminderOn');
    expect(playModalOpen).toHaveBeenCalledTimes(1);
    expect(playModalClose).toHaveBeenCalledTimes(1);
    expect(playSoftConfirm).toHaveBeenCalledTimes(1);
  });

  it('forceSound plays confirmation even when SFX was off (toggle-on case)', () => {
    soundEnabled = false;
    feedback('toggleOn', { forceSound: true });
    expect(playToggleOn).toHaveBeenCalledTimes(1);
  });

  it('toggleOff never plays sound (muting should be silent)', () => {
    soundEnabled = true;
    feedback('toggleOff');
    expect(playToggleOn).not.toHaveBeenCalled();
    expect(playModalClose).not.toHaveBeenCalled();
    expect(playUiTap).not.toHaveBeenCalled();
    expect(hapticsImpact).toHaveBeenCalledTimes(1);
  });

  it('sound:false suppresses audio but keeps haptic (e.g. avoid double chime)', () => {
    soundEnabled = true;
    feedback('preview', { sound: false });
    expect(playReminderChime).not.toHaveBeenCalled();
    expect(hapticsImpact).toHaveBeenCalledTimes(1);
  });

  it('falls back to navigator.vibrate when Capacitor haptics reject', async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrate,
      configurable: true,
      writable: true,
    });
    hapticsImpact.mockRejectedValueOnce(new Error('not available'));

    feedback('tap');
    // let the rejection handler run
    await Promise.resolve();
    await Promise.resolve();

    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('is a no-op (no throw) when neither haptics nor vibrate exist', async () => {
    hapticsImpact.mockRejectedValueOnce(new Error('not available'));
    expect(() => feedback('success')).not.toThrow();
    await Promise.resolve();
  });
});

describe('toggleSoundWithFeedback', () => {
  beforeEach(() => {
    soundEnabled = false;
    soundVolume = 0.5;
    hapticsImpact.mockReset();
    hapticsImpact.mockResolvedValue(undefined);
    playToggleOn.mockReset();
  });

  it('turning on enables sound and plays audible confirmation', () => {
    toggleSoundWithFeedback();
    expect(soundEnabled).toBe(true);
    expect(playToggleOn).toHaveBeenCalledTimes(1);
  });

  it('turning off disables sound and does not play toggle-on sound', () => {
    soundEnabled = true;
    toggleSoundWithFeedback();
    expect(soundEnabled).toBe(false);
    expect(playToggleOn).not.toHaveBeenCalled();
  });
});
