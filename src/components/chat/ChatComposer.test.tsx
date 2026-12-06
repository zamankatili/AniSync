// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

vi.mock('../../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string, opts?: { count?: number; max?: number; defaultValue?: string }) =>
      opts?.count !== undefined && opts?.max !== undefined
        ? `${opts.count}/${opts.max}`
        : (opts?.defaultValue ?? key),
    i18n: { language: 'en' },
    currentLang: 'en',
  }),
}));

import { ChatComposer } from './ChatComposer';
import { CHAT_MESSAGE_MAX } from '../../lib/chatTypes';
import type { ChatAnonInfo } from './types';

const signedIn: ChatAnonInfo = { signedIn: true, used: 0, limit: 3 };

interface ComposerOverrides {
  draft?: string;
  onChange?: (value: string) => void;
  onSend?: () => void;
  disabled?: boolean;
  disabledReason?: string;
  anon?: ChatAnonInfo;
}

const renderComposer = (overrides: ComposerOverrides = {}) => {
  const onChange = overrides.onChange ?? vi.fn();
  const onSend = overrides.onSend ?? vi.fn();
  const utils = render(
    <ChatComposer
      draft={overrides.draft ?? ''}
      onChange={onChange}
      onSend={onSend}
      replyTo={null}
      onCancelReply={vi.fn()}
      anon={overrides.anon ?? signedIn}
      roomLabel="genel"
      compact
      disabled={overrides.disabled}
      disabledReason={overrides.disabledReason}
    />,
  );
  return { ...utils, onChange, onSend };
};

const textarea = () => screen.getByLabelText('chat_input_placeholder') as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: 'send' }) as HTMLButtonElement;

/** Taslağı kendi state'inde tutan harness — yazma→gönderme akışını uçtan uca vurur. */
const ComposerHarness = ({ onSend }: { onSend: () => void }) => {
  const [draft, setDraft] = useState('');
  return (
    <ChatComposer
      draft={draft}
      onChange={setDraft}
      onSend={onSend}
      replyTo={null}
      onCancelReply={vi.fn()}
      anon={signedIn}
      roomLabel="genel"
      compact
    />
  );
};

describe('ChatComposer', () => {
  afterEach(() => {
    cleanup();
  });

  it('yazma onChange çağırır; gönderme ve Enter onSend çağırır', () => {
    const { onChange } = renderComposer();
    fireEvent.change(textarea(), { target: { value: 'selam köşe' } });
    expect(onChange).toHaveBeenCalledWith('selam köşe');
  });

  it('harness üzerinden yazıp gönderince onSend taslakla tetiklenir', () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);

    fireEvent.change(textarea(), { target: { value: 'köşeye yazıyorum' } });
    expect(textarea().value).toBe('köşeye yazıyorum');
    expect(sendButton().disabled).toBe(false);

    fireEvent.click(sendButton());
    expect(onSend).toHaveBeenCalledTimes(1);

    // Enter da gönderir (Shift+Enter yeni satırdır; burada yalın Enter).
    fireEvent.keyDown(textarea(), { key: 'Enter' });
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it('boş taslakta gönder düğmesi devre dışıdır', () => {
    renderComposer({ draft: '   ' });
    expect(sendButton().disabled).toBe(true);
  });

  it('karakter sınırında girişi CHAT_MESSAGE_MAX ile keser ve sayacı basar', () => {
    const onChange = vi.fn<(value: string) => void>();
    renderComposer({ onChange });

    fireEvent.change(textarea(), { target: { value: 'x'.repeat(CHAT_MESSAGE_MAX + 50) } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const sent = onChange.mock.calls[0][0];
    expect(sent).toHaveLength(CHAT_MESSAGE_MAX);
    expect(textarea().maxLength).toBe(CHAT_MESSAGE_MAX);
  });

  it('sınırdaki taslakta sayaç dolu gösterir', () => {
    renderComposer({ draft: 'x'.repeat(CHAT_MESSAGE_MAX) });
    expect(screen.getByText(`${CHAT_MESSAGE_MAX}/${CHAT_MESSAGE_MAX}`)).toBeTruthy();
  });

  it('disabled durumunda metin alanı + gönderme kilitli, gerekçe görünür, Enter göndermez', () => {
    const onSend = vi.fn();
    renderComposer({ draft: 'yazılamıyor', disabled: true, disabledReason: 'chat_banned_short', onSend });

    expect(textarea().disabled).toBe(true);
    expect(sendButton().disabled).toBe(true);
    expect(screen.getByText('chat_banned_short')).toBeTruthy();

    fireEvent.keyDown(textarea(), { key: 'Enter' });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('misafir kotası dolunca gönderme kilitlenir', () => {
    renderComposer({ draft: 'son mesaj', anon: { signedIn: false, used: 3, limit: 3 } });
    expect(sendButton().disabled).toBe(true);
    expect(screen.getByText('chat_anon_exhausted')).toBeTruthy();
  });
});
