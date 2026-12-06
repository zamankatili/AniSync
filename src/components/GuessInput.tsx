import React, { useState, useMemo, useRef, useEffect } from 'react';
import { CHARACTERS_POOL, normalizeCharacterName } from '../data/charactersPool';
import { Search, Send } from 'lucide-react';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { cn } from '../lib/utils';
import {
  NO_COMBOBOX_ACTIVE,
  clampComboboxActiveIndex,
  moveComboboxActiveIndex,
  pickComboboxSuggestion,
} from '../lib/gameDevAQuiz';

const GUESS_LISTBOX_ID = 'anisyncdle-guess-listbox';
const guessOptionId = (index: number) => `anisyncdle-guess-option-${index}`;

interface GuessInputProps {
  onGuess: (guess: string) => void;
  disabled: boolean;
}

export const GuessInput: React.FC<GuessInputProps> = ({ onGuess, disabled }) => {
  const { t } = useAppTranslation();
  const [guess, setGuess] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(NO_COMBOBOX_ACTIVE);
  const containerRef = useRef<HTMLDivElement>(null);

  // Filter matching suggestions
  const suggestions = useMemo(() => {
    if (!guess.trim() || guess.trim().length < 2) return [];
    const query = normalizeCharacterName(guess);
    if (!query) return [];
    return CHARACTERS_POOL.filter((c) => {
      const haystack = [c.name, c.series, ...(c.aliases ?? [])]
        .map(normalizeCharacterName)
        .join(' ');
      return haystack.includes(query);
    }).slice(0, 6);
  }, [guess]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
        setActiveIndex(NO_COMBOBOX_ACTIVE);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (guess.trim() && !disabled) {
      onGuess(guess.trim());
      setGuess('');
      setShowDropdown(false);
      setActiveIndex(NO_COMBOBOX_ACTIVE);
    }
  };

  const handleSelectSuggestion = (name: string) => {
    onGuess(name);
    setGuess('');
    setShowDropdown(false);
    setActiveIndex(NO_COMBOBOX_ACTIVE);
  };

  const safeActiveIndex = clampComboboxActiveIndex(activeIndex, suggestions.length);
  const isDropdownOpen = showDropdown && suggestions.length > 0 && !disabled;

  // Tam combobox deseni: ok tuşları etkin öğeyi taşır, Enter seçer, Escape kapatır.
  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setShowDropdown(true);
      setActiveIndex((prev) =>
        moveComboboxActiveIndex(prev, e.key === 'ArrowDown' ? 1 : -1, suggestions.length),
      );
      return;
    }

    if (e.key === 'Home' || e.key === 'End') {
      if (!isDropdownOpen) return;
      e.preventDefault();
      setActiveIndex(e.key === 'Home' ? 0 : suggestions.length - 1);
      return;
    }

    if (e.key === 'Enter' && isDropdownOpen) {
      const picked = pickComboboxSuggestion(suggestions, safeActiveIndex);
      if (picked) {
        e.preventDefault();
        handleSelectSuggestion(picked.name);
      }
      return;
    }

    if (e.key === 'Escape' && isDropdownOpen) {
      e.preventDefault();
      setShowDropdown(false);
      setActiveIndex(NO_COMBOBOX_ACTIVE);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-grow">
          <input
            type="text"
            role="combobox"
            aria-expanded={isDropdownOpen}
            aria-controls={GUESS_LISTBOX_ID}
            aria-activedescendant={
              isDropdownOpen && safeActiveIndex >= 0 ? guessOptionId(safeActiveIndex) : undefined
            }
            aria-autocomplete="list"
            aria-label={t('gameDevA_dle_guess_label')}
            autoComplete="off"
            value={guess}
            onChange={(e) => {
              setGuess(e.target.value);
              setShowDropdown(true);
              setActiveIndex(NO_COMBOBOX_ACTIVE);
            }}
            onFocus={() => setShowDropdown(true)}
            onKeyDown={handleInputKeyDown}
            placeholder={t('guess_placeholder')}
            className="w-full px-4 py-3 min-h-[44px] bg-black border-4 border-white text-white font-bold text-sm uppercase focus:outline-none focus:border-amber-400 placeholder-neutral-500 transition-colors neo-shadow-white"
            disabled={disabled}
          />
          <Search size={18} className="absolute right-3.5 top-3.5 text-neutral-400 pointer-events-none" />
        </div>
        <button
          type="submit"
          disabled={disabled || !guess.trim()}
          className="px-6 py-3 min-h-[44px] bg-amber-400 hover:bg-white text-black font-black uppercase text-sm border-4 border-white flex items-center gap-2 transition-all active:translate-y-0.5 cursor-pointer disabled:opacity-50 neo-shadow-white shrink-0"
        >
          <Send size={16} strokeWidth={3} />
          <span>{t('guess_button')}</span>
        </button>
      </form>

      {/* Autocomplete Suggestions Dropdown */}
      {isDropdownOpen && (
        <div
          id={GUESS_LISTBOX_ID}
          role="listbox"
          aria-label={t('gameDevA_dle_guess_label')}
          className="absolute left-0 right-0 top-full mt-2 bg-black border-4 border-white z-50 neo-shadow-white max-h-60 overflow-y-auto"
        >
          {suggestions.map((item, idx) => (
            <div
              key={item.id}
              id={guessOptionId(idx)}
              role="option"
              tabIndex={-1}
              aria-selected={idx === safeActiveIndex}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectSuggestion(item.name);
              }}
              className={cn(
                'w-full px-4 py-2.5 min-h-[44px] flex items-center justify-between border-b border-white/20 text-left cursor-pointer transition-colors',
                idx === safeActiveIndex ? 'bg-amber-400 text-black' : 'hover:bg-neutral-800',
              )}
            >
              <div className="flex items-center gap-3">
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-8 h-8 rounded-none border border-white object-cover" loading="lazy" decoding="async" />
                <div>
                  <div lang="en" className={cn('font-black text-sm uppercase', idx === safeActiveIndex ? 'text-black' : 'text-white')}>{item.name}</div>
                  <div lang="en" className={cn('text-xs font-bold', idx === safeActiveIndex ? 'text-black/70' : 'text-neutral-400')}>{item.series}</div>
                </div>
              </div>
              <span className={cn(
                'text-[10px] font-black px-1.5 py-0.5 uppercase border',
                idx === safeActiveIndex ? 'bg-black text-amber-400 border-black' : 'bg-amber-400 text-black border-black',
              )}>
                {item.genre}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
