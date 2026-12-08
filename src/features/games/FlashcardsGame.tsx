import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Language } from '../../types';
import { pickText, shuffleArray, type FtcCard } from './ftcDeckData';
import { launchFireworks } from './fireworks';

interface FlashcardsGameProps {
  cards: FtcCard[];
  lang: Language;
  knownIds: string[];
  learningIds: string[];
  onMarkKnown: (cardId: string) => void;
  onMarkLearning: (cardId: string) => void;
  onResetMastery: () => void;
}

export const FlashcardsGame: React.FC<FlashcardsGameProps> = ({
  cards,
  lang,
  knownIds,
  learningIds,
  onMarkKnown,
  onMarkLearning,
  onResetMastery,
}) => {
  const isVi = lang === 'Vietnamese';
  const [deck, setDeck] = useState<FtcCard[]>(cards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [onlyLearning, setOnlyLearning] = useState(false);
  const [definitionFirst, setDefinitionFirst] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [sessionKnown, setSessionKnown] = useState(0);
  const [sessionLearning, setSessionLearning] = useState(0);

  const knownSet = useMemo(() => new Set(knownIds), [knownIds]);
  const learningSet = useMemo(() => new Set(learningIds), [learningIds]);

  const rebuildDeck = useCallback(
    (source: FtcCard[], filterLearning: boolean, shouldShuffle: boolean) => {
      const filtered = filterLearning
        ? source.filter((c) => learningSet.has(c.id) || !knownSet.has(c.id))
        : source;
      const next = filtered.length > 0 ? filtered : source;
      setDeck(shouldShuffle ? shuffleArray(next) : next);
      setIndex(0);
      setFlipped(false);
      setSessionDone(false);
      setSessionKnown(0);
      setSessionLearning(0);
    },
    [knownSet, learningSet]
  );

  // Reset when category cards change
  useEffect(() => {
    setDeck(cards);
    setIndex(0);
    setFlipped(false);
    setOnlyLearning(false);
    setSessionDone(false);
    setSessionKnown(0);
    setSessionLearning(0);
  }, [cards]);

  const currentCard = deck[index];

  const goPrev = useCallback(() => {
    if (deck.length === 0) return;
    setFlipped(false);
    setSessionDone(false);
    setIndex((prev) => (prev > 0 ? prev - 1 : deck.length - 1));
  }, [deck.length]);

  const goNext = useCallback(() => {
    if (deck.length === 0) return;
    setFlipped(false);
    if (index + 1 >= deck.length) {
      setSessionDone(true);
      launchFireworks('celebrate');
    } else {
      setIndex((prev) => prev + 1);
    }
  }, [deck.length, index]);

  const handleGrade = useCallback(
    (status: 'known' | 'learning') => {
      if (!currentCard || sessionDone) return;
      if (status === 'known') {
        onMarkKnown(currentCard.id);
        setSessionKnown((n) => n + 1);
      } else {
        onMarkLearning(currentCard.id);
        setSessionLearning((n) => n + 1);
      }
      goNext();
    },
    [currentCard, sessionDone, onMarkKnown, onMarkLearning, goNext]
  );

  // Keyboard shortcuts: Space to flip, Left/Right arrows to navigate, 1=Learning, 2=Known
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!sessionDone) setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!sessionDone) goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === '1') {
        if (!sessionDone) handleGrade('learning');
      } else if (e.key === '2') {
        if (!sessionDone) handleGrade('known');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, handleGrade, sessionDone]);

  const masteredInCategory = useMemo(
    () => cards.filter((c) => knownSet.has(c.id)).length,
    [cards, knownSet]
  );

  const progressPct = deck.length > 0 ? Math.round(((index + (sessionDone ? 1 : 0)) / deck.length) * 100) : 0;

  if (!currentCard && !sessionDone) return null;

  return (
    <div className="space-y-6">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-mono text-xs border"
            style={{
              background: 'var(--bg-high)',
              borderColor: 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            {isVi ? 'Đã thuộc' : 'Mastered'}:{' '}
            <strong style={{ color: 'var(--green)' }}>
              {masteredInCategory}/{cards.length}
            </strong>
          </span>

          <button
            type="button"
            onClick={() => {
              const nextFilter = !onlyLearning;
              setOnlyLearning(nextFilter);
              rebuildDeck(cards, nextFilter, false);
            }}
            className="px-3 py-1.5 rounded-full font-mono text-xs border cursor-pointer transition-colors"
            style={{
              background: onlyLearning ? 'var(--accent-soft)' : 'transparent',
              borderColor: onlyLearning ? 'var(--accent)' : 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            {onlyLearning
              ? isVi
                ? 'Đang lọc: Chưa thuộc'
                : 'Filter: Still Learning'
              : isVi
                ? 'Ôn thẻ chưa thuộc'
                : 'Study Unmastered'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDefinitionFirst((v) => !v);
              setFlipped(false);
            }}
            className="px-3 py-1.5 rounded-full font-mono text-xs border cursor-pointer transition-colors"
            style={{
              background: definitionFirst ? 'var(--accent-soft)' : 'transparent',
              borderColor: definitionFirst ? 'var(--accent)' : 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            {definitionFirst
              ? isVi
                ? 'Mặt trước: Định nghĩa'
                : 'Front: Definition'
              : isVi
                ? 'Mặt trước: Thuật ngữ'
                : 'Front: Term'}
          </button>

          <button
            type="button"
            onClick={() => rebuildDeck(cards, onlyLearning, true)}
            className="px-3 py-1.5 rounded-full font-mono text-xs border cursor-pointer transition-colors"
            style={{
              background: 'var(--bg-high)',
              borderColor: 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            {isVi ? 'Trộn thẻ' : 'Shuffle'}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
          <span>
            {sessionDone
              ? isVi
                ? 'Hoàn thành lượt ôn!'
                : 'Round Complete!'
              : `${isVi ? 'Thẻ' : 'Card'} ${index + 1} / ${deck.length}`}
          </span>
          <span>{Math.min(progressPct, 100)}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.min(progressPct, 100)}%`, background: 'var(--accent)' }}
          />
        </div>
      </div>

      {/* Main Stage */}
      {sessionDone ? (
        <div
          className="rounded-2xl p-8 sm:p-10 text-center space-y-6 border"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
        >
          <span
            className="inline-block px-3.5 py-1 rounded-full font-mono text-xs border"
            style={{
              background: 'color-mix(in srgb, var(--green) 14%, transparent)',
              borderColor: 'var(--green)',
              color: 'var(--green)',
            }}
          >
            {isVi ? 'HOÀN THÀNH BỘ THẺ' : 'FLASHCARD ROUND COMPLETE'}
          </span>

          <h3 className="f3-display text-3xl sm:text-4xl m-0">
            {isVi ? 'Tuyệt vời! Bạn đã lật hết bộ thẻ.' : 'Great work! You reviewed the whole deck.'}
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-lg mx-auto">
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Đã thuộc lượt này' : 'Know It (Round)'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--green)' }}>
                {sessionKnown}
              </div>
            </div>
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Cần ôn lại' : 'Still Learning'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--amber)' }}>
                {sessionLearning}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Tổng đã thuộc' : 'Total Mastered'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--fg)' }}>
                {masteredInCategory}/{cards.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => rebuildDeck(cards, false, true)}
              className="f3-btn f3-btn-primary"
            >
              {isVi ? 'Học lại (Trộn thẻ)' : 'Restart & Shuffle'}
            </button>
            {masteredInCategory < cards.length && (
              <button
                type="button"
                onClick={() => {
                  setOnlyLearning(true);
                  rebuildDeck(cards, true, true);
                }}
                className="f3-btn f3-btn-line"
              >
                {isVi ? 'Chỉ ôn thẻ chưa thuộc' : 'Focus on Unmastered'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onResetMastery();
                rebuildDeck(cards, false, false);
              }}
              className="f3-btn f3-btn-line"
            >
              {isVi ? 'Đặt lại tiến độ' : 'Reset Progress'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 3D Flip Card */}
          <div className="f3-fc-scene">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={flipped}
              aria-label={isVi ? 'Nhấn để lật thẻ' : 'Click to flip card'}
              className={`f3-fc-card ${flipped ? 'is-flipped' : ''}`}
              onClick={() => setFlipped((f) => !f)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setFlipped((f) => !f);
                }
              }}
            >
              {/* FRONT FACE */}
              <div className="f3-fc-face">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="px-2.5 py-1 rounded-full font-mono text-[11px] uppercase tracking-wider border"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                  >
                    {definitionFirst
                      ? isVi
                        ? 'Định nghĩa'
                        : 'Definition'
                      : isVi
                        ? 'Thuật ngữ'
                        : 'Term'}{' '}
                    · {currentCard.tag}
                  </span>

                  <span className="font-mono text-xs" style={{ color: knownSet.has(currentCard.id) ? 'var(--green)' : learningSet.has(currentCard.id) ? 'var(--amber)' : 'var(--fg-faint)' }}>
                    {knownSet.has(currentCard.id)
                      ? isVi
                        ? '✓ Đã thuộc'
                        : '✓ Mastered'
                      : learningSet.has(currentCard.id)
                        ? isVi
                          ? '• Đang ôn'
                          : '• Learning'
                        : isVi
                          ? 'Mới'
                          : 'New'}
                  </span>
                </div>

                <div className="my-auto text-center px-2 space-y-3">
                  {definitionFirst ? (
                    <p className="text-xl sm:text-2xl font-medium leading-relaxed m-0">
                      {pickText(currentCard.shortDef, lang)}
                    </p>
                  ) : (
                    <h3 className="f3-display text-3xl sm:text-5xl m-0 leading-tight">
                      {pickText(currentCard.term, lang)}
                    </h3>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                  <span>{isVi ? 'Nhấn vào thẻ hoặc phím' : 'Click card or press'}</span>
                  <span className="f3-kbd-pill">Space</span>
                  <span>{isVi ? 'để lật' : 'to flip'}</span>
                </div>
              </div>

              {/* BACK FACE */}
              <div className="f3-fc-face f3-fc-face--back">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="px-2.5 py-1 rounded-full font-mono text-[11px] uppercase tracking-wider border"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--fg)',
                    }}
                  >
                    {definitionFirst
                      ? isVi
                        ? 'Thuật ngữ'
                        : 'Term'
                      : isVi
                        ? 'Định nghĩa & Giải thích'
                        : 'Definition & FTC Insight'}
                  </span>
                  <span className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                    {currentCard.tag}
                  </span>
                </div>

                <div className="my-auto space-y-4 text-center px-2">
                  {definitionFirst ? (
                    <>
                      <h3 className="f3-display text-3xl sm:text-4xl m-0">
                        {pickText(currentCard.term, lang)}
                      </h3>
                      <p className="text-sm sm:text-base m-0 max-w-2xl mx-auto leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {pickText(currentCard.detail, lang)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-lg sm:text-2xl font-semibold m-0 leading-snug">
                        {pickText(currentCard.shortDef, lang)}
                      </p>
                      <p className="text-sm sm:text-base m-0 max-w-2xl mx-auto leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {pickText(currentCard.detail, lang)}
                      </p>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                  <span>{isVi ? 'Đánh giá mức độ ghi nhớ bên dưới' : 'Rate your recall below'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quizlet-style Know / Still Learning Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={goPrev}
              className="f3-btn f3-btn-line w-full sm:w-auto"
              aria-label={isVi ? 'Thẻ trước' : 'Previous card'}
            >
              ← {isVi ? 'Trước' : 'Prev'}
            </button>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-center">
              <button
                type="button"
                onClick={() => handleGrade('learning')}
                className="f3-btn flex-1 sm:flex-none"
                style={{
                  background: 'color-mix(in srgb, var(--amber) 14%, transparent)',
                  borderColor: 'var(--amber)',
                  color: 'var(--fg)',
                }}
              >
                <span className="f3-kbd-pill">1</span>
                <span>{isVi ? 'Chưa nhớ' : 'Still Learning'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleGrade('known')}
                className="f3-btn flex-1 sm:flex-none"
                style={{
                  background: 'color-mix(in srgb, var(--green) 16%, transparent)',
                  borderColor: 'var(--green)',
                  color: 'var(--fg)',
                }}
              >
                <span className="f3-kbd-pill">2</span>
                <span>{isVi ? 'Đã thuộc' : 'Know It'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={goNext}
              className="f3-btn f3-btn-line w-full sm:w-auto"
              aria-label={isVi ? 'Thẻ tiếp theo' : 'Next card'}
            >
              {isVi ? 'Tiếp' : 'Next'} →
            </button>
          </div>
        </>
      )}
    </div>
  );
};
