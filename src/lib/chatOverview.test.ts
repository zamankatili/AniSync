import { describe, expect, it } from 'vitest';
import {
  buildOverviewFromSummaries,
  buildRoomOverview,
  lastVisitStorageKey,
  markRoomReadTotal,
  markRoomVisited,
  readAllRoomReadStates,
  readLastVisit,
  readLastVisits,
  readRoomReadState,
  recordOwnRoomSend,
  roomReadStorageKey,
  unreadFromSummary,
  type ChatRoomSummaryData,
  type ChatStorageLike,
} from './chatOverview';
import type { ChatMessage } from './chatTypes';

const memoryStorage = (initial: Record<string, string> = {}) => {
  const map: Record<string, string> = { ...initial };
  const storage: ChatStorageLike = {
    getItem: (key) => (key in map ? map[key] : null),
    setItem: (key, value) => {
      map[key] = value;
    },
  };
  return { storage, map };
};

const message = (
  id: string,
  roomId: string,
  uid: string,
  createdAt: Date,
  extra: Partial<ChatMessage> = {},
): ChatMessage => ({
  id,
  roomId,
  uid,
  name: uid,
  avatar: '',
  text: id,
  createdAt,
  ...extra,
});

describe('buildRoomOverview', () => {
  it('collects the newest message and unread count per room', () => {
    const overview = buildRoomOverview(
      [
        message('a1', 'genel', 'u2', new Date(2026, 0, 10, 12, 0)),
        message('a2', 'genel', 'u2', new Date(2026, 0, 10, 12, 5)),
        message('b1', 'muzik', 'u3', new Date(2026, 0, 10, 12, 3)),
      ],
      { genel: new Date(2026, 0, 10, 12, 1).getTime(), muzik: 0 },
      'u1',
    );

    expect(overview.genel.last?.id).toBe('a2');
    expect(overview.genel.unread).toBe(1);
    expect(overview.muzik.unread).toBe(1);
    expect(overview.muzik.last?.id).toBe('b1');
  });

  it('does not count the user own messages as unread', () => {
    const overview = buildRoomOverview(
      [message('mine', 'genel', 'u1', new Date(2026, 0, 10, 12, 0))],
      {},
      'u1',
    );
    expect(overview.genel.unread).toBe(0);
  });

  it('ignores local guest messages and invalid timestamps', () => {
    const overview = buildRoomOverview(
      [
        message('local', 'genel', 'anon', new Date(2026, 0, 10, 12, 0), { isLocal: true }),
        message('broken', 'genel', 'u2', null as unknown as Date),
      ],
      {},
      'u1',
    );
    expect(overview.genel).toBeUndefined();
  });

  it('falls back to the general room when roomId is missing', () => {
    const overview = buildRoomOverview(
      [message('a', '', 'u2', new Date(2026, 0, 10, 12, 0), { roomId: undefined })],
      {},
      'u1',
    );
    expect(overview.genel.last?.id).toBe('a');
  });
});

describe('last visit storage', () => {
  it('marks a room visited and returns the previous stamp', () => {
    const { storage, map } = memoryStorage({ [lastVisitStorageKey('genel')]: '1000' });
    const previous = markRoomVisited('genel', 2000, storage);
    expect(previous).toBe(1000);
    expect(map[lastVisitStorageKey('genel')]).toBe('2000');
  });

  it('returns zero for invalid stored values', () => {
    const { storage } = memoryStorage({ [lastVisitStorageKey('genel')]: 'nope' });
    expect(readLastVisit('genel', storage)).toBe(0);
  });

  it('reads stamps for several rooms', () => {
    const { storage } = memoryStorage({
      [lastVisitStorageKey('a')]: '10',
      [lastVisitStorageKey('b')]: '20',
    });
    expect(readLastVisits(['a', 'b', 'c'], storage)).toEqual({ a: 10, b: 20, c: 0 });
  });

  it('survives a storage that throws', () => {
    const storage: ChatStorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readLastVisit('genel', storage)).toBe(0);
    expect(markRoomVisited('genel', 1, storage)).toBe(0);
  });
});

describe('room read totals (özet sayaçları)', () => {
  it('marks read total and resets own-since-read', () => {
    const { storage, map } = memoryStorage({
      [roomReadStorageKey('genel')]: JSON.stringify({ readTotal: 3, ownSinceRead: 2 }),
    });
    const state = markRoomReadTotal('genel', 10, storage);
    expect(state).toEqual({ readTotal: 10, ownSinceRead: 0 });
    expect(JSON.parse(map[roomReadStorageKey('genel')])).toEqual({ readTotal: 10, ownSinceRead: 0 });
  });

  it('records own sends without touching readTotal', () => {
    const { storage } = memoryStorage({
      [roomReadStorageKey('genel')]: JSON.stringify({ readTotal: 5, ownSinceRead: 1 }),
    });
    expect(recordOwnRoomSend('genel', storage)).toEqual({ readTotal: 5, ownSinceRead: 2 });
    expect(readRoomReadState('genel', storage)).toEqual({ readTotal: 5, ownSinceRead: 2 });
  });

  it('returns zeros for missing or corrupt stored state', () => {
    const { storage } = memoryStorage({ [roomReadStorageKey('x')]: 'bozuk{' });
    expect(readRoomReadState('x', storage)).toEqual({ readTotal: 0, ownSinceRead: 0 });
    expect(readRoomReadState('yok', storage)).toEqual({ readTotal: 0, ownSinceRead: 0 });
    expect(readAllRoomReadStates(['x'], storage).x).toEqual({ readTotal: 0, ownSinceRead: 0 });
  });

  it('computes unread as total − read − own, never negative', () => {
    expect(unreadFromSummary({ messageCount: 10 }, { readTotal: 7, ownSinceRead: 1 })).toBe(2);
    expect(unreadFromSummary({ messageCount: 3 }, { readTotal: 9, ownSinceRead: 4 })).toBe(0);
    expect(unreadFromSummary({ messageCount: 4 }, undefined)).toBe(4);
  });

  it('builds overview previews from summaries', () => {
    const summaries: ChatRoomSummaryData[] = [
      {
        roomId: 'genel',
        lastMessageId: 'm9',
        lastText: 'son mesaj',
        lastUid: 'u2',
        lastName: 'İki',
        lastAvatar: '',
        lastMessageAt: new Date(2026, 0, 10, 12, 0),
        messageCount: 12,
      },
      {
        roomId: 'muzik',
        lastMessageId: 'm3',
        lastText: 'kendi mesajım',
        lastUid: 'u1',
        lastName: 'Ben',
        lastAvatar: '',
        lastMessageAt: new Date(2026, 0, 10, 11, 0),
        messageCount: 5,
      },
    ];
    const overview = buildOverviewFromSummaries(
      summaries,
      {
        genel: { readTotal: 10, ownSinceRead: 0 },
        muzik: { readTotal: 4, ownSinceRead: 1 },
      },
      'u1',
    );
    expect(overview.genel.last?.id).toBe('m9');
    expect(overview.genel.last?.text).toBe('son mesaj');
    expect(overview.genel.unread).toBe(2);
    expect(overview.muzik.unread).toBe(0);
    expect(overview.muzik.lastAt).toBe(new Date(2026, 0, 10, 11, 0).getTime());
  });
});
