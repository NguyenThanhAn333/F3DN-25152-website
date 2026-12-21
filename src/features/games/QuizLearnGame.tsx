import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Language } from '../../types';
import { FTC_CARDS, pickText, shuffleArray, type FtcCard } from './ftcDeckData';
import { launchFireworks } from './fireworks';
import { MinimalIllust } from '../../components/MinimalIllustrations';

interface QuizQuestion {
  card: FtcCard;
  askDefinition: boolean; // true = show definition, pick term; false = show term, pick definition
  options: FtcCard[];
}

interface QuizLearnGameProps {
  cards: FtcCard[];
  lang: Language;
  bestScore: number;
  bestAccuracy: number;
  onComplete: (score: number, accuracy: number) => void;
}

function buildQuestions(source: FtcCard[], count: number): QuizQuestion[] {
  const picked = shuffleArray(source).slice(0, Math.min(count, source.length));
  return picked.map((card, idx) => {
    const distractorsPool = source.length >= 4 ? source : FTC_CARDS;
    const distractors = shuffleArray(distractorsPool.filter((c) => c.id !== card.id)).slice(0, 3);
    return {
      card,
      askDefinition: idx % 2 === 1,
      options: shuffleArray([card, ...distractors]),
    };
  });
}

export const QuizLearnGame: React.FC<QuizLearnGameProps> = ({
  cards,
  lang,
  bestScore,
  bestAccuracy,
  onComplete,
}) => {
  const isVi = lang === 'Vietnamese';
  const [roundSize, setRoundSize] = useState<number>(8);
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => buildQuestions(cards, 8));
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedCards, setMissedCards] = useState<FtcCard[]>([]);
  const [finished, setFinished] = useState(false);

  const startNewRound = useCallback(
    (source: FtcCard[], size: number) => {
      setQuestions(buildQuestions(source, size));
      setCurrentIdx(0);
      setSelectedId(null);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setMissedCards([]);
      setFinished(false);
    },
    []
  );

  useEffect(() => {
    startNewRound(cards, roundSize);
  }, [cards, roundSize, startNewRound]);

  const currentQ = questions[currentIdx];

  const handleSelect = useCallback(
    (optionId: string) => {
      if (!currentQ || selectedId !== null || finished) return;
      setSelectedId(optionId);
      const isRight = optionId === currentQ.card.id;
      if (isRight) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setMaxStreak((m) => Math.max(m, nextStreak));
        setCorrectCount((c) => c + 1);
        setScore((s) => s + 100 + Math.min(nextStreak - 1, 5) * 20);
        if (nextStreak >= 3) {
          launchFireworks('mini');
        }
      } else {
        setStreak(0);
        setMissedCards((prev) =>
          prev.some((c) => c.id === currentQ.card.id) ? prev : [...prev, currentQ.card]
        );
      }
    },
    [currentQ, selectedId, finished, streak]
  );

  const handleNext = useCallback(() => {
    if (selectedId === null) return;
    if (currentIdx + 1 >= questions.length) {
      const accuracy = Math.round((correctCount / Math.max(questions.length, 1)) * 100);
      setFinished(true);
      if (accuracy >= 80 || score > bestScore) {
        launchFireworks('grand');
      } else if (accuracy >= 50) {
        launchFireworks('celebrate');
      }
      onComplete(score, accuracy);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedId(null);
    }
  }, [selectedId, currentIdx, questions.length, correctCount, score, bestScore, onComplete]);

  // Keyboard shortcuts: 1-4 to pick answer, Enter/Space to advance
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey || finished || !currentQ) return;

      if (selectedId === null) {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx !== -1 && currentQ.options[idx]) {
          e.preventDefault();
          handleSelect(currentQ.options[idx].id);
        }
      } else if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentQ, selectedId, finished, handleSelect, handleNext]);

  const progressPct = useMemo(() => {
    if (questions.length === 0) return 0;
    const done = finished ? questions.length : currentIdx + (selectedId ? 1 : 0);
    return Math.round((done / questions.length) * 100);
  }, [questions.length, finished, currentIdx, selectedId]);

  if (!currentQ && !finished) return null;

  return (
    <div className="space-y-6">
      {/* Stats & Round length bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span
            className="px-3 py-1.5 rounded-full border"
            style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
          >
            {isVi ? 'Điểm' : 'Score'}: <strong style={{ color: 'var(--accent)' }}>{score}</strong>
          </span>
          <span
            className="px-3 py-1.5 rounded-full border"
            style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
          >
            Streak: <strong className="inline-flex items-center gap-0.5" style={{ color: streak >= 3 ? 'var(--green)' : 'var(--fg)' }}>{streak}<MinimalIllust name="flame" size={13} /></strong>
          </span>
          {bestScore > 0 && (
            <span
              className="px-3 py-1.5 rounded-full border"
              style={{ background: 'var(--bg-high)', borderColor: 'var(--line)', color: 'var(--fg-faint)' }}
            >
              {isVi ? 'Kỷ lục' : 'Best'}: {bestScore} ({bestAccuracy}%)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs">
          <span style={{ color: 'var(--fg-faint)' }}>{isVi ? 'Số câu:' : 'Questions:'}</span>
          {[6, 8, 10].map((size) => {
            const clamped = Math.min(size, cards.length);
            const active = roundSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => setRoundSize(size)}
                className="px-2.5 py-1 rounded-full border cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--accent)' : 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              >
                {clamped}
              </button>
            );
          })}
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
          <span>
            {finished
              ? isVi
                ? 'Hoàn thành bài Learn!'
                : 'Learn Round Complete!'
              : `${isVi ? 'Câu hỏi' : 'Question'} ${currentIdx + 1} / ${questions.length}`}
          </span>
          <span>{progressPct}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
          />
        </div>
      </div>

      {finished ? (
        <div
          className="rounded-2xl p-6 sm:p-10 space-y-6 border"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
        >
          <div className="text-center space-y-2">
            <span
              className="inline-block px-3.5 py-1 rounded-full font-mono text-xs border"
              style={{
                background: 'color-mix(in srgb, var(--green) 14%, transparent)',
                borderColor: 'var(--green)',
                color: 'var(--green)',
              }}
            >
              {isVi ? 'KẾT QUẢ LEARN MODE' : 'LEARN MODE SUMMARY'}
            </span>
            <h3 className="f3-display text-3xl sm:text-4xl">
              {correctCount}/{questions.length}{' '}
              {isVi ? 'câu trả lời chính xác' : 'correct answers'}
            </h3>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto text-center">
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Điểm số' : 'Score'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--accent)' }}>
                {score}
              </div>
            </div>
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Độ chính xác' : 'Accuracy'}
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--green)' }}>
                {Math.round((correctCount / Math.max(questions.length, 1)) * 100)}%
              </div>
            </div>
            <div className="rounded-xl p-4 border" style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}>
              <div className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                Max Streak
              </div>
              <div className="font-mono text-2xl font-bold mt-1" style={{ color: 'var(--amber)' }}>
                {maxStreak}
              </div>
            </div>
          </div>

          {missedCards.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--amber)' }}>
                {isVi ? `Cần ôn lại (${missedCards.length} thuật ngữ)` : `Review Missed Terms (${missedCards.length})`}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {missedCards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl p-4 border space-y-1"
                    style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}
                  >
                    <div className="font-semibold text-sm">{pickText(card.term, lang)}</div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                      {pickText(card.shortDef, lang)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => startNewRound(cards, roundSize)}
              className="f3-btn f3-btn-primary"
            >
              {isVi ? 'Chơi lượt mới' : 'Play New Round'}
            </button>
            {missedCards.length > 0 && (
              <button
                type="button"
                onClick={() => startNewRound(missedCards, missedCards.length)}
                className="f3-btn f3-btn-line"
              >
                {isVi ? 'Làm lại các câu sai' : 'Retry Missed Cards'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className="rounded-2xl p-6 sm:p-8 space-y-6 border"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
        >
          {/* Prompt */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="px-2.5 py-1 rounded-full font-mono text-[11px] uppercase tracking-wider border"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              >
                {currentQ.askDefinition
                  ? isVi
                    ? 'Chọn thuật ngữ đúng'
                    : 'Choose the matching term'
                  : isVi
                    ? 'Chọn định nghĩa đúng'
                    : 'Choose the matching definition'}
              </span>
              <span className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {currentQ.card.tag}
              </span>
            </div>

            {currentQ.askDefinition ? (
              <p className="text-lg sm:text-2xl font-medium leading-relaxed pt-2">
                {pickText(currentQ.card.shortDef, lang)}
              </p>
            ) : (
              <h3 className="f3-display text-3xl sm:text-4xl pt-2">
                {pickText(currentQ.card.term, lang)}
              </h3>
            )}
          </div>

          {/* 4 Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedId === opt.id;
              const isCorrectOpt = opt.id === currentQ.card.id;
              let stateClass = '';
              if (selectedId !== null) {
                if (isCorrectOpt) stateClass = 'is-correct';
                else if (isSelected) stateClass = 'is-wrong';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={selectedId !== null}
                  onClick={() => handleSelect(opt.id)}
                  className={`f3-quiz-opt ${stateClass}`}
                >
                  <span className="f3-kbd-pill">{idx + 1}</span>
                  <span className="text-sm sm:text-base leading-snug">
                    {currentQ.askDefinition
                      ? pickText(opt.term, lang)
                      : pickText(opt.shortDef, lang)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Feedback & Explanation */}
          {selectedId !== null && (
            <div
              className="rounded-xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{
                background: 'var(--bg-raised)',
                borderColor: selectedId === currentQ.card.id ? 'var(--green)' : 'var(--danger)',
              }}
            >
              <div className="space-y-1">
                <div
                  className="font-mono text-xs font-bold uppercase tracking-wider"
                  style={{ color: selectedId === currentQ.card.id ? 'var(--green)' : 'var(--danger)' }}
                >
                  {selectedId === currentQ.card.id
                    ? isVi
                      ? '✓ Chính xác! +100 điểm'
                      : '✓ Correct! +100 pts'
                    : isVi
                      ? `✕ Chưa đúng — Đáp án: ${pickText(currentQ.card.term, lang)}`
                      : `✕ Not quite — Answer: ${pickText(currentQ.card.term, lang)}`}
                </div>
                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {pickText(currentQ.card.detail, lang)}
                </p>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="f3-btn f3-btn-primary shrink-0"
              >
                {currentIdx + 1 >= questions.length
                  ? isVi
                    ? 'Xem kết quả'
                    : 'View Results'
                  : isVi
                    ? 'Câu tiếp theo →'
                    : 'Next →'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
