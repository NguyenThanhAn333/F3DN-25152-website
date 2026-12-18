import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AttendanceDepartment, AttendanceSessionItem } from '../../types/attendance';
import { formatLocalDateIso, parseLocalDateIso } from './AttendanceCalendarU431';
import './attendance-session-u279.css';

export interface AttendanceSessionPickerU279Props {
  /** Available standard sessions (filtered for the member's department) */
  sessions: AttendanceSessionItem[];
  /** Currently selected sessionId ('' = Flexible / Free Shift) */
  value: string;
  /** Callback when user confirms a session (or '' for Free Shift) */
  onChange: (sessionId: string) => void;
  /** Bilingual flag (Vietnamese / English) */
  isVi: boolean;
  /** Live check-in (Today) or Makeup attendance (Past/Today) */
  mode?: 'live' | 'makeup';
  /** Anchor YYYY-MM-DD date (e.g. makeupDate in makeup mode) */
  focusDate?: string;
}

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FREE_SHIFT_KEY = '__free__';

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
}

function getSessionDateIso(session: AttendanceSessionItem): string | null {
  const d = new Date(session.startTime);
  if (Number.isNaN(d.getTime())) return null;
  return formatLocalDateIso(d);
}

function formatTimeHHmm(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatSessionRange(session: AttendanceSessionItem): string {
  const start = formatTimeHHmm(session.startTime);
  const end = formatTimeHHmm(session.endTime);
  if (start && end) return `${start}–${end}`;
  return start || end || '--:--';
}

function formatShortDate(iso: string, isVi: boolean): string {
  const d = parseLocalDateIso(iso);
  if (!d) return iso;
  if (isVi) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${MONTHS_SHORT_EN[d.getMonth()]} ${d.getDate()}`;
}

function getScopeLabel(scope: 'all' | AttendanceDepartment, isVi: boolean): string {
  if (scope === 'all') return isVi ? 'Toàn đội' : 'All Team';
  if (scope === 'tech') return isVi ? 'Tech' : 'Tech';
  return isVi ? 'Non-Tech' : 'Non-Tech';
}

function getScopeClass(scope: 'all' | AttendanceDepartment): string {
  if (scope === 'tech') return 'is-tech';
  if (scope === 'non-tech') return 'is-non-tech';
  return '';
}

interface DayChip {
  iso: string;
  date: Date;
  weekdayShort: string;
  dayNum: number;
  isToday: boolean;
  sessionCount: number;
  hasSessions: boolean;
  isDisabled: boolean;
}

export const AttendanceSessionPickerU279: React.FC<AttendanceSessionPickerU279Props> = ({
  sessions,
  value,
  onChange,
  isVi,
  mode = 'live',
  focusDate,
}) => {
  const [todayKey, setTodayKey] = useState(() => formatLocalDateIso(startOfLocalDay(new Date())));

  // Roll over todayKey automatically if the page stays open past local midnight
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = window.setTimeout(() => {
      setTodayKey(formatLocalDateIso(startOfLocalDay(new Date())));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [todayKey]);

  const todayDate = useMemo(() => parseLocalDateIso(todayKey) || startOfLocalDay(new Date()), [todayKey]);

  // Filter out archived or malformed sessions and sort chronologically
  const validSessions = useMemo(() => {
    return sessions
      .filter((s) => !s.archived && !Number.isNaN(Date.parse(s.startTime)))
      .slice()
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  }, [sessions]);

  // Group sessions by local YYYY-MM-DD
  const sessionsByDate = useMemo(() => {
    const map = new Map<string, AttendanceSessionItem[]>();
    for (const s of validSessions) {
      const iso = getSessionDateIso(s);
      if (!iso) continue;
      const list = map.get(iso);
      if (list) list.push(s);
      else map.set(iso, [s]);
    }
    return map;
  }, [validSessions]);

  const selectedSession = useMemo(
    () => (value ? validSessions.find((s) => s.id === value) ?? null : null),
    [validSessions, value]
  );

  const selectedSessionDateIso = useMemo(
    () => (selectedSession ? getSessionDateIso(selectedSession) : null),
    [selectedSession]
  );

  const anchorIso = useMemo(() => {
    if (mode === 'makeup' && focusDate && parseLocalDateIso(focusDate)) {
      return focusDate > todayKey ? todayKey : focusDate;
    }
    return todayKey;
  }, [mode, focusDate, todayKey]);

  const [activeDayIso, setActiveDayIso] = useState<string>(() => selectedSessionDateIso || anchorIso);
  const [livePageIndex, setLivePageIndex] = useState<number>(0);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<boolean>(false);
  const [confirmAnimKey, setConfirmAnimKey] = useState<number>(0);

  const lastCommittedRef = useRef<string>(value);
  const prevFocusDateRef = useRef<string | undefined>(focusDate);

  // If external `value` points to a session that was deleted/archived/filtered out, reset cleanly
  useEffect(() => {
    if (value && !selectedSession) {
      lastCommittedRef.current = '';
      setConfirmed(false);
      setExpandedKey(null);
      onChange('');
    }
  }, [value, selectedSession, onChange]);

  // Sync when `focusDate` (e.g. makeupDate) changes from parent calendar
  useEffect(() => {
    if (mode === 'makeup' && focusDate && focusDate !== prevFocusDateRef.current) {
      prevFocusDateRef.current = focusDate;
      const clamped = focusDate > todayKey ? todayKey : focusDate;
      if (parseLocalDateIso(clamped)) {
        setActiveDayIso(clamped);
        setExpandedKey(null);
        // Let the member see sessions on the newly picked makeup date
        setConfirmed(false);
        // Clear stale session selection from a different day so form doesn't submit mismatched sessionId
        if (value && selectedSessionDateIso && selectedSessionDateIso !== clamped) {
          lastCommittedRef.current = '';
          onChange('');
        }
      }
    }
  }, [mode, focusDate, todayKey, value, selectedSessionDateIso, onChange]);

  // Sync when `value` changes externally (e.g. admin creates & selects a session or parent resets)
  useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      setExpandedKey(null);
      if (value && selectedSessionDateIso) {
        setActiveDayIso(selectedSessionDateIso);
      } else if (!value) {
        setConfirmed(false);
      }
    }
  }, [value, selectedSessionDateIso]);

  // Build ordered candidate dates for Live mode (so > 5 distinct session dates are all reachable via paging)
  const liveAllDates = useMemo<string[]>(() => {
    if (mode === 'makeup') return [];
    const isoSet = new Set<string>();
    isoSet.add(todayKey);
    if (selectedSessionDateIso) {
      isoSet.add(selectedSessionDateIso);
    }
    for (const iso of sessionsByDate.keys()) {
      isoSet.add(iso);
    }
    let offset = 1;
    while (isoSet.size < 5 && offset <= 10) {
      isoSet.add(formatLocalDateIso(addDays(todayDate, offset)));
      offset += 1;
    }
    return Array.from(isoSet).sort();
  }, [mode, todayKey, todayDate, selectedSessionDateIso, sessionsByDate]);

  const liveTotalPages = useMemo(
    () => (mode === 'live' ? Math.max(1, Math.ceil(liveAllDates.length / 5)) : 1),
    [mode, liveAllDates.length]
  );

  // Keep livePageIndex aligned if activeDayIso is outside the currently displayed 5-day window
  useEffect(() => {
    if (mode !== 'live' || liveAllDates.length === 0) return;
    const clampedPage = Math.min(livePageIndex, Math.max(0, liveTotalPages - 1));
    const start = clampedPage * 5;
    const currentWindow =
      start + 5 > liveAllDates.length && liveAllDates.length >= 5
        ? liveAllDates.slice(liveAllDates.length - 5)
        : liveAllDates.slice(start, start + 5);
    if (currentWindow.includes(activeDayIso)) {
      if (clampedPage !== livePageIndex) setLivePageIndex(clampedPage);
      return;
    }
    const idx = liveAllDates.indexOf(activeDayIso);
    if (idx >= 0) {
      setLivePageIndex(Math.floor(idx / 5));
    } else {
      const todayIdx = liveAllDates.indexOf(todayKey);
      setLivePageIndex(todayIdx >= 0 ? Math.floor(todayIdx / 5) : 0);
    }
  }, [mode, liveAllDates, livePageIndex, liveTotalPages, activeDayIso, todayKey]);

  // Build the visible 5-day strip (.u279-ds)
  const dayChips = useMemo<DayChip[]>(() => {
    let sortedIsos: string[];

    if (mode === 'makeup') {
      const isoSet = new Set<string>();
      const anchorDate = parseLocalDateIso(anchorIso) || todayDate;
      // 5-day window centered around anchorDate, clamped so no day is > today
      let endDate = addDays(anchorDate, 2);
      if (formatLocalDateIso(endDate) > todayKey) {
        endDate = todayDate;
      }
      for (let i = 4; i >= 0; i -= 1) {
        isoSet.add(formatLocalDateIso(addDays(endDate, -i)));
      }
      // Guarantee anchorIso is present even if anchorDate is > 4 days before today
      if (!isoSet.has(anchorIso)) {
        isoSet.clear();
        for (let i = -2; i <= 2; i += 1) {
          const d = addDays(anchorDate, i);
          const iso = formatLocalDateIso(d);
          if (iso <= todayKey) isoSet.add(iso);
        }
        let cursor = addDays(anchorDate, -3);
        while (isoSet.size < 5) {
          isoSet.add(formatLocalDateIso(cursor));
          cursor = addDays(cursor, -1);
        }
      }
      // If selected session is on another valid past/today date, ensure it's reachable
      if (selectedSessionDateIso && selectedSessionDateIso <= todayKey && !isoSet.has(selectedSessionDateIso)) {
        const sorted = Array.from(isoSet).sort();
        const toDrop = sorted.find((iso) => iso !== anchorIso);
        if (toDrop) isoSet.delete(toDrop);
        isoSet.add(selectedSessionDateIso);
      }
      sortedIsos = Array.from(isoSet).sort();
    } else {
      const clampedPage = Math.min(livePageIndex, Math.max(0, liveTotalPages - 1));
      const start = clampedPage * 5;
      const slice = liveAllDates.slice(start, start + 5);
      // If the last page has fewer than 5 dates, backfill from earlier dates so the 5-col strip stays balanced
      if (slice.length < 5 && liveAllDates.length >= 5) {
        sortedIsos = liveAllDates.slice(liveAllDates.length - 5);
      } else {
        sortedIsos = slice;
      }
    }

    const weekdays = isVi ? WEEKDAYS_VI : WEEKDAYS_EN;

    return sortedIsos.map((iso) => {
      const date = parseLocalDateIso(iso) || todayDate;
      const daySessions = sessionsByDate.get(iso) || [];
      return {
        iso,
        date,
        weekdayShort: weekdays[date.getDay()],
        dayNum: date.getDate(),
        isToday: iso === todayKey,
        sessionCount: daySessions.length,
        hasSessions: daySessions.length > 0,
        isDisabled: mode === 'makeup' && iso > todayKey,
      };
    });
  }, [mode, anchorIso, todayDate, todayKey, selectedSessionDateIso, sessionsByDate, isVi, liveAllDates, livePageIndex, liveTotalPages]);

  const handleLivePageStep = (delta: -1 | 1) => {
    const nextPage = Math.max(0, Math.min(liveTotalPages - 1, livePageIndex + delta));
    if (nextPage === livePageIndex) return;
    setLivePageIndex(nextPage);
    const start = nextPage * 5;
    const pageOwnDates = liveAllDates.slice(start, start + 5);
    const firstWithSessions = pageOwnDates.find((iso) => (sessionsByDate.get(iso)?.length ?? 0) > 0);
    const nextActive = firstWithSessions || pageOwnDates[0];
    if (nextActive) {
      setActiveDayIso(nextActive);
      setExpandedKey(null);
    }
  };

  // Keep activeDayIso inside the visible strip if the strip shifted
  useEffect(() => {
    if (!dayChips.some((d) => d.iso === activeDayIso)) {
      const fallback = dayChips.find((d) => d.iso === anchorIso) || dayChips[0];
      if (fallback) setActiveDayIso(fallback.iso);
    }
  }, [dayChips, activeDayIso, anchorIso]);

  const activeDaySessions = useMemo(
    () => sessionsByDate.get(activeDayIso) || [],
    [sessionsByDate, activeDayIso]
  );

  const totalAvailableCount = validSessions.length;

  const handleDaySelect = (iso: string) => {
    setActiveDayIso(iso);
    setExpandedKey(null);
  };

  const handleToggleRow = (rowKey: string) => {
    setExpandedKey((prev) => (prev === rowKey ? null : rowKey));
  };

  const handleConfirmRow = (rowKey: string) => {
    const nextSessionId = rowKey === FREE_SHIFT_KEY ? '' : rowKey;
    lastCommittedRef.current = nextSessionId;
    onChange(nextSessionId);
    setExpandedKey(null);
    setConfirmed(true);
    setConfirmAnimKey((k) => k + 1);
  };

  const handleChangeSelection = () => {
    setConfirmed(false);
    setExpandedKey(null);
  };

  return (
    <div className="u279" role="region" aria-label={isVi ? 'Chọn buổi làm việc' : 'Select work session'}>
      {/* Header (.u279-hd) */}
      <div className="u279-hd">
        <div className="u279-hd-copy">
          <div className="u279-title">
            {isVi ? 'Chọn buổi làm việc / Ca chấm công' : 'Select Work Session / Shift'}
          </div>
          <div className="u279-sub">
            {totalAvailableCount > 0
              ? isVi
                ? `${totalAvailableCount} buổi chuẩn khả dụng · Luôn có Ca tự do linh hoạt`
                : `${totalAvailableCount} standard session${totalAvailableCount > 1 ? 's' : ''} available · Free shift always open`
              : isVi
                ? 'Chưa có buổi chuẩn · Luôn có Ca tự do linh hoạt'
                : 'No standard sessions · Flexible shift always open'}
          </div>
        </div>
        <span className={`u279-count-pill${totalAvailableCount > 0 ? ' has-sessions' : ''}`}>
          {totalAvailableCount > 0
            ? isVi
              ? `${totalAvailableCount} buổi`
              : `${totalAvailableCount} open`
            : isVi
              ? 'Ca tự do'
              : 'Flexible'}
        </span>
      </div>

      {confirmed ? (
        /* Confirmed State (.u279-dn) */
        <div className="u279-dn" role="status" aria-live="polite" key={confirmAnimKey}>
          <div className="u279-dn-ico" aria-hidden="true">
            <svg className="u279-dn-svg" viewBox="0 0 48 48">
              <circle className="u279-dn-circle" cx="24" cy="24" r="21" />
              <path className="u279-dn-check" d="M15 24.5L21.2 30.6L33.5 18.2" />
            </svg>
          </div>
          <div className="u279-dn-label">
            {isVi ? 'Đã xác nhận ca chấm công' : 'Work Session Confirmed'}
          </div>
          <div className="u279-dn-summary">
            {selectedSession
              ? `${selectedSession.title} · ${formatSessionRange(selectedSession)}`
              : isVi
                ? 'Ca tự do (linh hoạt)'
                : 'Flexible / Free Shift'}
          </div>
          <div className="u279-dn-meta">
            {selectedSession ? (
              <>
                <span>
                  {formatShortDate(getSessionDateIso(selectedSession) || activeDayIso, isVi)}
                </span>
                <span aria-hidden="true">·</span>
                <span className={`u279-scope ${getScopeClass(selectedSession.departmentScope)}`}>
                  {getScopeLabel(selectedSession.departmentScope, isVi)}
                </span>
              </>
            ) : (
              <span>
                {isVi
                  ? 'Không ràng buộc khung giờ chuẩn · Chấm công linh hoạt'
                  : 'No fixed schedule constraint · Flexible attendance'}
              </span>
            )}
          </div>
          <button type="button" className="u279-chg" onClick={handleChangeSelection}>
            {isVi ? 'Đổi buổi khác' : 'Change'}
          </button>
        </div>
      ) : (
        <>
          {/* Optional date-strip pager when Live mode has > 5 distinct dates */}
          {mode === 'live' && liveTotalPages > 1 && (
            <div className="u279-pager">
              <button
                type="button"
                className="u279-pg-btn"
                disabled={livePageIndex <= 0}
                onClick={() => handleLivePageStep(-1)}
                aria-label={isVi ? 'Các ngày trước' : 'Previous dates'}
              >
                ‹ {isVi ? 'Trước' : 'Prev'}
              </button>
              <span className="u279-pg-info">
                {dayChips.length > 0
                  ? `${formatShortDate(dayChips[0].iso, isVi)} – ${formatShortDate(dayChips[dayChips.length - 1].iso, isVi)}`
                  : ''}
              </span>
              <button
                type="button"
                className="u279-pg-btn"
                disabled={livePageIndex >= liveTotalPages - 1}
                onClick={() => handleLivePageStep(1)}
                aria-label={isVi ? 'Các ngày tiếp theo' : 'Next dates'}
              >
                {isVi ? 'Sau' : 'Next'} ›
              </button>
            </div>
          )}

          {/* Date Strip (.u279-ds) */}
          <div className="u279-ds" role="group" aria-label={isVi ? 'Chọn ngày' : 'Select date'}>
            {dayChips.map((day) => {
              const isSelected = day.iso === activeDayIso;
              const chipClass = [
                'u279-dy',
                isSelected ? 'is-on' : '',
                !day.hasSessions && !isSelected ? 'is-empty' : '',
                day.isDisabled ? 'is-off' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={day.iso}
                  type="button"
                  disabled={day.isDisabled}
                  className={chipClass}
                  aria-pressed={isSelected}
                  aria-label={`${day.weekdayShort} ${formatShortDate(day.iso, isVi)}${
                    day.hasSessions
                      ? isVi
                        ? `, ${day.sessionCount} buổi chuẩn`
                        : `, ${day.sessionCount} standard session${day.sessionCount > 1 ? 's' : ''}`
                      : isVi
                        ? ', chỉ có ca tự do'
                        : ', flexible shift only'
                  }`}
                  onClick={() => handleDaySelect(day.iso)}
                >
                  {day.isToday && <span className="u279-today-ring" aria-hidden="true" />}
                  <span className="u279-dy-wk">{day.weekdayShort}</span>
                  <span className="u279-dy-num">{day.dayNum}</span>
                  <span className="u279-dy-meta" aria-hidden="true">
                    {day.hasSessions ? <span className="u279-dot" /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Slot / Session List (.u279-ls) */}
          <div
            className="u279-ls"
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
          >
            {/* Always-available Free Shift row */}
            {(() => {
              const isExpanded = expandedKey === FREE_SHIFT_KEY;
              const isCurrent = value === '';
              return (
                <div className={`u279-rw${isExpanded ? ' is-on' : ''}`}>
                  <button
                    type="button"
                    className={`u279-tm${isCurrent ? ' is-current' : ''}`}
                    aria-expanded={isExpanded}
                    onClick={() => handleToggleRow(FREE_SHIFT_KEY)}
                  >
                    <span className="u279-tm-main">
                      <span className="u279-tm-top">
                        <span className="u279-tm-time is-free">
                          {isVi ? 'Linh hoạt' : 'Flexible'}
                        </span>
                      </span>
                      <span className="u279-tm-name">
                        {isVi ? 'Ca tự do (linh hoạt)' : 'Flexible / Free Shift'}
                      </span>
                    </span>
                    <span className="u279-tm-badges">
                      {isCurrent && (
                        <span className="u279-cur-tag">{isVi ? 'Đang chọn' : 'Selected'}</span>
                      )}
                      <span className="u279-scope is-free">{isVi ? 'Tự do' : 'Anytime'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="u279-ok"
                    tabIndex={isExpanded ? 0 : -1}
                    aria-hidden={!isExpanded}
                    onClick={() => handleConfirmRow(FREE_SHIFT_KEY)}
                  >
                    {isVi ? 'Xác nhận' : 'Confirm'}
                  </button>
                </div>
              );
            })()}

            {/* Standard sessions on the active day */}
            {activeDaySessions.map((session) => {
              const isExpanded = expandedKey === session.id;
              const isCurrent = value === session.id;
              const rangeLabel = formatSessionRange(session);
              const scopeLabel = getScopeLabel(session.departmentScope, isVi);
              const scopeClass = getScopeClass(session.departmentScope);

              return (
                <div key={session.id} className={`u279-rw${isExpanded ? ' is-on' : ''}`}>
                  <button
                    type="button"
                    className={`u279-tm${isCurrent ? ' is-current' : ''}`}
                    aria-expanded={isExpanded}
                    onClick={() => handleToggleRow(session.id)}
                  >
                    <span className="u279-tm-main">
                      <span className="u279-tm-top">
                        <span className="u279-tm-time">{rangeLabel}</span>
                      </span>
                      <span className="u279-tm-name" title={session.title}>
                        {session.title}
                      </span>
                    </span>
                    <span className="u279-tm-badges">
                      {isCurrent && (
                        <span className="u279-cur-tag">{isVi ? 'Đang chọn' : 'Selected'}</span>
                      )}
                      <span className={`u279-scope ${scopeClass}`}>{scopeLabel}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="u279-ok"
                    tabIndex={isExpanded ? 0 : -1}
                    aria-hidden={!isExpanded}
                    onClick={() => handleConfirmRow(session.id)}
                  >
                    {isVi ? 'Xác nhận' : 'Confirm'}
                  </button>
                </div>
              );
            })}

            {activeDaySessions.length === 0 && (
              <div className="u279-empty-note">
                {totalAvailableCount > 0
                  ? isVi
                    ? `Ngày ${formatShortDate(activeDayIso, true)} không có buổi chuẩn — chọn ngày có chấm xanh hoặc bấm Ca tự do.`
                    : `No standard sessions on ${formatShortDate(activeDayIso, false)} — tap a green-dot date or pick Free Shift.`
                  : isVi
                    ? 'Hiện chưa có buổi họp/Lab chuẩn nào được mở — bạn có thể chấm công theo Ca tự do ở trên.'
                    : 'No standard sessions scheduled yet — you can check in with the Flexible Shift above.'}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
