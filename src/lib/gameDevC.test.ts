import { describe, expect, it } from 'vitest';
import {
  buildAdventureShareText,
  countLifeDecisions,
  pollResultLeader,
  readGuestPollVote,
  streakMilestone,
  toggleGenreSelection,
} from './gameDevC';

describe('toggleGenreSelection (Taste tür tavanı)', () => {
  it('tavan doluyken yeni türü engeller ve listeyi değiştirmez', () => {
    const selected = ['Action', 'Fantasy', 'Comedy', 'Mystery'];
    const result = toggleGenreSelection(selected, 'Romance');
    expect(result.blocked).toBe('max');
    expect(result.next).toEqual(selected);
  });

  it('tavan doluyken bile seçili türün kaldırılmasını engellemez', () => {
    const result = toggleGenreSelection(['Action', 'Fantasy', 'Comedy', 'Mystery'], 'Comedy');
    expect(result.blocked).toBeNull();
    expect(result.next).toEqual(['Action', 'Fantasy', 'Mystery']);
  });

  it('son kalan tür kaldırılamaz (en az 1)', () => {
    const result = toggleGenreSelection(['Action'], 'Action');
    expect(result.blocked).toBe('min');
    expect(result.next).toEqual(['Action']);
  });

  it('tavan altında ekleme ve kaldırma çalışır', () => {
    expect(toggleGenreSelection(['Action'], 'Fantasy').next).toEqual(['Action', 'Fantasy']);
    expect(toggleGenreSelection(['Action', 'Fantasy'], 'Action').next).toEqual(['Fantasy']);
  });
});

describe('pollResultLeader (anket sonuç özeti)', () => {
  const options = [
    { id: 'a', label: 'Alpha' },
    { id: 'b', label: 'Beta' },
    { id: 'c', label: 'Gamma' },
  ];

  it('oy yoksa null döner (sahte sonuç gösterilmez)', () => {
    expect(pollResultLeader(options, {}, 'a')).toBeNull();
    expect(pollResultLeader([], { a: 3 }, 'a')).toBeNull();
  });

  it('lideri, yüzdesini ve kullanıcının payını hesaplar', () => {
    const result = pollResultLeader(options, { a: 2, b: 6, c: 2 }, 'a');
    expect(result).toEqual({
      total: 10,
      leaderId: 'b',
      leaderLabel: 'Beta',
      leaderVotes: 6,
      leaderPercent: 60,
      selectedPercent: 20,
      selectedIsLeader: false,
    });
  });

  it('kullanıcının seçimi liderken bunu işaretler; eşitlikte ilk seçenek kazanır', () => {
    expect(pollResultLeader(options, { a: 5, b: 5 }, 'a')?.selectedIsLeader).toBe(true);
    expect(pollResultLeader(options, { a: 5, b: 5 }, 'b')?.leaderId).toBe('a');
    expect(pollResultLeader(options, { a: 1 }, null)?.selectedPercent).toBeNull();
  });
});

describe('countLifeDecisions (LifeSim özeti)', () => {
  const events = [
    { id: 'e1', choices: [{ id: 'x' }, { id: 'y' }] },
    { id: 'e2' },
    { id: 'e3', choices: [{ id: 'p' }] },
    { id: 'e4', choices: [] },
  ];

  it('yalnızca seçimli olayları sayar, geçersiz seçimleri karar saymaz', () => {
    expect(countLifeDecisions(events, { e1: 'x', e3: 'yok-boyle' })).toEqual({ made: 1, total: 2 });
    expect(countLifeDecisions(events, {})).toEqual({ made: 0, total: 2 });
    expect(countLifeDecisions([], { e1: 'x' })).toEqual({ made: 0, total: 0 });
  });
});

describe('buildAdventureShareText (TextAdventure dökümü)', () => {
  it('başlık + satırlar + alt bilgiyi birleştirir, boş satırları atar', () => {
    const text = buildAdventureShareText(
      [
        { kind: 'command', text: '> git doğu' },
        { kind: 'room', text: 'KULÜP' },
        { kind: 'text', text: '  ' },
        { kind: 'text', text: 'Masa tozlu.' },
      ],
      'Kayıp Bölüm — Oda: Kulüp',
      'İlerleme %40 · 12 hamle',
    );
    expect(text).toBe('Kayıp Bölüm — Oda: Kulüp\n> git doğu\nKULÜP\nMasa tozlu.\nİlerleme %40 · 12 hamle');
  });

  it('başlık/alt bilgi boşsa yarım metin üretmez', () => {
    expect(buildAdventureShareText([{ kind: 'text', text: 'Merhaba' }], '', '')).toBe('Merhaba');
  });
});

describe('streakMilestone (seri kilometre taşı)', () => {
  it('döngü gününü ve kalan günü hesaplar', () => {
    expect(streakMilestone(0)).toEqual({ cycleDay: 0, remaining: 0, milestoneReached: false });
    expect(streakMilestone(3)).toEqual({ cycleDay: 3, remaining: 4, milestoneReached: false });
    expect(streakMilestone(6)).toEqual({ cycleDay: 6, remaining: 1, milestoneReached: false });
  });

  it('7 katında ulaşıldığını işaretler; bozuk girdileri güvenle ele alır', () => {
    expect(streakMilestone(7)).toEqual({ cycleDay: 0, remaining: 0, milestoneReached: true });
    expect(streakMilestone(14).milestoneReached).toBe(true);
    expect(streakMilestone(-5).milestoneReached).toBe(false);
    expect(streakMilestone(Number.NaN).remaining).toBe(0);
  });
});

describe('readGuestPollVote (misafir anket oyu tarih tutarlılığı)', () => {
  const today = '20.12.2026';

  it('bugün verilen geçerli oyu döner (metin veya sayısal seçenek kimliği)', () => {
    expect(readGuestPollVote(JSON.stringify({ optionId: 'a', date: today }), today)).toEqual({ optionId: 'a' });
    expect(readGuestPollVote(JSON.stringify({ optionId: 2, date: today }), today)).toEqual({ optionId: '2' });
  });

  it('dünkü veya tarihsiz kaydı yok sayar (aynı anket gün aşırı yeniden oylanabilir)', () => {
    expect(readGuestPollVote(JSON.stringify({ optionId: 'a', date: '19.12.2026' }), today)).toBeNull();
    expect(readGuestPollVote(JSON.stringify({ optionId: 'a' }), today)).toBeNull();
    expect(readGuestPollVote(null, today)).toBeNull();
  });

  it('bozuk JSON ve eksik seçeneği çökmeden yok sayar', () => {
    expect(readGuestPollVote('{bozuk', today)).toBeNull();
    expect(readGuestPollVote(JSON.stringify({ date: today }), today)).toBeNull();
    expect(readGuestPollVote(JSON.stringify({ optionId: '', date: today }), today)).toBeNull();
  });
});
