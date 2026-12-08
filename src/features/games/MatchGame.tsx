import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../../types';
import { pickText, shuffleArray, type FtcCard, type FtcCategoryId } from './ftcDeckData';
import { launchFireworks } from './fireworks';

interface MatchTile {
  uid: string;
  cardId: string;
  kind: 'term' | 'def';
  card: FtcCard;
}

interface MatchGameProps {
  cards: FtcCard[];
  category: FtcCategoryId;
  lang: Language;
  bestTimes: Record<string, number>;
  onRecordTime: (key: string, seconds: number) => void;
}

function buildTiles(source: FtcCard[], pairCount: number): MatchTile[] {
  const chosen = shuffleArray(source).slice(0, Math.min(pairCount, source.length));
  const tiles: MatchTile[] = [];
  for (const card of chosen) {
    tiles.push({ uid: `${card.id}-term`, cardId: card.id, kind: 'term', card });
    tiles.push({ uid: `${card.id}-def`, cardId: card.id, kind: 'def', card });
  }
  return shuffleArray(tiles);
}

export const MatchGame: React.FC<MatchGameProps> = ({
  cards,
  category,
  lang,
  bestTimes,
  onRecordTime,
}) => {
  const isVi = lang === 'Vietnamese';
  const [pairCount, setPairCount] = useState<4 | 6>(6);
  const [tiles, setTiles] = useState<MatchTile[]>(() => buildTiles(cards, 6));
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<[string, string] | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [penaltyMs, setPenaltyMs] = useState(0);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const startTimeRef = useRef<number | null>(null);
  const wrongTimeoutRef = useRef<number | null>(null);

  const recordKey = `${category}-${pairCount}`;
  const bestTime = bestTimes[recordKey];

  const resetBoard = useCallback(
    (source: FtcCard[], pairs: 4 | 6) => {
      if (wrongTimeoutRef.current) window.clearTimeout(wrongTimeoutRef.current);
      setTiles(buildTiles(source, pairs));
      setSelectedUid(null);
      setMatchedIds([]);
      setWrongPair(null);
      setMistakes(0);
      setElapsedMs(0);
      setPenaltyMs(0);
      setStarted(false);
      setFinished(false);
      setIsNewRecord(false);
      startTimeRef.current = null;
    },
    []
  );

  useEffect(() => {
    resetBoard(cards, pairCount);
  }, [cards, pairCount, resetBoard]);

  // Live timer
  useEffect(() => {
    if (!started || finished) return undefined;
    const interval = window.setInterval(() => {
      if (startTimeRef.current !== null) {
        setElapsedMs(performance.now() - startTimeRef.current);
      }
    }, 60);
    return () => window.clearInterval(interval);
  }, [started, finished]);

  useEffect(
    () => () => {
      if (wrongTimeoutRef.current) window.clearTimeout(wrongTimeoutRef.current);
    },
    []
  );

  const totalSeconds = (elapsedMs + penaltyMs) / 1000;
  const totalPairs = Math.floor(tiles.length / 2);

  const handleTileClick = (tile: MatchTile) => {
    if (finished || matchedIds.includes(tile.cardId) || wrongPair) return;

    if (!started) {
      startTimeRef.current = performance.now();
      setStarted(true);
    }

    if (selectedUid === null) {
      setSelectedUid(tile.uid);
      return;
    }

    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }

    const firstTile = tiles.find((t) => t.uid === selectedUid);
    if (!firstTile) {
      setSelectedUid(tile.uid);
      return;
    }

    if (firstTile.cardId === tile.cardId && firstTile.kind !== tile.kind) {
      // Matched!
      const nextMatched = [...matchedIds, tile.cardId];
      setMatchedIds(nextMatched);
      setSelectedUid(null);

      if (nextMatched.length >= totalPairs) {
        const finalMs =
          (startTimeRef.current !== null ? performance.now() - startTimeRef.current : elapsedMs) +
          penaltyMs;
        const finalSec = Math.round((finalMs / 1000) * 10) / 10;
        setElapsedMs(finalMs - penaltyMs);
        setFinished(true);
        const isRecord = bestTime === undefined || finalSec < bestTime;
        if (isRecord) {
          setIsNewRecord(true);
        }
        launchFireworks(isRecord ? 'grand' : 'celebrate');
        onRecordTime(recordKey, finalSec);
      }
    } else {
      // Mismatch -> shake + 1.0s penalty
      setWrongPair([firstTile.uid, tile.uid]);
      setMistakes((m) => m + 1);
      setPenaltyMs((p) => p + 1000);
      setSelectedUid(null);
      wrongTimeoutRef.current = window.setTimeout(() => {
        setWrongPair(null);
      }, 380);
    }
  };

  return (
    <div className="space-y-6">
      {/* HUD bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span
            className="px-3.5 py-1.5 rounded-full border text-sm font-bold"
            style={{
              background: 'var(--bg-high)',
              borderColor: started && !finished ? 'var(--accent)' : 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            ⏱ {totalSeconds.toFixed(1)}s
          </span>

          <span
            className="px-3 py-1.5 rounded-full border"
            style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
          >
            {isVi ? 'Đã ghép' : 'Matched'}:{' '}
            <strong style={{ color: 'var(--green)' }}>
              {matchedIds.length}/{totalPairs}
            </strong>
          </span>

          {mistakes > 0 && (
            <span
              className="px-3 py-1.5 rounded-full border"
              style={{
                background: 'color-mix(in srgb, var(--danger) 12%, transparent)',
                borderColor: 'var(--danger)',
                color: 'var(--danger)',
              }}
            >
              +{mistakes}.0s {isVi ? 'phạt' : 'penalty'}
            </span>
          )}

          {bestTime !== undefined && (
            <span
              className="px-3 py-1.5 rounded-full border"
              style={{ background: 'var(--bg-high)', borderColor: 'var(--line)', color: 'var(--fg-faint)' }}
            >
              {isVi ? 'Kỷ lục' : 'Best'}: {bestTime.toFixed(1)}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <span style={{ color: 'var(--fg-faint)' }}>{isVi ? 'Bảng:' : 'Grid:'}</span>
          {([4, 6] as const).map((pairs) => (
            <button
              key={pairs}
              type="button"
              onClick={() => setPairCount(pairs)}
              className="px-2.5 py-1 rounded-full border cursor-pointer transition-colors"
              style={{
                background: pairCount === pairs ? 'var(--accent-soft)' : 'transparent',
                borderColor: pairCount === pairs ? 'var(--accent)' : 'var(--line-strong)',
                color: 'var(--fg)',
              }}
            >
              {pairs} {isVi ? 'cặp' : 'pairs'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => resetBoard(cards, pairCount)}
            className="px-3 py-1 rounded-full border cursor-pointer transition-colors"
            style={{
              background: 'var(--bg-high)',
              borderColor: 'var(--line-strong)',
              color: 'var(--fg)',
            }}
          >
            {isVi ? 'Chơi lại' : 'Reset'}
          </button>
        </div>
      </div>

      {/* Helper banner before start */}
      {!started && !finished && (
        <p className="text-xs sm:text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
          {isVi
            ? 'Chọn 1 thẻ Thuật ngữ và 1 thẻ Định nghĩa tương ứng để ghép đôi. Ghép sai cộng +1.0 giây phạt. Đồng hồ bắt đầu khi bạn chạm thẻ đầu tiên!'
            : 'Match each FTC Term tile with its matching Definition tile as fast as possible. Wrong matches add +1.0s penalty. Timer starts on your first click!'}
        </p>
      )}

      {finished ? (
        <div
          className="rounded-2xl p-8 sm:p-10 text-center space-y-5 border"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
        >
          <span
            className="inline-block px-3.5 py-1 rounded-full font-mono text-xs border"
            style={{
              background: isNewRecord
                ? 'color-mix(in srgb, var(--amber) 18%, transparent)'
                : 'color-mix(in srgb, var(--green) 14%, transparent)',
              borderColor: isNewRecord ? 'var(--amber)' : 'var(--green)',
              color: isNewRecord ? 'var(--amber)' : 'var(--green)',
            }}
          >
            {isNewRecord
              ? isVi
                ? '★ KỶ LỤC MỚI!'
                : '★ NEW PERSONAL RECORD!'
              : isVi
                ? 'HOÀN THÀNH GHÉP THẺ'
                : 'MATCH BOARD CLEARED'}
          </span>

          <h3 className="f3-display text-4xl sm:text-5xl m-0">
            {totalSeconds.toFixed(1)}s
          </h3>

          <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
            {mistakes === 0
              ? isVi
                ? 'Không một lỗi sai nào! Phản xạ FTC quá đỉnh.'
                : 'Zero mistakes! Flawless FTC recall.'
              : isVi
                ? `Hoàn thành ${totalPairs} cặp thẻ với ${mistakes} lần ghép nhầm (+${mistakes}.0s phạt).`
                : `Cleared ${totalPairs} pairs with ${mistakes} mistake(s) (+${mistakes}.0s penalty).`}
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => resetBoard(cards, pairCount)}
              className="f3-btn f3-btn-primary"
            >
              {isVi ? 'Thử phá kỷ lục lại' : 'Play Again & Beat Record'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {tiles.map((tile) => {
            const isMatched = matchedIds.includes(tile.cardId);
            const isSelected = selectedUid === tile.uid;
            const isWrong = wrongPair?.includes(tile.uid) ?? false;

            const classes = [
              'f3-match-tile',
              isSelected ? 'is-selected' : '',
              isMatched ? 'is-matched' : '',
              isWrong ? 'is-wrong' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={tile.uid}
                type="button"
                disabled={isMatched}
                onClick={() => handleTileClick(tile)}
                className={classes}
              >
                <span
                  className="font-mono text-[10px] uppercase tracking-wider mb-1.5"
                  style={{
                    color: tile.kind === 'term' ? 'var(--accent)' : 'var(--fg-faint)',
                  }}
                >
                  {tile.kind === 'term'
                    ? isVi
                      ? 'Thuật ngữ'
                      : 'Term'
                    : isVi
                      ? 'Định nghĩa'
                      : 'Definition'}
                </span>
                <span
                  className={
                    tile.kind === 'term'
                      ? 'text-sm sm:text-base font-bold leading-snug'
                      : 'text-xs sm:text-sm leading-relaxed'
                  }
                  style={{
                    color: tile.kind === 'term' ? 'var(--fg)' : 'var(--fg-muted)',
                  }}
                >
                  {tile.kind === 'term'
                    ? pickText(tile.card.term, lang)
                    : pickText(tile.card.shortDef, lang)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
