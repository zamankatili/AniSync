// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// ReportButton gerçek modülü firebase/AppStore zincirini çeker; bileşen
// katmanı smoke testi için yer tutucuyla izole edilir (AuthModal.test deseni).
vi.mock('../ReportButton', () => ({
  ReportButton: () => <button type="button" aria-label="report-mock" />,
}));

vi.mock('../../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string, opts?: { count?: number; defaultValue?: string }) =>
      opts?.count !== undefined ? `${key}:${opts.count}` : (opts?.defaultValue ?? key),
    i18n: { language: 'en' },
    currentLang: 'en',
  }),
}));

import { ChatMessageList } from './ChatMessageList';
import { buildChatTimeline } from '../../lib/chatTimeline';
import type { ChatMessage } from '../../lib/chatTypes';

const at = (day: number, hour: number, minute: number): Date => new Date(2026, 0, day, hour, minute, 0, 0);

const message = (
  id: string,
  uid: string,
  text: string,
  createdAt: Date,
  extra: Partial<ChatMessage> = {},
): ChatMessage => ({
  id,
  uid,
  name: uid === 'me' ? 'Ben' : 'Elif',
  avatar: '',
  text,
  createdAt,
  ...extra,
});

const dayLabel = (date: Date | null): string =>
  date ? `GÜN-${date.getDate()}` : '';

interface RenderOptions {
  myUid?: string | null;
  lastVisit?: number;
  onReply?: (message: ChatMessage) => void;
}

const renderList = (messages: ChatMessage[], options: RenderOptions = {}) =>
  render(
    <ChatMessageList
      timeline={buildChatTimeline(messages, {
        dayLabel,
        myUid: options.myUid ?? 'me',
        lastVisit: options.lastVisit,
      })}
      loading={false}
      messageCount={messages.length}
      searchTerm=""
      roomLabel="genel"
      roomTopic="Genel sohbet"
      roomIcon="#"
      onDelete={vi.fn()}
      onReply={options.onReply ?? vi.fn()}
      onCopy={vi.fn()}
      canDelete={(msg) => msg.uid === 'me'}
      compact
    />,
  );

describe('ChatMessageList smoke', () => {
  beforeEach(() => {
    // jsdom Scroll API uygulamaz; bileşenin scrollTo/smooth çağrılarını yut.
    Element.prototype.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it('mesaj metinlerini ve yazar adını render eder', () => {
    renderList([
      message('a', 'u2', 'selam köşe', at(10, 12, 0)),
      message('b', 'me', 'merhaba kendim', at(10, 12, 1)),
    ]);

    expect(screen.getByText('selam köşe')).toBeTruthy();
    expect(screen.getByText('merhaba kendim')).toBeTruthy();
    expect(screen.getByText('Elif')).toBeTruthy();
    expect(screen.getByText('Ben')).toBeTruthy();
  });

  it('kendi mesajını sağa (items-end), diğerininkini sola (items-start) dizer', () => {
    renderList([
      message('a', 'u2', 'ondan gelen', at(10, 12, 0)),
      message('b', 'me', 'benden giden', at(10, 12, 1)),
    ]);

    const other = document.getElementById('chat-msg-a');
    const own = document.getElementById('chat-msg-b');
    expect(other?.className).toContain('items-start');
    expect(own?.className).toContain('items-end');
    expect(own?.className).not.toContain('items-start');
  });

  it('gün değişiminde gün ayırıcılarını basar', () => {
    renderList([
      message('a', 'u2', 'dün gece', at(10, 23, 50)),
      message('b', 'u2', 'gece yarısından sonra', at(11, 0, 10)),
    ]);

    expect(screen.getByText('GÜN-10')).toBeTruthy();
    expect(screen.getByText('GÜN-11')).toBeTruthy();
  });

  it('"yeni mesajlar" çizgisini ilk yeni mesajın önüne ve doğru sayıyla basar', () => {
    renderList(
      [
        message('a', 'u2', 'eski mesaj', at(10, 12, 0)),
        message('b', 'u2', 'yeni bir', at(10, 12, 3)),
        message('c', 'me', 'yeni iki', at(10, 12, 4)),
      ],
      { lastVisit: at(10, 12, 1).getTime() },
    );

    expect(screen.getByText('chat_since_last_visit')).toBeTruthy();
    expect(screen.getByText('chat_new_messages_count:2')).toBeTruthy();
    // Çizgi eski mesajdan sonra, yeni mesajlardan önce görünmeli.
    const keys = Array.from(document.querySelectorAll('article')).map((el) => el.id);
    expect(keys).toEqual(['chat-msg-a', 'chat-msg-b', 'chat-msg-c']);
  });

  it('yanıtla düğmesi onReply çağırır', () => {
    const onReply = vi.fn();
    renderList([message('a', 'u2', 'bana yanıt ver', at(10, 12, 0))], { onReply });

    fireEvent.click(screen.getByLabelText('chat_reply'));
    expect(onReply).toHaveBeenCalledTimes(1);
    expect(onReply.mock.calls[0][0].id).toBe('a');
  });

  it('boş odada ilk-mesaj kartını gösterir', () => {
    render(
      <ChatMessageList
        timeline={[]}
        loading={false}
        messageCount={0}
        searchTerm=""
        roomLabel="genel"
        roomTopic="Genel sohbet"
        roomIcon="#"
        onDelete={vi.fn()}
        onReply={vi.fn()}
        onCopy={vi.fn()}
        canDelete={() => false}
        compact
      />,
    );

    expect(screen.getByText('#genel')).toBeTruthy();
    expect(screen.getByText('chat_first_message')).toBeTruthy();
  });
});
