import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './attendance-calendar-u431.css';

interface AttendanceCalendarU431Props {
  /** Selected local date in YYYY-MM-DD format */
  value: string;
  /** Callback when user selects a valid date (<= today and >= minDate) */
  onChange: (dateStr: string) => void;
  /** Bilingual flag (Vietnamese / English) */
  isVi: boolean;
  /** Maximum number of days in the past allowed for makeup (default: 90) */
  maxDaysBack?: number;
}

const MONTHS_VI = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatLocalDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDateIso(str: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
  return d;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
}

function addMonthsClamped(d: Date, deltaMonths: number): Date {
  const targetYear = d.getFullYear();
  const targetMonth = d.getMonth() + deltaMonths;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(d.getDate(), lastDayOfTargetMonth));
}

interface CalendarCell {
  date: Date;
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  isDisabled: boolean;
}

export const AttendanceCalendarU431: React.FC<AttendanceCalendarU431Props> = ({
  value,
  onChange,
  isVi,
  maxDaysBack = 90,
}) => {
  const [todayKey, setTodayKey] = useState(() => formatLocalDateIso(startOfLocalDay(new Date())));

  // Automatically roll over `today` if the tab stays open across local midnight
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = window.setTimeout(() => {
      setTodayKey(formatLocalDateIso(startOfLocalDay(new Date())));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [todayKey]);

  const today = useMemo(() => parseLocalDateIso(todayKey) || startOfLocalDay(new Date()), [todayKey]);
  const todayIso = todayKey;
  const yesterdayIso = useMemo(() => formatLocalDateIso(addDays(today, -1)), [today]);
  // Align with backend's strict 90*24h window from Date.now(): (maxDaysBack - 1) local days before today's midnight
  // guarantees every selectable date is < maxDaysBack*24h old regardless of current hour of day.
  const effectiveDaysBack = Math.max(1, maxDaysBack - 1);
  const minDate = useMemo(() => addDays(today, -effectiveDaysBack), [today, effectiveDaysBack]);
  const minDateIso = useMemo(() => formatLocalDateIso(minDate), [minDate]);

  const selectedDate = useMemo(() => {
    const parsed = parseLocalDateIso(value);
    if (!parsed) return today;
    if (parsed.getTime() > today.getTime()) return today;
    if (parsed.getTime() < minDate.getTime()) return minDate;
    return parsed;
  }, [value, today, minDate]);

  const selectedIso = useMemo(() => formatLocalDateIso(selectedDate), [selectedDate]);

  const [viewYear, setViewYear] = useState(() => selectedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => selectedDate.getMonth());
  const [slideDir, setSlideDir] = useState<'l' | 'r' | null>(null);
  const [animKey, setAnimKey] = useState(0);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const selRef = useRef<HTMLDivElement | null>(null);
  const selVisibleRef = useRef(false);
  const pendingFocusIsoRef = useRef<string | null>(null);

  // Clamp out-of-range external values to [minDate, today]
  useEffect(() => {
    const parsed = parseLocalDateIso(value);
    if (!parsed) return;
    if (parsed.getTime() > today.getTime()) {
      onChange(todayIso);
    } else if (parsed.getTime() < minDate.getTime()) {
      onChange(minDateIso);
    }
  }, [value, today, todayIso, minDate, minDateIso, onChange]);

  const canGoPrevMonth = useMemo(() => {
    const prevMonthEnd = new Date(viewYear, viewMonth, 0); // last day of previous month
    return prevMonthEnd.getTime() >= minDate.getTime();
  }, [viewYear, viewMonth, minDate]);

  const canGoNextMonth = useMemo(() => {
    // Strictly lock next month if we are already on today's month or later
    return viewYear < today.getFullYear() || (viewYear === today.getFullYear() && viewMonth < today.getMonth());
  }, [viewYear, viewMonth, today]);

  const navigateMonth = useCallback(
    (delta: -1 | 1) => {
      if (delta === -1 && !canGoPrevMonth) return;
      if (delta === 1 && !canGoNextMonth) return;
      const next = new Date(viewYear, viewMonth + delta, 1);
      setSlideDir(delta === 1 ? 'l' : 'r');
      setAnimKey((k) => k + 1);
      setViewYear(next.getFullYear());
      setViewMonth(next.getMonth());
    },
    [canGoPrevMonth, canGoNextMonth, viewYear, viewMonth]
  );

  const jumpToDate = useCallback(
    (target: Date, focusCell = false) => {
      const clampedMs = Math.min(today.getTime(), Math.max(minDate.getTime(), startOfLocalDay(target).getTime()));
      const clamped = new Date(clampedMs);
      const nextIso = formatLocalDateIso(clamped);

      const targetYear = clamped.getFullYear();
      const targetMonth = clamped.getMonth();
      if (targetYear !== viewYear || targetMonth !== viewMonth) {
        const isLater = targetYear > viewYear || (targetYear === viewYear && targetMonth > viewMonth);
        setSlideDir(isLater ? 'l' : 'r');
        setAnimKey((k) => k + 1);
        setViewYear(targetYear);
        setViewMonth(targetMonth);
      }
      if (focusCell) {
        pendingFocusIsoRef.current = nextIso;
      }
      onChange(nextIso);
    },
    [today, minDate, viewYear, viewMonth, onChange]
  );

  // Build 7x6 (42 cells) calendar grid
  const cells = useMemo<CalendarCell[]>(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay(); // 0 = Sun
    const gridStart = new Date(viewYear, viewMonth, 1 - startWeekday);

    const list: CalendarCell[] = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = formatLocalDateIso(d);
      const ms = d.getTime();
      const isFuture = ms > today.getTime();
      const isTooOld = ms < minDate.getTime();
      list.push({
        date: d,
        iso,
        day: d.getDate(),
        inCurrentMonth: d.getMonth() === viewMonth && d.getFullYear() === viewYear,
        isToday: iso === todayIso,
        isFuture,
        isDisabled: isFuture || isTooOld,
      });
    }
    return list;
  }, [viewYear, viewMonth, today, minDate, todayIso]);

  // Determine which cell receives tabIndex=0 so the grid stays keyboard-reachable even when viewing another month
  const focusableIso = useMemo(() => {
    if (cells.some((c) => c.iso === selectedIso && !c.isDisabled)) {
      return selectedIso;
    }
    const firstInMonth = cells.find((c) => c.inCurrentMonth && !c.isDisabled);
    if (firstInMonth) return firstInMonth.iso;
    const firstAny = cells.find((c) => !c.isDisabled);
    return firstAny ? firstAny.iso : '';
  }, [cells, selectedIso]);

  // Reset visibility tracker whenever grid remounts on month change
  useLayoutEffect(() => {
    selVisibleRef.current = false;
  }, [animKey]);

  // Position the spring-sliding .u431-sel circle over the selected day button
  const syncSelectionIndicator = useCallback(() => {
    const grid = gridRef.current;
    const sel = selRef.current;
    if (!grid || !sel) return;

    const btn = grid.querySelector<HTMLButtonElement>(`button[data-iso="${selectedIso}"]`);
    if (!btn) {
      selVisibleRef.current = false;
      sel.style.setProperty('--ss', '0');
      return;
    }

    const size = Math.min(btn.offsetWidth, btn.offsetHeight);
    const x = btn.offsetLeft + (btn.offsetWidth - size) / 2;
    const y = btn.offsetTop + (btn.offsetHeight - size) / 2;

    if (!selVisibleRef.current) {
      // Snap position first without animating from (0, 0), then pop in at the target cell
      sel.style.transition = 'none';
      sel.style.setProperty('--sx', `${x}px`);
      sel.style.setProperty('--sy', `${y}px`);
      sel.style.setProperty('--sw', `${size}px`);
      sel.style.setProperty('--sh', `${size}px`);
      sel.style.setProperty('--ss', '0');
      void sel.offsetWidth;
      sel.style.transition = '';
      sel.style.setProperty('--ss', '1');
      selVisibleRef.current = true;
    } else {
      sel.style.setProperty('--sx', `${x}px`);
      sel.style.setProperty('--sy', `${y}px`);
      sel.style.setProperty('--sw', `${size}px`);
      sel.style.setProperty('--sh', `${size}px`);
      sel.style.setProperty('--ss', '1');
    }
  }, [selectedIso]);

  useLayoutEffect(() => {
    syncSelectionIndicator();
    if (pendingFocusIsoRef.current && gridRef.current) {
      const targetIso = pendingFocusIsoRef.current;
      pendingFocusIsoRef.current = null;
      const btn = gridRef.current.querySelector<HTMLButtonElement>(`button[data-iso="${targetIso}"]`);
      if (btn && !btn.disabled) {
        btn.focus();
      }
    }
  }, [syncSelectionIndicator, viewYear, viewMonth, animKey]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncSelectionIndicator();
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [syncSelectionIndicator]);

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const activeIso =
      e.target instanceof HTMLElement ? e.target.getAttribute('data-iso') : null;
    const baseDate = (activeIso && parseLocalDateIso(activeIso)) || selectedDate;

    let target: Date | null = null;
    switch (e.key) {
      case 'ArrowLeft':
        target = addDays(baseDate, -1);
        break;
      case 'ArrowRight':
        target = addDays(baseDate, 1);
        break;
      case 'ArrowUp':
        target = addDays(baseDate, -7);
        break;
      case 'ArrowDown':
        target = addDays(baseDate, 7);
        break;
      case 'Home':
        target = addDays(baseDate, -baseDate.getDay());
        break;
      case 'End':
        target = addDays(baseDate, 6 - baseDate.getDay());
        break;
      case 'PageUp':
        target = addMonthsClamped(baseDate, -1);
        break;
      case 'PageDown':
        target = addMonthsClamped(baseDate, 1);
        break;
      default:
        return;
    }
    e.preventDefault();
    if (target) {
      jumpToDate(target, true);
    }
  };

  const monthLabel = isVi
    ? `${MONTHS_VI[viewMonth]}, ${viewYear}`
    : `${MONTHS_EN[viewMonth]} ${viewYear}`;

  const weekdays = isVi ? WEEKDAYS_VI : WEEKDAYS_EN;

  const selectedReadable = useMemo(() => {
    return selectedDate.toLocaleDateString(isVi ? 'vi-VN' : 'en-US', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }, [selectedDate, isVi]);

  return (
    <div
      className="u431"
      role="application"
      aria-label={isVi ? 'Chọn ngày chấm công bù' : 'Select makeup attendance date'}
    >
      {/* Header: Month/Year + Prev/Next */}
      <div className="u431-hd">
        <div className="u431-title" aria-live="polite">
          {monthLabel}
        </div>
        <div className="u431-nav-group">
          <button
            type="button"
            className="u431-nav"
            onClick={() => navigateMonth(-1)}
            disabled={!canGoPrevMonth}
            aria-label={isVi ? 'Tháng trước' : 'Previous month'}
            title={isVi ? 'Tháng trước' : 'Previous month'}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M10 3.5L5.5 8L10 12.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="u431-nav"
            onClick={() => navigateMonth(1)}
            disabled={!canGoNextMonth}
            aria-label={isVi ? 'Tháng sau (khóa ngày tương lai)' : 'Next month (future locked)'}
            title={
              canGoNextMonth
                ? isVi
                  ? 'Tháng sau'
                  : 'Next month'
                : isVi
                  ? 'Không thể chọn ngày tương lai'
                  : 'Future dates are locked'
            }
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M6 3.5L10.5 8L6 12.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Quick past/today shortcuts + no-future badge */}
      <div className="u431-quick">
        <div className="u431-quick-btns">
          <button
            type="button"
            className={`u431-quick-btn ${selectedIso === yesterdayIso ? 'is-active' : ''}`}
            onClick={() => jumpToDate(addDays(today, -1))}
          >
            {isVi ? 'Hôm qua' : 'Yesterday'}
          </button>
          <button
            type="button"
            className={`u431-quick-btn ${selectedIso === todayIso ? 'is-active' : ''}`}
            onClick={() => jumpToDate(today)}
          >
            {isVi ? 'Hôm nay' : 'Today'}
          </button>
        </div>
        <span className="u431-limit-pill">
          {isVi ? '≤ Hôm nay' : '≤ Today'}
        </span>
      </div>

      {/* Weekday header */}
      <div className="u431-wd" aria-hidden="true">
        {weekdays.map((wd) => (
          <span key={wd}>{wd}</span>
        ))}
      </div>

      {/* 7x6 Calendar grid with spring-sliding .u431-sel */}
      <div className="u431-stage">
        <div
          key={animKey}
          ref={gridRef}
          role="grid"
          aria-label={monthLabel}
          onKeyDown={handleGridKeyDown}
          className={`u431-grid${slideDir === 'l' ? ' is-l' : slideDir === 'r' ? ' is-r' : ''}`}
        >
          <div ref={selRef} className="u431-sel" aria-hidden="true" />
          {cells.map((cell) => {
            const isSelected = cell.iso === selectedIso;
            return (
              <button
                key={cell.iso}
                type="button"
                role="gridcell"
                data-iso={cell.iso}
                disabled={cell.isDisabled}
                aria-disabled={cell.isDisabled ? 'true' : undefined}
                aria-selected={isSelected}
                aria-current={cell.isToday ? 'date' : undefined}
                tabIndex={cell.iso === focusableIso ? 0 : -1}
                onClick={() => {
                  if (!cell.isDisabled) {
                    jumpToDate(cell.date);
                  }
                }}
                title={
                  cell.isFuture
                    ? isVi
                      ? 'Không thể chấm trước ngày tương lai'
                      : 'Cannot log future dates'
                    : cell.isDisabled
                      ? isVi
                        ? `Chỉ hỗ trợ chấm bù trong ${maxDaysBack} ngày gần nhất`
                        : `Only past ${maxDaysBack} days allowed`
                      : cell.iso
                }
                className={[
                  'u431-day',
                  !cell.inCurrentMonth ? 'is-out' : '',
                  isSelected ? 'is-sel' : '',
                  cell.isFuture ? 'is-future' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected date footer */}
      <div className="u431-ft">
        <span>{isVi ? 'Ngày chấm bù đã chọn:' : 'Selected makeup date:'}</span>
        <span className="u431-ft-date">{selectedReadable}</span>
      </div>
    </div>
  );
};
