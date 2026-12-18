import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AttendanceDepartment, AttendanceSessionItem } from '../../types/attendance';
import { formatLocalDateIso, parseLocalDateIso } from './AttendanceCalendarU431';
import './attendance-session-u279.css';

export interface AttendanceTimeSlotSelection {
  sessionId: string;
  label: string;
  startTime?: string;
  endTime?: string;
}

export interface AttendanceSessionPickerU279Props {
  /** Available standard sessions (filtered for the member's department) */
  sessions: AttendanceSessionItem[];
  /** Currently selected sessionId ('' = Preset Time Slot or Flexible / Free Shift) */
  value: string;
  /** Callback when user confirms a session (or '' for Preset / Free Shift) */
  onChange: (sessionId: string) => void;
  /** Optional rich callback with slot label and HH:mm start/end times */
  onSelectTimeSlot?: (slot: AttendanceTimeSlotSelection) => void;
  /** Bilingual flag (Vietnamese / English) */
  isVi: boolean;
  /** Live check-in (Today only) or Makeup attendance (locked to focusDate <= today) */
  mode?: 'live' | 'makeup';
  /** Anchor YYYY-MM-DD date (e.g. makeupDate in makeup mode) */
  focusDate?: string;
}

interface PresetWorkSlot {
  id: string;
  startTime: string;
  endTime: string;
  labelVi: string;
  labelEn: string;
  tagVi: string;
  tagEn: string;
  tier: 'shift' | 'quick';
}

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FREE_SHIFT_KEY = '__free__';

const PRESET_WORK_SLOTS: PresetWorkSlot[] = [
  {
    id: 'slot-morning',
    startTime: '07:30',
    endTime: '11:30',
    labelVi: 'Ca Sáng',
    labelEn: 'Morning Shift',
    tagVi: '4h',
    tagEn: '4h',
    tier: 'shift',
  },
  {
    id: 'slot-midday',
    startTime: '11:30',
    endTime: '13:30',
    labelVi: 'Ca Trưa',
    labelEn: 'Midday Shift',
    tagVi: '2h',
    tagEn: '2h',
    tier: 'shift',
  },
  {
    id: 'slot-afternoon',
    startTime: '13:30',
    endTime: '17:30',
    labelVi: 'Ca Chiều',
    labelEn: 'Afternoon Shift',
    tagVi: '4h',
    tagEn: '4h',
    tier: 'shift',
  },
  {
    id: 'slot-evening',
    startTime: '17:30',
    endTime: '21:30',
    labelVi: 'Ca Tối',
    labelEn: 'Evening Shift',
    tagVi: '4h',
    tagEn: '4h',
    tier: 'shift',
  },
  {
    id: 'slot-quick-08',
    startTime: '08:00',
    endTime: '10:00',
    labelVi: 'Khung sáng linh hoạt',
    labelEn: 'Morning Block',
    tagVi: '2h',
    tagEn: '2h',
    tier: 'quick',
  },
  {
    id: 'slot-quick-14',
    startTime: '14:00',
    endTime: '16:00',
    labelVi: 'Khung chiều linh hoạt',
    labelEn: 'Afternoon Block',
    tagVi: '2h',
    tagEn: '2h',
    tier: 'quick',
  },
  {
    id: 'slot-quick-16',
    startTime: '16:00',
    endTime: '18:00',
    labelVi: 'Khung cuối chiều',
    labelEn: 'Late Afternoon',
    tagVi: '2h',
    tagEn: '2h',
    tier: 'quick',
  },
  {
    id: 'slot-quick-19',
    startTime: '19:00',
    endTime: '21:00',
    labelVi: 'Khung tối linh hoạt',
    labelEn: 'Evening Block',
    tagVi: '2h',
    tagEn: '2h',
    tier: 'quick',
  },
];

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
  if (start && end) return `${start} – ${end}`;
  return start || end || '--:--';
}

function parseHHmmToMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function getCurrentLocalMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function formatShortDate(iso: string, isVi: boolean): string {
  const d = parseLocalDateIso(iso);
  if (!d) return iso;
  if (isVi) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${MONTHS_SHORT_EN[d.getMonth()]} ${d.getDate()}`;
}

function formatWeekdayDate(iso: string, isVi: boolean): string {
  const d = parseLocalDateIso(iso);
  if (!d) return iso;
  const wk = (isVi ? WEEKDAYS_VI : WEEKDAYS_EN)[d.getDay()];
  return `${wk}, ${formatShortDate(iso, isVi)}`;
}

function getScopeLabel(scope: 'all' | AttendanceDepartment, isVi: boolean): string {
  if (scope === 'all') return isVi ? 'Toàn đội' : 'All Team';
  if (scope === 'tech') return 'Tech';
  return 'Non-Tech';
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
  isActive: boolean;
  isDisabled: boolean;
  disabledTooltip: string;
}

export const AttendanceSessionPickerU279: React.FC<AttendanceSessionPickerU279Props> = ({
  sessions,
  value,
  onChange,
  onSelectTimeSlot,
  isVi,
  mode = 'live',
  focusDate,
}) => {
  const [todayKey, setTodayKey] = useState(() => formatLocalDateIso(startOfLocalDay(new Date())));
  const [nowMinutes, setNowMinutes] = useState<number>(() => getCurrentLocalMinutes());

  // Roll over todayKey automatically if the page stays open past local midnight
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = window.setTimeout(() => {
      setTodayKey(formatLocalDateIso(startOfLocalDay(new Date())));
      setNowMinutes(getCurrentLocalMinutes());
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [todayKey]);

  const todayDate = useMemo(() => parseLocalDateIso(todayKey) || startOfLocalDay(new Date()), [todayKey]);

  // Locked active date: Today in Live mode, or clamped focusDate (<= today) in Makeup mode
  const activeDayIso = useMemo(() => {
    if (mode === 'makeup' && focusDate && parseLocalDateIso(focusDate)) {
      return focusDate > todayKey ? todayKey : focusDate;
    }
    return todayKey;
  }, [mode, focusDate, todayKey]);

  const isMakeupToday = mode === 'makeup' && activeDayIso === todayKey;

  // Keep current-time minutes fresh when checking future-ending slots in Makeup mode on Today
  useEffect(() => {
    if (!isMakeupToday) return;
    setNowMinutes(getCurrentLocalMinutes());
    const interval = window.setInterval(() => {
      setNowMinutes(getCurrentLocalMinutes());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [isMakeupToday]);

  const isSlotFutureForMakeup = (endTimeHHmm?: string): boolean => {
    if (!isMakeupToday || !endTimeHHmm) return false;
    const endMins = parseHHmmToMinutes(endTimeHHmm);
    if (endMins === null) return false;
    return endMins > nowMinutes;
  };

  // Filter out archived or malformed sessions and sort chronologically
  const validSessions = useMemo(() => {
    return sessions
      .filter((s) => !s.archived && !Number.isNaN(Date.parse(s.startTime)))
      .slice()
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  }, [sessions]);

  // Standard sessions scheduled on the locked active day
  const activeDaySessions = useMemo(() => {
    return validSessions.filter((s) => getSessionDateIso(s) === activeDayIso);
  }, [validSessions, activeDayIso]);

  // Restrict selectedSession strictly to the locked active day (never leak sessions from other dates)
  const selectedSession = useMemo(
    () => (value ? activeDaySessions.find((s) => s.id === value) ?? null : null),
    [activeDaySessions, value]
  );

  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmedKey, setConfirmedKey] = useState<string | null>(() => (value ? value : null));
  const [confirmed, setConfirmed] = useState<boolean>(false);
  const [confirmAnimKey, setConfirmAnimKey] = useState<number>(0);

  const lastCommittedRef = useRef<string>(value);
  const prevActiveDayRef = useRef<string>(activeDayIso);

  // If external `value` points to a session that was deleted/archived/filtered out, reset cleanly
  useEffect(() => {
    if (value && !selectedSession) {
      lastCommittedRef.current = '';
      setConfirmed(false);
      setConfirmedKey(null);
      setExpandedKey(null);
      onChange('');
    }
  }, [value, selectedSession, onChange]);

  // Reset confirmation when the active day changes (e.g. makeup calendar date changed or midnight rollover)
  useEffect(() => {
    if (activeDayIso !== prevActiveDayRef.current) {
      prevActiveDayRef.current = activeDayIso;
      setExpandedKey(null);
      setConfirmed(false);
      setConfirmedKey(null);
      if (value) {
        const sessionDate = selectedSession ? getSessionDateIso(selectedSession) : null;
        if (!sessionDate || sessionDate !== activeDayIso) {
          lastCommittedRef.current = '';
          onChange('');
        }
      }
    }
  }, [activeDayIso, value, selectedSession, onChange]);

  // Sync when `value` changes externally (e.g. parent resets after submit or selects a session)
  useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      setExpandedKey(null);
      if (value) {
        setConfirmedKey(value);
      } else {
        setConfirmed(false);
        setConfirmedKey(null);
      }
    }
  }, [value]);

  // Build 5-day strip (.u279-ds): 2 days before, activeDayIso, 2 days after
  // Only activeDayIso is enabled; all other 4 days are disabled with diagonal hatch
  const dayChips = useMemo<DayChip[]>(() => {
    const anchorDate = parseLocalDateIso(activeDayIso) || todayDate;
    const weekdays = isVi ? WEEKDAYS_VI : WEEKDAYS_EN;
    const chips: DayChip[] = [];

    for (let offset = -2; offset <= 2; offset += 1) {
      const date = addDays(anchorDate, offset);
      const iso = formatLocalDateIso(date);
      const isActive = iso === activeDayIso;
      const isDisabled = !isActive;

      let disabledTooltip = '';
      if (isDisabled) {
        if (mode === 'live') {
          disabledTooltip = isVi
            ? 'Chỉ được chấm công cho ngày hôm nay'
            : 'Check-in is only allowed for today';
        } else if (iso > todayKey) {
          disabledTooltip = isVi
            ? 'Không thể chấm công cho ngày tương lai'
            : 'Future dates cannot be selected';
        } else {
          disabledTooltip = isVi
            ? 'Đổi ngày chấm bù trên lịch phía trên'
            : 'Change makeup date on the calendar above';
        }
      }

      chips.push({
        iso,
        date,
        weekdayShort: weekdays[date.getDay()],
        dayNum: date.getDate(),
        isToday: iso === todayKey,
        isActive,
        isDisabled,
        disabledTooltip,
      });
    }

    return chips;
  }, [activeDayIso, todayDate, todayKey, isVi, mode]);

  const handleToggleRow = (rowKey: string) => {
    setExpandedKey((prev) => (prev === rowKey ? null : rowKey));
  };

  const handleConfirmStandardSession = (session: AttendanceSessionItem) => {
    const startTime = formatTimeHHmm(session.startTime) || undefined;
    const endTime = formatTimeHHmm(session.endTime) || undefined;
    const label = `${formatSessionRange(session)} · ${session.title}`;
    lastCommittedRef.current = session.id;
    onChange(session.id);
    onSelectTimeSlot?.({
      sessionId: session.id,
      label,
      startTime,
      endTime,
    });
    setConfirmedKey(session.id);
    setExpandedKey(null);
    setConfirmed(true);
    setConfirmAnimKey((k) => k + 1);
  };

  const handleConfirmPresetSlot = (slot: PresetWorkSlot) => {
    const slotTitle = isVi ? slot.labelVi : slot.labelEn;
    const label = `${slot.startTime} – ${slot.endTime} · ${slotTitle}`;
    lastCommittedRef.current = '';
    onChange('');
    onSelectTimeSlot?.({
      sessionId: '',
      label,
      startTime: slot.startTime,
      endTime: slot.endTime,
    });
    setConfirmedKey(slot.id);
    setExpandedKey(null);
    setConfirmed(true);
    setConfirmAnimKey((k) => k + 1);
  };

  const handleConfirmFreeShift = () => {
    const label = isVi ? 'Ca tự do (linh hoạt)' : 'Flexible / Free Shift';
    lastCommittedRef.current = '';
    onChange('');
    onSelectTimeSlot?.({
      sessionId: '',
      label,
    });
    setConfirmedKey(FREE_SHIFT_KEY);
    setExpandedKey(null);
    setConfirmed(true);
    setConfirmAnimKey((k) => k + 1);
  };

  const handleChangeSelection = () => {
    setConfirmed(false);
    setExpandedKey(null);
  };

  // Resolve confirmed display details reactively (stays synced if language toggles)
  const confirmedDisplay = useMemo(() => {
    const dayPrefix = formatWeekdayDate(activeDayIso, isVi);

    if (confirmedKey && confirmedKey !== FREE_SHIFT_KEY) {
      const preset = PRESET_WORK_SLOTS.find((s) => s.id === confirmedKey);
      if (preset) {
        const title = isVi ? preset.labelVi : preset.labelEn;
        return {
          summary: `${dayPrefix} · ${preset.startTime} – ${preset.endTime} (${title})`,
          kind: 'preset' as const,
          durationTag: isVi ? preset.tagVi : preset.tagEn,
        };
      }

      const std = activeDaySessions.find((s) => s.id === confirmedKey) || selectedSession;
      if (std) {
        return {
          summary: `${dayPrefix} · ${formatSessionRange(std)} · ${std.title}`,
          kind: 'standard' as const,
          session: std,
        };
      }
    }

    return {
      summary: `${dayPrefix} · ${isVi ? 'Ca tự do (linh hoạt)' : 'Flexible / Free Shift'}`,
      kind: 'free' as const,
    };
  }, [activeDayIso, confirmedKey, activeDaySessions, selectedSession, isVi]);

  const standardCount = activeDaySessions.length;

  return (
    <div className="u279" role="region" aria-label={isVi ? 'Chọn ngày và khung giờ làm việc' : 'Select date and work shift'}>
      {/* Header (.u279-hd) */}
      <div className="u279-hd">
        <div className="u279-hd-copy">
          <div className="u279-title">
            {isVi ? 'Chọn ngày & khung giờ làm việc' : 'Select Date & Work Shift'}
          </div>
          <div className="u279-sub">
            {mode === 'live'
              ? standardCount > 0
                ? isVi
                  ? `Hôm nay (${formatShortDate(todayKey, true)}) · ${standardCount} buổi chuẩn + khung giờ đội`
                  : `Today (${formatShortDate(todayKey, false)}) · ${standardCount} standard session${standardCount > 1 ? 's' : ''} + team shifts`
                : isVi
                  ? `Chỉ chấm công cho hôm nay (${formatShortDate(todayKey, true)}) · Chọn khung giờ bên dưới`
                  : `Live check-in is locked to today (${formatShortDate(todayKey, false)}) · Pick a shift below`
              : isVi
                ? `Ngày chấm bù ${formatWeekdayDate(activeDayIso, true)} · Bấm khung giờ để tự điền giờ vào/ra`
                : `Makeup date ${formatWeekdayDate(activeDayIso, false)} · Pick a slot to auto-fill times`}
          </div>
        </div>
        <span className="u279-count-pill has-sessions">
          {standardCount > 0
            ? isVi
              ? `${standardCount} buổi chuẩn`
              : `${standardCount} standard`
            : mode === 'live'
              ? isVi
                ? 'Hôm nay'
                : 'Today'
              : formatShortDate(activeDayIso, isVi)}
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
            {isVi ? 'Đã chọn khung giờ làm' : 'Shift time confirmed'}
          </div>
          <div className="u279-dn-summary">{confirmedDisplay.summary}</div>
          <div className="u279-dn-meta">
            {confirmedDisplay.kind === 'standard' ? (
              <>
                <span>{isVi ? 'Buổi chuẩn của đội' : 'Standard team session'}</span>
                <span aria-hidden="true">·</span>
                <span className={`u279-scope ${getScopeClass(confirmedDisplay.session.departmentScope)}`}>
                  {getScopeLabel(confirmedDisplay.session.departmentScope, isVi)}
                </span>
              </>
            ) : confirmedDisplay.kind === 'preset' ? (
              <span>
                {mode === 'makeup'
                  ? isVi
                    ? `Đã tự điền giờ bắt đầu & kết thúc (${confirmedDisplay.durationTag})`
                    : `Auto-filled start & end times (${confirmedDisplay.durationTag})`
                  : isVi
                    ? `Khung giờ làm việc dự kiến (${confirmedDisplay.durationTag})`
                    : `Scheduled work slot (${confirmedDisplay.durationTag})`}
              </span>
            ) : (
              <span>
                {isVi
                  ? 'Không ràng buộc khung giờ cố định · Chấm công linh hoạt'
                  : 'No fixed schedule constraint · Flexible attendance'}
              </span>
            )}
          </div>
          <button type="button" className="u279-chg" onClick={handleChangeSelection}>
            {isVi ? 'Đổi giờ' : 'Change'}
          </button>
        </div>
      ) : (
        <>
          {/* 5-day Date Strip (.u279-ds) — only Today (live) or focusDate (makeup) is enabled */}
          <div
            className="u279-ds"
            role="group"
            aria-label={
              mode === 'live'
                ? isVi
                  ? 'Ngày chấm công (chỉ hôm nay)'
                  : 'Check-in date (today only)'
                : isVi
                  ? 'Ngày chấm bù đang chọn'
                  : 'Selected makeup date'
            }
          >
            {dayChips.map((day) => {
              const chipClass = [
                'u279-dy',
                day.isActive ? 'is-on' : '',
                day.isDisabled ? 'is-off' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={day.iso}
                  type="button"
                  disabled={day.isDisabled}
                  title={day.isDisabled ? day.disabledTooltip : formatWeekdayDate(day.iso, isVi)}
                  className={chipClass}
                  aria-pressed={day.isActive}
                  aria-label={
                    day.isActive
                      ? `${day.weekdayShort} ${formatShortDate(day.iso, isVi)}${
                          day.isToday
                            ? isVi
                              ? ' (Hôm nay)'
                              : ' (Today)'
                            : ''
                        }`
                      : `${day.weekdayShort} ${formatShortDate(day.iso, isVi)} — ${day.disabledTooltip}`
                  }
                >
                  <span className="u279-dy-wk">{day.weekdayShort}</span>
                  <span className="u279-dy-num">{day.dayNum}</span>
                  <span className="u279-dy-meta" aria-hidden="true">
                    {day.isActive ? <span className="u279-dot" /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Work Time Slots & Sessions (.u279-ls) */}
          <div
            className="u279-ls"
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
          >
            {/* Standard sessions created by Admin for this date (shown first) */}
            {activeDaySessions.length > 0 && (
              <>
                <div className="u279-sec-lbl">
                  {isVi ? 'Buổi chuẩn của đội' : 'Standard Team Sessions'}
                </div>
                {activeDaySessions.map((session) => {
                  const sessionEndHHmm = formatTimeHHmm(session.endTime);
                  const isFutureLocked = isSlotFutureForMakeup(sessionEndHHmm);
                  const isExpanded = !isFutureLocked && expandedKey === session.id;
                  const isCurrent = !isFutureLocked && (confirmedKey === session.id || value === session.id);
                  const rangeLabel = formatSessionRange(session);
                  const scopeLabel = getScopeLabel(session.departmentScope, isVi);
                  const scopeClass = getScopeClass(session.departmentScope);

                  return (
                    <div key={session.id} className={`u279-rw${isExpanded ? ' is-on' : ''}`}>
                      <button
                        type="button"
                        disabled={isFutureLocked}
                        title={
                          isFutureLocked
                            ? isVi
                              ? 'Chỉ chấm bù khung giờ đã kết thúc tới thời điểm hiện tại'
                              : 'Only shifts that have already ended can be logged for makeup'
                            : session.title
                        }
                        className={`u279-tm${isCurrent ? ' is-current' : ''}${isFutureLocked ? ' is-disabled' : ''}`}
                        aria-expanded={isExpanded}
                        onClick={() => {
                          if (!isFutureLocked) handleToggleRow(session.id);
                        }}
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
                          {isFutureLocked ? (
                            <span className="u279-scope">
                              {isVi ? 'Chưa kết thúc' : 'In future'}
                            </span>
                          ) : (
                            <>
                              {isCurrent && (
                                <span className="u279-cur-tag">{isVi ? 'Đang chọn' : 'Selected'}</span>
                              )}
                              <span className={`u279-scope ${scopeClass}`}>{scopeLabel}</span>
                            </>
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="u279-ok"
                        disabled={isFutureLocked}
                        tabIndex={isExpanded ? 0 : -1}
                        aria-hidden={!isExpanded}
                        onClick={() => handleConfirmStandardSession(session)}
                      >
                        {isVi ? 'Xác nhận' : 'Confirm'}
                      </button>
                    </div>
                  );
                })}
                <div className="u279-sec-lbl">
                  {isVi ? 'Khung giờ làm việc phổ biến' : 'Common Work Shifts'}
                </div>
              </>
            )}

            {/* Preset Work Shifts & Flexible 2h Slots */}
            {PRESET_WORK_SLOTS.map((slot) => {
              const isFutureLocked = isSlotFutureForMakeup(slot.endTime);
              const isExpanded = !isFutureLocked && expandedKey === slot.id;
              const isCurrent = !isFutureLocked && confirmedKey === slot.id && !value;
              const slotName = isVi ? slot.labelVi : slot.labelEn;
              const slotTag = isVi ? slot.tagVi : slot.tagEn;

              return (
                <div key={slot.id} className={`u279-rw${isExpanded ? ' is-on' : ''}`}>
                  <button
                    type="button"
                    disabled={isFutureLocked}
                    title={
                      isFutureLocked
                        ? isVi
                          ? 'Chỉ chấm bù khung giờ đã kết thúc tới thời điểm hiện tại'
                          : 'Only shifts that have already ended can be logged for makeup'
                        : `${slot.startTime} – ${slot.endTime} · ${slotName}`
                    }
                    className={`u279-tm${isCurrent ? ' is-current' : ''}${isFutureLocked ? ' is-disabled' : ''}`}
                    aria-expanded={isExpanded}
                    onClick={() => {
                      if (!isFutureLocked) handleToggleRow(slot.id);
                    }}
                  >
                    <span className="u279-tm-main">
                      <span className="u279-tm-top">
                        <span className="u279-tm-time">
                          {slot.startTime} – {slot.endTime}
                        </span>
                      </span>
                      <span className="u279-tm-name">{slotName}</span>
                    </span>
                    <span className="u279-tm-badges">
                      {isFutureLocked ? (
                        <span className="u279-scope">
                          {isVi ? 'Chưa kết thúc' : 'In future'}
                        </span>
                      ) : (
                        <>
                          {isCurrent && (
                            <span className="u279-cur-tag">{isVi ? 'Đang chọn' : 'Selected'}</span>
                          )}
                          <span className={`u279-scope${slot.tier === 'shift' ? ' is-tech' : ''}`}>
                            {slotTag}
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="u279-ok"
                    disabled={isFutureLocked}
                    tabIndex={isExpanded ? 0 : -1}
                    aria-hidden={!isExpanded}
                    onClick={() => handleConfirmPresetSlot(slot)}
                  >
                    {isVi ? 'Xác nhận' : 'Confirm'}
                  </button>
                </div>
              );
            })}

            {/* Always-available Free Shift row */}
            {(() => {
              const isExpanded = expandedKey === FREE_SHIFT_KEY;
              const isCurrent = confirmedKey === FREE_SHIFT_KEY && !value;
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
                    onClick={handleConfirmFreeShift}
                  >
                    {isVi ? 'Xác nhận' : 'Confirm'}
                  </button>
                </div>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
};
