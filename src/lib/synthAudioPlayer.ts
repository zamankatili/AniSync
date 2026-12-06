/**
 * Music Quiz synth durdurma yardımcısı.
 * (Eski yedek melodi çalma fonksiyonu hiç çağrılmadığı için ölü kod olarak silindi;
 *  quiz artık yalnız gerçek ses dosyalarını çalıyor, hata yolunda sessiz devam ediyor.)
 */

let activeOscillators: OscillatorNode[] = [];
let synthTimeout: ReturnType<typeof setTimeout> | null = null;

export const stopSynthMelody = (): void => {
  if (synthTimeout) {
    clearTimeout(synthTimeout);
    synthTimeout = null;
  }
  activeOscillators.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Ignore already stopped
    }
  });
  activeOscillators = [];
};
