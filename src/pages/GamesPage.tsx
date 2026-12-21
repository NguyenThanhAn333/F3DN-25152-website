import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { MinimalIllust } from '../components/MinimalIllustrations';
import { apiClient } from '../services/apiClient';
import { Reveal } from '../ui/Reveal';
import {
  DEFAULT_PROGRESS,
  FTC_CARDS,
  FTC_CATEGORIES,
  getCardsByCategory,
  loadGamesProgress,
  pickText,
  saveGamesProgress,
  type FtcCategoryId,
  type GameModeId,
  type GamesProgressState,
} from '../features/games/ftcDeckData';
import { FlashcardsGame } from '../features/games/FlashcardsGame';
import { QuizLearnGame } from '../features/games/QuizLearnGame';
import { MatchGame } from '../features/games/MatchGame';
import { BlastGame } from '../features/games/BlastGame';
import { clearFireworks, launchFireworks } from '../features/games/fireworks';
import '../features/games/games.css';

export const GamesPage: React.FC = () => {
  const { content, lang, navigate, pushToast, user } = useAppStore();
  const page = content.gamesPage;
  const isVi = lang === 'Vietnamese';

  const [category, setCategory] = useState<FtcCategoryId>('all');
  const [activeMode, setActiveMode] = useState<GameModeId>('flashcards');
  const [progress, setProgress] = useState<GamesProgressState>(() => loadGamesProgress());
  const [showGlossary, setShowGlossary] = useState(false);
  const [glossaryQuery, setGlossaryQuery] = useState('');

  useEffect(() => () => clearFireworks(), []);

  // Hydrate cloud game progress for signed-in users
  useEffect(() => {
    if (!user || user.role === 'guest') return;
    let active = true;
    apiClient
      .getGameProgress()
      .then((res) => {
        if (!active || !res.progress) return;
        setProgress((prev) => {
          const merged: GamesProgressState = {
            knownIds: Array.from(new Set([...prev.knownIds, ...(res.progress?.knownIds ?? [])])),
            learningIds: Array.from(new Set([...prev.learningIds, ...(res.progress?.learningIds ?? [])])),
            bestQuizScore: Math.max(prev.bestQuizScore, res.progress?.bestQuizScore ?? 0),
            bestQuizAccuracy: Math.max(prev.bestQuizAccuracy, res.progress?.bestQuizAccuracy ?? 0),
            bestMatchTimes: { ...prev.bestMatchTimes, ...(res.progress?.bestMatchTimes ?? {}) },
            bestBlastScore: Math.max(prev.bestBlastScore, res.progress?.bestBlastScore ?? 0),
            totalSessions: Math.max(prev.totalSessions, res.progress?.totalSessions ?? 0),
          };
          saveGamesProgress(merged);
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const updateProgress = useCallback(
    (updater: (prev: GamesProgressState) => GamesProgressState) => {
      setProgress((prev) => {
        const next = updater(prev);
        saveGamesProgress(next);
        if (user && user.role !== 'guest') {
          void apiClient.saveGameProgress(next).catch(() => {});
        }
        return next;
      });
    },
    [user]
  );

  const activeCards = useMemo(() => getCardsByCategory(category), [category]);
  const knownSet = useMemo(() => new Set(progress.knownIds), [progress.knownIds]);
  const learningSet = useMemo(() => new Set(progress.learningIds), [progress.learningIds]);

  const handleMarkKnown = useCallback(
    (cardId: string) => {
      updateProgress((prev) => ({
        ...prev,
        knownIds: prev.knownIds.includes(cardId) ? prev.knownIds : [...prev.knownIds, cardId],
        learningIds: prev.learningIds.filter((id) => id !== cardId),
      }));
    },
    [updateProgress]
  );

  const handleMarkLearning = useCallback(
    (cardId: string) => {
      updateProgress((prev) => ({
        ...prev,
        learningIds: prev.learningIds.includes(cardId)
          ? prev.learningIds
          : [...prev.learningIds, cardId],
        knownIds: prev.knownIds.filter((id) => id !== cardId),
      }));
    },
    [updateProgress]
  );

  const handleResetMastery = useCallback(() => {
    updateProgress((prev) => ({
      ...prev,
      knownIds: [],
      learningIds: [],
    }));
    pushToast({
      type: 'info',
      title: isVi ? 'Đã đặt lại tiến độ Flashcards' : 'Flashcard mastery reset',
    });
  }, [updateProgress, pushToast, isVi]);

  const handleQuizComplete = useCallback(
    (score: number, accuracy: number) => {
      let improved = false;
      updateProgress((prev) => {
        improved = score > prev.bestQuizScore;
        return {
          ...prev,
          bestQuizScore: Math.max(prev.bestQuizScore, score),
          bestQuizAccuracy: Math.max(prev.bestQuizAccuracy, accuracy),
          totalSessions: prev.totalSessions + 1,
        };
      });
      if (score > 0) {
        void apiClient
          .submitGameScore({
            mode: 'quiz',
            score,
            accuracy,
            playerName: user?.displayName,
            playerHandle: user?.username,
          })
          .catch(() => {});
      }
      if (improved && score > 0) {
        pushToast({
          type: 'success',
          title: isVi ? `Kỷ lục Learn mới: ${score} điểm!` : `New Learn record: ${score} pts!`,
          message: isVi ? `Độ chính xác ${accuracy}%` : `Accuracy ${accuracy}%`,
        });
      }
    },
    [updateProgress, pushToast, isVi]
  );

  const handleMatchRecord = useCallback(
    (key: string, seconds: number) => {
      let improved = false;
      updateProgress((prev) => {
        const currentBest = prev.bestMatchTimes[key];
        improved = currentBest === undefined || seconds < currentBest;
        return {
          ...prev,
          bestMatchTimes: {
            ...prev.bestMatchTimes,
            [key]: improved ? seconds : currentBest,
          },
          totalSessions: prev.totalSessions + 1,
        };
      });
      if (improved) {
        pushToast({
          type: 'success',
          title: isVi ? `Kỷ lục Match mới: ${seconds.toFixed(1)}s!` : `New Match record: ${seconds.toFixed(1)}s!`,
        });
      }
      void apiClient
        .submitGameScore({
          mode: 'match',
          score: Math.max(1, Math.round(1000 / Math.max(1, seconds))),
          durationSec: seconds,
          playerName: user?.displayName,
          playerHandle: user?.username,
        })
        .catch(() => {});
    },
    [updateProgress, pushToast, isVi, user]
  );

  const handleBlastComplete = useCallback(
    (score: number) => {
      let improved = false;
      updateProgress((prev) => {
        improved = score > prev.bestBlastScore;
        return {
          ...prev,
          bestBlastScore: Math.max(prev.bestBlastScore, score),
          totalSessions: prev.totalSessions + 1,
        };
      });
      if (score > 0) {
        void apiClient
          .submitGameScore({
            mode: 'blast',
            score,
            playerName: user?.displayName,
            playerHandle: user?.username,
          })
          .catch(() => {});
      }
      if (improved && score > 0) {
        pushToast({
          type: 'success',
          title: isVi ? `Kỷ lục FTC Blast mới: ${score} điểm!` : `New FTC Blast record: ${score} pts!`,
        });
      }
    },
    [updateProgress, pushToast, isVi]
  );

  const fastestMatchOverall = useMemo(() => {
    const vals = Object.values(progress.bestMatchTimes);
    if (vals.length === 0) return null;
    return Math.min(...vals);
  }, [progress.bestMatchTimes]);

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return activeCards;
    return activeCards.filter(
      (c) =>
        c.term.Vietnamese.toLowerCase().includes(q) ||
        c.term.English.toLowerCase().includes(q) ||
        c.shortDef.Vietnamese.toLowerCase().includes(q) ||
        c.shortDef.English.toLowerCase().includes(q) ||
        c.tag.toLowerCase().includes(q)
    );
  }, [activeCards, glossaryQuery]);

  const modes: Array<{
    id: GameModeId;
    num: string;
    title: string;
    desc: string;
    stat: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'flashcards',
      num: '01',
      title: isVi ? 'Flashcards 3D' : '3D Flashcards',
      desc: isVi
        ? 'Lật thẻ thuật ngữ FTC 3D, đánh dấu Đã thuộc / Chưa nhớ và ôn tập theo tiến độ.'
        : 'Flip 3D FTC study cards, grade Know It vs Still Learning, and track mastery.',
      stat: `${progress.knownIds.length}/${FTC_CARDS.length} ${isVi ? 'đã thuộc' : 'mastered'}`,
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="14" height="14" rx="2" />
          <path d="M7 3h12a2 2 0 0 1 2 2v12" />
        </svg>
      ),
    },
    {
      id: 'learn',
      num: '02',
      title: isVi ? 'Learn Quiz' : 'Learn Quiz',
      desc: isVi
        ? 'Trắc nghiệm 4 đáp án kiểu Quizlet Learn kèm streak, giải thích chi tiết và ôn lại câu sai.'
        : 'Adaptive 4-choice FTC quiz with streaks, detailed explanations, and missed-card review.',
      stat:
        progress.bestQuizScore > 0
          ? `${isVi ? 'Kỷ lục' : 'Best'}: ${progress.bestQuizScore} pts`
          : isVi
            ? 'Chưa có kỷ lục'
            : 'No score yet',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      id: 'match',
      num: '03',
      title: isVi ? 'Match Tốc Độ' : 'Speed Match',
      desc: isVi
        ? 'Ghép cặp Thuật ngữ & Định nghĩa FTC chạy đua thời gian thực, ghép sai cộng +1s phạt.'
        : 'Race the clock pairing FTC Terms and Definitions; wrong pairs add a +1.0s penalty.',
      stat:
        fastestMatchOverall !== null
          ? `${isVi ? 'Nhanh nhất' : 'Fastest'}: ${fastestMatchOverall.toFixed(1)}s`
          : isVi
            ? 'Thử phá kỷ lục'
            : 'Set your record',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      id: 'blast',
      num: '04',
      title: 'FTC Blast',
      desc: isVi
        ? 'Trò chơi bắn mục tiêu kiểu Quizlet Blast: ngắm đại bác bắn đúng thuật ngữ trôi nổi trước khi hết giờ.'
        : 'Quizlet Blast-style shooter: aim your plasma cannon and blast the floating matching FTC term before time runs out.',
      stat:
        progress.bestBlastScore > 0
          ? `${isVi ? 'Kỷ lục' : 'Best'}: ${progress.bestBlastScore} pts`
          : isVi
            ? 'Sẵn sàng bắn'
            : 'Ready to blast',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <line x1="12" y1="2" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="2" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="22" y2="12" />
        </svg>
      ),
    },
  ];

  const activeCategoryMeta = FTC_CATEGORIES.find((c) => c.id === category) ?? FTC_CATEGORIES[0];

  return (
    <section className="min-h-[85vh] py-24 sm:py-28 pb-32">
      <div className="f3-container space-y-10">
        {/* Hero Header */}
        <Reveal className="max-w-3xl mx-auto text-center space-y-3">
          <button
            type="button"
            onClick={() => launchFireworks('grand')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full font-mono text-xs border cursor-pointer transition-transform active:scale-95"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--line-strong)',
              color: 'var(--fg)',
            }}
            title={isVi ? 'Bấm để bắn pháo hoa ăn mừng!' : 'Click to launch celebration fireworks!'}
          >
            <MinimalIllust name="sparkles" size={14} />
            <span>{page.statusBadge}</span>
          </button>
          <p className="f3-eyebrow">{page.eyebrow}</p>
          <h1 className="f3-display" style={{ fontSize: 'var(--text-3xl)' }}>
            {page.title}
          </h1>
          <p className="text-base" style={{ color: 'var(--fg-muted)' }}>
            {page.subtitle}
          </p>
        </Reveal>

        {/* Topic / Deck Filter Bar */}
        <Reveal delay={0.05}>
          <div className="flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {FTC_CATEGORIES.map((cat) => {
                const count = getCardsByCategory(cat.id).length;
                const isSelected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className="px-4 py-2 rounded-full text-xs sm:text-sm font-medium border cursor-pointer transition-all"
                    style={{
                      background: isSelected ? 'var(--accent-fill)' : 'var(--bg-raised)',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--line-strong)',
                      color: isSelected ? 'var(--on-accent)' : 'var(--fg)',
                    }}
                  >
                    {pickText(cat.label, lang)}{' '}
                    <span className="font-mono opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs sm:text-sm text-center" style={{ color: 'var(--fg-faint)' }}>
              {pickText(activeCategoryMeta.description, lang)}
            </p>
          </div>
        </Reveal>

        {/* 4 Quizlet Game Mode Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {modes.map((mode, idx) => (
            <Reveal key={mode.id} delay={idx * 0.06}>
              <button
                type="button"
                data-active={activeMode === mode.id}
                onClick={() => setActiveMode(mode.id)}
                className="f3-mode-card w-full h-full"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl border"
                    style={{
                      background: activeMode === mode.id ? 'var(--accent-fill)' : 'var(--bg-high)',
                      borderColor: activeMode === mode.id ? 'var(--accent)' : 'var(--line-strong)',
                      color: activeMode === mode.id ? 'var(--on-accent)' : 'var(--accent)',
                    }}
                  >
                    {mode.icon}
                  </span>
                  <span className="font-mono text-xs" style={{ color: 'var(--accent)' }}>
                    {mode.num} · {mode.stat}
                  </span>
                </div>
                <h2 className="f3-display text-2xl" style={{ color: 'var(--fg)' }}>
                  {mode.title}
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {mode.desc}
                </p>
              </button>
            </Reveal>
          ))}
        </div>

        {/* Active Game Stage */}
        <div className="f3-game-stage p-5 sm:p-8">
          {activeMode === 'flashcards' && (
            <FlashcardsGame
              cards={activeCards}
              lang={lang}
              knownIds={progress.knownIds}
              learningIds={progress.learningIds}
              onMarkKnown={handleMarkKnown}
              onMarkLearning={handleMarkLearning}
              onResetMastery={handleResetMastery}
            />
          )}

          {activeMode === 'learn' && (
            <QuizLearnGame
              cards={activeCards}
              lang={lang}
              bestScore={progress.bestQuizScore}
              bestAccuracy={progress.bestQuizAccuracy}
              onComplete={handleQuizComplete}
            />
          )}

          {activeMode === 'match' && (
            <MatchGame
              cards={activeCards}
              category={category}
              lang={lang}
              bestTimes={progress.bestMatchTimes}
              onRecordTime={handleMatchRecord}
            />
          )}

          {activeMode === 'blast' && (
            <BlastGame
              cards={activeCards}
              lang={lang}
              bestScore={progress.bestBlastScore}
              onComplete={handleBlastComplete}
            />
          )}
        </div>

        {/* Quizlet-style "Terms in this set" Glossary */}
        <div
          className="rounded-2xl border overflow-hidden"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="f3-display text-2xl">
                {isVi
                  ? `Danh sách thuật ngữ trong học phần (${activeCards.length})`
                  : `Terms in this study set (${activeCards.length})`}
              </h3>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Tra cứu nhanh toàn bộ kiến thức FTC trước hoặc sau khi chơi.'
                  : 'Quickly browse and search every FTC term in this deck.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGlossary((s) => !s)}
              className="f3-btn f3-btn-line"
            >
              {showGlossary
                ? isVi
                  ? 'Thu gọn danh sách'
                  : 'Hide Terms'
                : isVi
                  ? 'Xem tất cả thuật ngữ'
                  : 'View All Terms'}
            </button>
          </div>

          {showGlossary && (
            <div className="px-5 sm:px-6 pb-6 space-y-4 border-t pt-5" style={{ borderColor: 'var(--line)' }}>
              <input
                type="search"
                value={glossaryQuery}
                onChange={(e) => setGlossaryQuery(e.target.value)}
                placeholder={
                  isVi
                    ? 'Tìm thuật ngữ (VD: PID, Mecanum, Inspire, Odometry...)'
                    : 'Search terms (e.g. PID, Mecanum, Inspire, Odometry...)'
                }
                className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
                style={{
                  background: 'var(--bg-high)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredGlossary.map((card) => {
                  const isKnown = knownSet.has(card.id);
                  const isLearning = learningSet.has(card.id);
                  return (
                    <article
                      key={card.id}
                      className="rounded-xl p-4 border space-y-1.5"
                      style={{
                        background: 'var(--bg-high)',
                        borderColor: isKnown ? 'var(--green)' : 'var(--line)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm sm:text-base font-semibold">
                          {pickText(card.term, lang)}
                        </h4>
                        <span
                          className="font-mono text-[10px] px-2 py-0.5 rounded-full border shrink-0"
                          style={{
                            borderColor: isKnown
                              ? 'var(--green)'
                              : isLearning
                                ? 'var(--amber)'
                                : 'var(--line-strong)',
                            color: isKnown
                              ? 'var(--green)'
                              : isLearning
                                ? 'var(--amber)'
                                : 'var(--fg-faint)',
                          }}
                        >
                          {isKnown
                            ? isVi
                              ? 'Đã thuộc'
                              : 'Mastered'
                            : isLearning
                              ? isVi
                                ? 'Đang ôn'
                                : 'Learning'
                              : card.tag}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {pickText(card.shortDef, lang)}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer action */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('home', 'home')}
            className="f3-btn f3-btn-line"
          >
            {page.ctaBack}
          </button>
          {(progress.knownIds.length > 0 ||
            progress.bestQuizScore > 0 ||
            progress.bestBlastScore > 0 ||
            Object.keys(progress.bestMatchTimes).length > 0) && (
            <button
              type="button"
              onClick={() => {
                setProgress(DEFAULT_PROGRESS);
                saveGamesProgress(DEFAULT_PROGRESS);
                pushToast({
                  type: 'info',
                  title: isVi ? 'Đã xóa toàn bộ kỷ lục cục bộ' : 'Cleared all local records',
                });
              }}
              className="f3-btn f3-btn-line"
              style={{ color: 'var(--fg-faint)' }}
            >
              {isVi ? 'Đặt lại toàn bộ kỷ lục' : 'Reset All Records'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
