import React, { useMemo, useState } from 'react';
import { apiClient, ApiError } from '../../services/apiClient';
import type { ToastItem } from '../../types';
import {
  DEFAULT_TEAM_SLOT_TEMPLATES,
  getDeptScopeLabel,
  getParticipantDeptLabel,
  TEAM_SLOT_META,
  type TeamDepartmentScope,
  type TeamIdentity,
  type TeamRosterItem,
  type TeamScheduleSlot,
  type TeamSlotAttendanceStatus,
  type TeamSlotKey,
  type TeamSlotTemplate,
  type TeamWeeklyStats,
} from '../../types/team';
import { SlotTimeIllust } from './TeamIllustrations';

interface WeeklySchedulePanelProps {
  isVi: boolean;
  me: TeamIdentity;
  today: string;
  weekStart: string;
  weekDays: string[];
  slotTemplates?: TeamSlotTemplate[];
  slots: TeamScheduleSlot[];
  weeklyStats: TeamWeeklyStats;
  roster: TeamRosterItem[];
  loadingWeek: boolean;
  onChangeWeek: (nextWeekStart: string) => void;
  onSlotUpdated: (slot: TeamScheduleSlot, weeklyStats: TeamWeeklyStats) => void;
  onWeekBulkUpdated: (slots: TeamScheduleSlot[], weeklyStats: TeamWeeklyStats) => void;
  onTemplatesUpdated?: (
    slotTemplates: TeamSlotTemplate[],
    slots: TeamScheduleSlot[],
    weeklyStats: TeamWeeklyStats
  ) => void;
  onToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const DAY_LABELS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function addDaysIso(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatDayMonth(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

function formatDateRange(weekDays: string[]): string {
  if (weekDays.length < 7) return '';
  const start = weekDays[0];
  const end = weekDays[6];
  const [y] = end.split('-');
  return `${formatDayMonth(start)} – ${formatDayMonth(end)}/${y}`;
}

function getAttendanceStatusMeta(status: TeamSlotAttendanceStatus, isVi: boolean) {
  switch (status) {
    case 'present':
      return { label: isVi ? 'Có mặt' : 'Present', color: 'var(--green)' };
    case 'late':
      return { label: isVi ? 'Đi muộn' : 'Late', color: 'var(--amber)' };
    case 'excused':
      return { label: isVi ? 'Có phép' : 'Excused', color: 'var(--accent)' };
    case 'absent':
      return { label: isVi ? 'Vắng' : 'Absent', color: 'var(--danger)' };
  }
}

export const WeeklySchedulePanel: React.FC<WeeklySchedulePanelProps> = ({
  isVi,
  me,
  today,
  weekStart,
  weekDays,
  slotTemplates,
  slots,
  weeklyStats,
  roster,
  loadingWeek,
  onChangeWeek,
  onSlotUpdated,
  onWeekBulkUpdated,
  onTemplatesUpdated,
  onToast,
}) => {
  const activeTemplates = useMemo<TeamSlotTemplate[]>(
    () => (slotTemplates && slotTemplates.length > 0 ? slotTemplates : DEFAULT_TEAM_SLOT_TEMPLATES),
    [slotTemplates]
  );

  const getSlotMeta = (slotKey: TeamSlotKey) => {
    const tpl = activeTemplates.find((t) => t.key === slotKey);
    if (tpl) {
      return {
        labelVi: tpl.labelVi,
        labelEn: tpl.labelEn,
        defaultStart: tpl.startTime,
        defaultEnd: tpl.endTime,
      };
    }
    return (
      TEAM_SLOT_META[slotKey] || {
        labelVi: slotKey,
        labelEn: slotKey,
        defaultStart: '13:35',
        defaultEnd: '16:05',
      }
    );
  };

  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Multi-select bulk open/close state (Manager/Admin)
  const [selectMode, setSelectMode] = useState(false);
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([]);

  const selectedSet = useMemo(() => new Set(selectedSlotIds), [selectedSlotIds]);

  const toggleSelectIds = (ids: string[]) => {
    setSelectedSlotIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.length > 0 && ids.every((id) => next.has(id));
      for (const id of ids) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return Array.from(next);
    });
  };

  const handleBulkSetSlots = async (slotIds: string[], enabled: boolean, labelVi: string, labelEn: string) => {
    if (slotIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiClient.bulkUpdateTeamWeekSchedule({
        weekStart,
        action: 'set-slots',
        slotIds,
        enabled,
      });
      onWeekBulkUpdated(res.slots, res.weeklyStats);
      setSelectedSlotIds([]);
      onToast({
        title: isVi
          ? `${enabled ? 'Đã mở' : 'Đã đóng'} ${res.updatedCount} lịch (${labelVi})`
          : `${enabled ? 'Opened' : 'Closed'} ${res.updatedCount} shifts (${labelEn})`,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Cập nhật lịch thất bại' : 'Failed to update shifts',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  // Template Manager modal state (Manager/Admin)
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tplDraft, setTplDraft] = useState<TeamSlotTemplate[]>([]);
  const [tplSaving, setTplSaving] = useState(false);

  const openTemplateModal = () => {
    setTplDraft(activeTemplates.map((t) => ({ ...t })));
    setTplModalOpen(true);
  };

  const handleSaveTemplates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tplDraft.length === 0) {
      onToast({ title: isVi ? 'Cần có ít nhất 1 khung giờ' : 'At least 1 shift template required', type: 'warning' });
      return;
    }
    setTplSaving(true);
    try {
      const res = await apiClient.updateTeamSlotTemplates({
        weekStart,
        slotTemplates: tplDraft.map((t) => ({
          ...t,
          labelVi: t.labelVi.trim(),
          labelEn: (t.labelEn || t.labelVi).trim(),
        })),
      });
      onTemplatesUpdated?.(res.slotTemplates, res.slots, res.weeklyStats);
      setTplModalOpen(false);
      onToast({
        title: isVi ? `Đã lưu ${res.slotTemplates.length} khung giờ lịch tuần` : 'Saved weekly shift templates',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể lưu khung giờ' : 'Failed to save shift templates',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setTplSaving(false);
    }
  };

  const handleResetDefaultTemplates = async () => {
    setTplSaving(true);
    try {
      const res = await apiClient.updateTeamSlotTemplates({ weekStart, resetDefault: true });
      onTemplatesUpdated?.(res.slotTemplates, res.slots, res.weeklyStats);
      setTplDraft(res.slotTemplates.map((t) => ({ ...t })));
      onToast({
        title: isVi ? 'Đã khôi phục 5 khung giờ chuẩn F3DN' : 'Restored 5 default F3DN shifts',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Khôi phục thất bại' : 'Failed to restore defaults',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setTplSaving(false);
    }
  };

  // Quick-open modal/panel state (Manager)
  const [quickOpenVisible, setQuickOpenVisible] = useState(false);
  const [quickDays, setQuickDays] = useState<number[]>([0, 1, 2, 3, 4, 5]);
  const [quickSlots, setQuickSlots] = useState<TeamSlotKey[]>(['afternoon', 'evening']);
  const [quickScope, setQuickScope] = useState<TeamDepartmentScope>('all');
  const [quickTitle, setQuickTitle] = useState('');

  // Slot Config modal state (Manager)
  const [configSlot, setConfigSlot] = useState<TeamScheduleSlot | null>(null);
  const [cfgEnabled, setCfgEnabled] = useState(true);
  const [cfgStart, setCfgStart] = useState('14:00');
  const [cfgEnd, setCfgEnd] = useState('17:30');
  const [cfgTitle, setCfgTitle] = useState('');
  const [cfgNote, setCfgNote] = useState('');
  const [cfgScope, setCfgScope] = useState<TeamDepartmentScope>('all');
  const [cfgSaving, setCfgSaving] = useState(false);

  // Slot Detail / Pick modal state (Member & Manager)
  const [detailSlotId, setDetailSlotId] = useState<string | null>(null);
  const [pickNote, setPickNote] = useState('');

  // Attendance Check modal state (Manager)
  const [attendanceSlotId, setAttendanceSlotId] = useState<string | null>(null);
  const [attDraft, setAttDraft] = useState<
    Record<string, { status: TeamSlotAttendanceStatus | null; note: string; displayName: string; department: 'tech' | 'non-tech' | 'mentor'; wasSignedUp: boolean }>
  >({});
  const [walkInMemberKey, setWalkInMemberKey] = useState('');
  const [attSaving, setAttSaving] = useState(false);

  // Stats filter
  const [statsDeptFilter, setStatsDeptFilter] = useState<'all' | 'tech' | 'non-tech' | 'mentor'>('all');

  const slotMap = useMemo(() => {
    const map = new Map<string, TeamScheduleSlot>();
    for (const s of slots) map.set(s.id, s);
    return map;
  }, [slots]);

  const detailSlot = detailSlotId ? slotMap.get(detailSlotId) || null : null;
  const attendanceSlot = attendanceSlotId ? slotMap.get(attendanceSlotId) || null : null;

  const openSlotConfig = (slot: TeamScheduleSlot) => {
    setConfigSlot(slot);
    setCfgEnabled(slot.enabled);
    setCfgStart(slot.startTime);
    setCfgEnd(slot.endTime);
    setCfgTitle(slot.title || '');
    setCfgNote(slot.note || '');
    setCfgScope(slot.departmentScope);
  };

  const handleSaveSlotConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configSlot) return;
    setCfgSaving(true);
    try {
      const res = await apiClient.upsertTeamScheduleSlot({
        date: configSlot.date,
        slotKey: configSlot.slotKey,
        enabled: cfgEnabled,
        startTime: cfgStart,
        endTime: cfgEnd,
        title: cfgTitle.trim() || undefined,
        note: cfgNote.trim() || undefined,
        departmentScope: cfgScope,
      });
      onSlotUpdated(res.slot, res.weeklyStats);
      setConfigSlot(null);
      onToast({
        title: isVi ? 'Đã cập nhật lịch ca' : 'Schedule slot updated',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể lưu lịch ca' : 'Failed to save slot',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setCfgSaving(false);
    }
  };

  const handleQuickTogglePick = async (slot: TeamScheduleSlot, customNote?: string) => {
    const isPicked = slot.signups.some((s) => s.memberKey === me.memberKey);
    if (!isPicked && !slot.enabled) return;
    setBusySlotId(slot.id);
    try {
      const res = await apiClient.pickTeamScheduleSlot(slot.id, {
        action: isPicked ? 'unpick' : 'pick',
        note: !isPicked ? customNote : undefined,
      });
      onSlotUpdated(res.slot, res.weeklyStats);
      onToast({
        title: isPicked
          ? isVi
            ? 'Đã hủy đăng ký ca'
            : 'Cancelled shift registration'
          : isVi
            ? 'Đã đăng ký tham gia ca'
            : 'Registered for shift',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể cập nhật đăng ký' : 'Could not update registration',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setBusySlotId(null);
    }
  };

  const handleCopyPrevWeek = async () => {
    setBulkBusy(true);
    try {
      const res = await apiClient.bulkUpdateTeamWeekSchedule({
        weekStart,
        action: 'copy-prev-week',
      });
      onWeekBulkUpdated(res.slots, res.weeklyStats);
      onToast({
        title: isVi
          ? `Đã sao chép ${res.updatedCount} ca từ tuần trước`
          : `Copied ${res.updatedCount} slots from previous week`,
        type: res.updatedCount > 0 ? 'success' : 'info',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể sao chép lịch' : 'Copy failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleQuickOpenWeek = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quickDays.length === 0 || quickSlots.length === 0) {
      onToast({
        title: isVi ? 'Chọn ít nhất 1 ngày và 1 khung giờ' : 'Select at least 1 day and 1 slot',
        type: 'warning',
      });
      return;
    }
    setBulkBusy(true);
    try {
      const res = await apiClient.bulkUpdateTeamWeekSchedule({
        weekStart,
        action: 'quick-open',
        dayOffsets: quickDays,
        slotKeys: quickSlots,
        departmentScope: quickScope,
        title: quickTitle.trim() || undefined,
      });
      onWeekBulkUpdated(res.slots, res.weeklyStats);
      setQuickOpenVisible(false);
      onToast({
        title: isVi ? `Đã mở nhanh ${res.updatedCount} ca trong tuần` : `Opened ${res.updatedCount} slots`,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể mở nhanh ca' : 'Quick open failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const openAttendanceModal = (slot: TeamScheduleSlot) => {
    const draft: typeof attDraft = {};
    for (const s of slot.signups) {
      const existing = slot.attendance[s.memberKey];
      draft[s.memberKey] = {
        status: existing?.status ?? null,
        note: existing?.note || '',
        displayName: s.displayName,
        department: s.department,
        wasSignedUp: true,
      };
    }
    for (const att of Object.values(slot.attendance)) {
      if (!draft[att.memberKey]) {
        draft[att.memberKey] = {
          status: att.status,
          note: att.note || '',
          displayName: att.displayName,
          department: att.department,
          wasSignedUp: att.wasSignedUp,
        };
      }
    }
    setAttDraft(draft);
    setWalkInMemberKey('');
    setAttendanceSlotId(slot.id);
  };

  const handleAddWalkIn = () => {
    if (!walkInMemberKey) return;
    const found = roster.find((r) => r.memberKey === walkInMemberKey);
    if (!found) return;
    setAttDraft((prev) => {
      if (prev[found.memberKey]) return prev;
      return {
        ...prev,
        [found.memberKey]: {
          status: 'present',
          note: isVi ? 'Đi đột xuất' : 'Walk-in',
          displayName: found.displayName,
          department: found.department,
          wasSignedUp: false,
        },
      };
    });
    setWalkInMemberKey('');
  };

  const handleSaveAttendance = async () => {
    if (!attendanceSlot) return;
    const entries = Object.entries(attDraft).map(([memberKey, row]) => ({
      memberKey,
      displayName: row.displayName,
      department: row.department,
      status: row.status,
      note: row.note.trim() || undefined,
    }));
    if (entries.length === 0) {
      onToast({
        title: isVi ? 'Chưa có thành viên nào để lưu điểm danh' : 'No participants to save',
        type: 'warning',
      });
      return;
    }
    setAttSaving(true);
    try {
      const res = await apiClient.saveTeamSlotAttendance(attendanceSlot.id, entries);
      onSlotUpdated(res.slot, res.weeklyStats);
      setAttendanceSlotId(null);
      onToast({
        title: isVi ? 'Đã lưu điểm danh buổi làm việc' : 'Shift attendance saved',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể lưu điểm danh' : 'Failed to save attendance',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setAttSaving(false);
    }
  };

  const filteredMemberStats = useMemo(() => {
    if (statsDeptFilter === 'all') return weeklyStats.byMember;
    return weeklyStats.byMember.filter((m) => m.department === statsDeptFilter);
  }, [statsDeptFilter, weeklyStats.byMember]);

  const availableWalkIns = useMemo(() => {
    return roster.filter((r) => !attDraft[r.memberKey]);
  }, [roster, attDraft]);

  return (
    <div className="space-y-6">
      {/* Week Navigation & Manager Actions */}
      <div
        className="rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingWeek}
            onClick={() => onChangeWeek(addDaysIso(weekStart, -7))}
            className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            ← {isVi ? 'Tuần trước' : 'Prev week'}
          </button>
          <button
            type="button"
            disabled={loadingWeek}
            onClick={() => onChangeWeek('')}
            className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
          >
            {isVi ? 'Tuần này' : 'This week'}
          </button>
          <button
            type="button"
            disabled={loadingWeek}
            onClick={() => onChangeWeek(addDaysIso(weekStart, 7))}
            className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            {isVi ? 'Tuần sau' : 'Next week'} →
          </button>
          <span className="ml-1 font-mono text-xs sm:text-sm font-bold" style={{ color: 'var(--fg)' }}>
            {formatDateRange(weekDays)}
          </span>
        </div>

        {me.canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setQuickOpenVisible((v) => !v)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {isVi ? '+ Mở nhanh ca trong tuần' : '+ Quick open slots'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedSlotIds([]);
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{
                background: selectMode ? 'var(--green)' : 'var(--bg-raised)',
                borderColor: selectMode ? 'var(--green)' : 'var(--line-strong)',
                color: selectMode ? 'var(--fg-inverse)' : 'var(--fg)',
              }}
            >
              {selectMode
                ? isVi
                  ? '✓ Đang chọn nhiều ô'
                  : '✓ Selecting slots'
                : isVi
                  ? 'Chọn nhiều ô'
                  : 'Multi-select'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={openTemplateModal}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
            >
              {isVi ? 'Tạo / Sửa khung giờ' : 'Edit shift templates'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleCopyPrevWeek}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Sao chép lịch tuần trước' : 'Copy previous week'}
            </button>
          </div>
        )}
      </div>

      {/* Multi-select Bulk Toolbar (Manager) */}
      {me.canManage && selectMode && (
        <div
          className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--green)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono font-bold mr-1" style={{ color: 'var(--green)' }}>
              {isVi ? `ĐÃ CHỌN: ${selectedSlotIds.length}` : `SELECTED: ${selectedSlotIds.length}`}
            </span>
            <button
              type="button"
              onClick={() => {
                const ids = weekDays.slice(0, 5).flatMap((d) => activeTemplates.map((t) => `${d}_${t.key}`));
                toggleSelectIds(ids);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Cụm T2–T6' : 'Mon–Fri'}
            </button>
            <button
              type="button"
              onClick={() => {
                const ids = weekDays.slice(5, 7).flatMap((d) => activeTemplates.map((t) => `${d}_${t.key}`));
                toggleSelectIds(ids);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Cụm T7–CN' : 'Weekend'}
            </button>
            <button
              type="button"
              onClick={() => {
                const allIds = weekDays.flatMap((d) => activeTemplates.map((t) => `${d}_${t.key}`));
                setSelectedSlotIds(allIds);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Toàn bộ tuần' : 'Select all'}
            </button>
            {selectedSlotIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSlotIds([])}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                style={{ background: 'transparent', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
              >
                {isVi ? 'Bỏ chọn' : 'Clear'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy || selectedSlotIds.length === 0}
              onClick={() =>
                handleBulkSetSlots(selectedSlotIds, true, `${selectedSlotIds.length} ô đã chọn`, 'selected slots')
              }
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
            >
              {isVi ? `Mở (${selectedSlotIds.length}) lịch đã chọn` : `Open (${selectedSlotIds.length})`}
            </button>
            <button
              type="button"
              disabled={bulkBusy || selectedSlotIds.length === 0}
              onClick={() =>
                handleBulkSetSlots(selectedSlotIds, false, `${selectedSlotIds.length} ô đã chọn`, 'selected slots')
              }
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-40"
              style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              {isVi ? `Đóng (${selectedSlotIds.length})` : `Close (${selectedSlotIds.length})`}
            </button>
          </div>
        </div>
      )}

      {/* Quick Open Form (Manager) */}
      {me.canManage && quickOpenVisible && (
        <form
          onSubmit={handleQuickOpenWeek}
          className="rounded-2xl border p-4 sm:p-5 space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
              {isVi ? 'Mở nhanh lịch làm việc trong tuần' : 'Quick-open weekly shifts'}
            </h3>
            <button
              type="button"
              onClick={() => setQuickOpenVisible(false)}
              className="border-0 bg-transparent text-xs cursor-pointer"
              style={{ color: 'var(--fg-faint)' }}
            >
              {isVi ? 'Đóng' : 'Close'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chọn ngày' : 'Select days'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {weekDays.map((_, idx) => {
                  const active = quickDays.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setQuickDays((prev) =>
                          prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx].sort()
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{
                        background: active ? 'var(--accent-fill)' : 'var(--bg-glass)',
                        borderColor: active ? 'var(--accent)' : 'var(--line)',
                        color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                      }}
                    >
                      {isVi ? DAY_LABELS_VI[idx] : DAY_LABELS_EN[idx]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chọn khung giờ' : 'Select shifts'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeTemplates.map((tpl) => {
                  const sk = tpl.key;
                  const active = quickSlots.includes(sk);
                  const meta = getSlotMeta(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      onClick={() =>
                        setQuickSlots((prev) =>
                          prev.includes(sk) ? prev.filter((x) => x !== sk) : [...prev, sk]
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{
                        background: active ? 'var(--accent-fill)' : 'var(--bg-glass)',
                        borderColor: active ? 'var(--accent)' : 'var(--line)',
                        color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                      }}
                    >
                      {isVi ? meta.labelVi : meta.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Phạm vi ban & Ghi chú' : 'Scope & Title'}
              </div>
              <div className="flex gap-2">
                <select
                  value={quickScope}
                  onChange={(e) => setQuickScope(e.target.value as TeamDepartmentScope)}
                  className="px-2.5 py-1.5 rounded-lg text-xs border"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="all">{isVi ? 'Toàn đội' : 'All Team'}</option>
                  <option value="tech">{isVi ? 'Ban Tech' : 'Tech'}</option>
                  <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech'}</option>
                </select>
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder={isVi ? 'Tiêu đề ca (tùy chọn)' : 'Shift title (optional)'}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs border"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickOpenVisible(false)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={bulkBusy}
              className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {bulkBusy
                ? isVi
                  ? 'Đang mở...'
                  : 'Opening...'
                : isVi
                  ? 'Áp dụng cho tuần này'
                  : 'Apply to week'}
            </button>
          </div>
        </form>
      )}

      {/* Weekly 7x3 Schedule Matrix */}
      <div
        className="rounded-3xl border overflow-hidden"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div
          className="overflow-x-auto"
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
        >
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line-strong)', background: 'var(--bg-raised)' }}>
                <th className="p-3 w-36 text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Khung giờ' : 'Shift'}
                </th>
                {weekDays.map((date, idx) => {
                  const isToday = date === today;
                  const colSlotIds = activeTemplates.map((t) => `${date}_${t.key}`);
                  const colAllSelected = colSlotIds.length > 0 && colSlotIds.every((id) => selectedSet.has(id));
                  return (
                    <th
                      key={date}
                      className="p-3 text-center"
                      style={{
                        borderLeft: '1px solid var(--line)',
                        background: isToday ? 'var(--accent-soft)' : undefined,
                      }}
                    >
                      <div
                        className="text-xs font-bold"
                        style={{ color: isToday ? 'var(--accent)' : 'var(--fg)' }}
                      >
                        {isVi ? DAY_LABELS_VI[idx] : DAY_LABELS_EN[idx]}
                      </div>
                      <div className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {formatDayMonth(date)}
                      </div>
                      {me.canManage && selectMode && (
                        <button
                          type="button"
                          onClick={() => toggleSelectIds(colSlotIds)}
                          className="mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer"
                          style={{
                            background: colAllSelected ? 'var(--green)' : 'var(--bg-sunken)',
                            borderColor: colAllSelected ? 'var(--green)' : 'var(--line-strong)',
                            color: colAllSelected ? 'var(--fg-inverse)' : 'var(--fg-muted)',
                          }}
                        >
                          {colAllSelected ? (isVi ? 'Bỏ cả ngày' : 'Unpick day') : isVi ? 'Chọn cả ngày' : 'Pick day'}
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {activeTemplates.map((tpl) => {
                const slotKey = tpl.key;
                const meta = getSlotMeta(slotKey);
                const rowSlotIds = weekDays.map((d) => `${d}_${slotKey}`);
                const rowEnabledCount = rowSlotIds.filter((id) => slotMap.get(id)?.enabled).length;
                const rowAllEnabled = rowSlotIds.length > 0 && rowEnabledCount === rowSlotIds.length;
                const rowAllSelected = rowSlotIds.length > 0 && rowSlotIds.every((id) => selectedSet.has(id));
                return (
                  <tr key={slotKey} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td className="p-3 align-top" style={{ background: 'var(--bg-raised)' }}>
                      <div className="flex items-center gap-2 font-bold text-xs" style={{ color: 'var(--fg)' }}>
                        <SlotTimeIllust slotKey={slotKey} size={16} />
                        <span>{isVi ? meta.labelVi : meta.labelEn}</span>
                      </div>
                      <div className="font-mono text-[11px] mt-1" style={{ color: 'var(--fg-faint)' }}>
                        {meta.defaultStart} – {meta.defaultEnd}
                      </div>
                      {me.canManage && (
                        <div className="mt-2.5 flex flex-col gap-1.5">
                          {selectMode ? (
                            <button
                              type="button"
                              onClick={() => toggleSelectIds(rowSlotIds)}
                              className="w-full px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer"
                              style={{
                                background: rowAllSelected ? 'var(--green)' : 'var(--bg-sunken)',
                                borderColor: rowAllSelected ? 'var(--green)' : 'var(--line-strong)',
                                color: rowAllSelected ? 'var(--fg-inverse)' : 'var(--fg)',
                              }}
                            >
                              {rowAllSelected
                                ? isVi
                                  ? '✓ Bỏ chọn cả hàng'
                                  : '✓ Unpick row'
                                : isVi
                                  ? 'Chọn cả 7 ngày'
                                  : 'Select 7 days'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={bulkBusy}
                              onClick={() =>
                                handleBulkSetSlots(rowSlotIds, !rowAllEnabled, meta.labelVi, meta.labelEn)
                              }
                              className="w-full px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                              style={{
                                background: rowAllEnabled ? 'transparent' : 'rgba(125,211,176,0.16)',
                                borderColor: rowAllEnabled ? 'var(--line-strong)' : 'var(--green)',
                                color: rowAllEnabled ? 'var(--fg-muted)' : 'var(--green)',
                              }}
                            >
                              {rowAllEnabled
                                ? isVi
                                  ? 'Tắt cả tuần'
                                  : 'Close all 7d'
                                : isVi
                                  ? `Bật cả tuần (${rowEnabledCount}/${rowSlotIds.length})`
                                  : `Open all (${rowEnabledCount}/${rowSlotIds.length})`}
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {weekDays.map((date) => {
                      const slotId = `${date}_${slotKey}`;
                      const slot = slotMap.get(slotId);
                      if (!slot) return <td key={slotId} className="p-2" />;

                      const isPicked = slot.signups.some((s) => s.memberKey === me.memberKey);
                      const myAtt = slot.attendance[me.memberKey];
                      const attCount = Object.keys(slot.attendance).length;
                      const isToday = date === today;
                      const isSelected = selectMode && selectedSet.has(slotId);

                      return (
                        <td
                          key={slotId}
                          className="p-2 align-top"
                          style={{
                            borderLeft: '1px solid var(--line)',
                            background: isToday ? 'rgba(139,163,197,0.05)' : undefined,
                          }}
                        >
                          <div
                            onClick={
                              me.canManage && selectMode
                                ? () => toggleSelectIds([slotId])
                                : undefined
                            }
                            className={`rounded-xl border p-2.5 min-h-[126px] flex flex-col justify-between gap-2 transition${
                              me.canManage && selectMode ? ' cursor-pointer' : ''
                            }`}
                            style={{
                              background: isSelected
                                ? 'rgba(125,211,176,0.16)'
                                : slot.enabled
                                  ? isPicked
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-raised)'
                                  : 'transparent',
                              borderColor: isSelected
                                ? 'var(--green)'
                                : slot.enabled
                                  ? isPicked
                                    ? 'var(--accent)'
                                    : 'var(--line-strong)'
                                  : 'var(--line)',
                              opacity: isSelected || slot.enabled ? 1 : 0.65,
                            }}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[10px] font-semibold inline-flex items-center gap-1.5" style={{ color: 'var(--fg-faint)' }}>
                                  {me.canManage && selectMode && (
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => toggleSelectIds([slotId])}
                                      onClick={(e) => e.stopPropagation()}
                                      aria-label={slotId}
                                      className="accent-emerald-400 cursor-pointer"
                                    />
                                  )}
                                  {slot.startTime}–{slot.endTime}
                                </span>
                                {slot.enabled ? (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase"
                                    style={{
                                      background: 'var(--bg-glass)',
                                      color: 'var(--fg-muted)',
                                      border: '1px solid var(--line)',
                                    }}
                                  >
                                    {getDeptScopeLabel(slot.departmentScope, isVi)}
                                  </span>
                                ) : (
                                  <span className="text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                                    {isVi ? 'Chưa mở' : 'Closed'}
                                  </span>
                                )}
                              </div>

                              {slot.title && (
                                <div className="text-[11px] font-semibold leading-snug line-clamp-2" style={{ color: 'var(--fg)' }}>
                                  {slot.title}
                                </div>
                              )}

                              {slot.enabled && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDetailSlotId(slot.id);
                                      setPickNote(
                                        slot.signups.find((s) => s.memberKey === me.memberKey)?.note || ''
                                      );
                                    }}
                                    className="text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer"
                                    style={{
                                      background: 'var(--bg-sunken)',
                                      borderColor: 'var(--line)',
                                      color: 'var(--fg-muted)',
                                    }}
                                  >
                                    {slot.signups.length} {isVi ? 'đăng ký' : 'picked'}
                                    {attCount > 0 ? ` · ${attCount} ✓` : ''}
                                  </button>

                                  {myAtt && (
                                    <span
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                                      style={{
                                        color: getAttendanceStatusMeta(myAtt.status, isVi).color,
                                        background: 'var(--bg-sunken)',
                                      }}
                                    >
                                      {getAttendanceStatusMeta(myAtt.status, isVi).label}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1 pt-1">
                              {slot.enabled && (
                                <button
                                  type="button"
                                  disabled={busySlotId === slot.id}
                                  onClick={() => handleQuickTogglePick(slot)}
                                  className="flex-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                                  style={{
                                    background: isPicked ? 'var(--bg-sunken)' : 'var(--accent-fill)',
                                    borderColor: isPicked ? 'var(--accent)' : 'transparent',
                                    color: isPicked ? 'var(--fg)' : 'var(--on-accent)',
                                  }}
                                >
                                  {isPicked
                                    ? isVi
                                      ? '✓ Đã pick'
                                      : '✓ Picked'
                                    : isVi
                                      ? 'Pick lịch'
                                      : 'Pick'}
                                </button>
                              )}

                              {me.canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openSlotConfig(slot)}
                                    title={isVi ? 'Cài đặt ca' : 'Configure slot'}
                                    className="px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer"
                                    style={{
                                      background: 'var(--bg-glass)',
                                      borderColor: 'var(--line-strong)',
                                      color: 'var(--fg-muted)',
                                    }}
                                  >
                                    {slot.enabled ? (isVi ? 'Sửa' : 'Edit') : isVi ? '+ Mở' : '+ Open'}
                                  </button>
                                  {slot.enabled && (
                                    <button
                                      type="button"
                                      onClick={() => openAttendanceModal(slot)}
                                      title={isVi ? 'Check điểm danh ca này' : 'Check attendance'}
                                      className="px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer"
                                      style={{
                                        background: 'var(--bg-sunken)',
                                        borderColor: 'var(--green)',
                                        color: 'var(--green)',
                                      }}
                                    >
                                      {isVi ? 'Điểm danh' : 'Check'}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weekly Participation Statistics */}
      <section
        className="rounded-3xl border p-5 sm:p-6 space-y-5"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
              {isVi ? 'Thống kê tham gia theo tuần' : 'Weekly Participation Statistics'}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Tổng hợp lượt đăng ký và kết quả điểm danh từng thành viên & 2 ban Tech / Non-Tech.'
                : 'Summary of shift signups and attendance checks per member and department.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'tech', 'non-tech', 'mentor'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatsDeptFilter(f)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                style={{
                  background: statsDeptFilter === f ? 'var(--accent-fill)' : 'var(--bg-raised)',
                  borderColor: statsDeptFilter === f ? 'var(--accent)' : 'var(--line)',
                  color: statsDeptFilter === f ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                {f === 'all'
                  ? isVi
                    ? 'Tất cả'
                    : 'All'
                  : f === 'tech'
                    ? 'Ban Tech'
                    : f === 'non-tech'
                      ? 'Ban Non-Tech'
                      : 'Mentor'}
              </button>
            ))}
          </div>
        </div>

        {/* Dept summary strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { key: 'tech', title: isVi ? 'Ban Tech' : 'Tech Dept', data: weeklyStats.byDepartment.tech },
              { key: 'non-tech', title: isVi ? 'Ban Non-Tech' : 'Non-Tech Dept', data: weeklyStats.byDepartment['non-tech'] },
              {
                key: 'overall',
                title: isVi ? 'Tổng toàn tuần' : 'Week Overall',
                data: {
                  members: weeklyStats.byMember.length,
                  signedUp: weeklyStats.overall.totalSignups,
                  present: weeklyStats.overall.present,
                  late: weeklyStats.overall.late,
                  excused: weeklyStats.overall.excused,
                  absent: weeklyStats.overall.absent,
                },
              },
            ] as const
          ).map((card) => (
            <div
              key={card.key}
              className="rounded-2xl border p-4 space-y-2"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                  {card.title}
                </span>
                <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                  {card.data.signedUp} {isVi ? 'lượt pick' : 'picks'}
                </span>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <span style={{ color: 'var(--green)' }}>
                  {isVi ? 'Có mặt' : 'Present'}: <strong>{card.data.present}</strong>
                </span>
                <span style={{ color: 'var(--amber)' }}>
                  {isVi ? 'Muộn' : 'Late'}: <strong>{card.data.late}</strong>
                </span>
                <span style={{ color: 'var(--accent)' }}>
                  {isVi ? 'Phép' : 'Excused'}: <strong>{card.data.excused}</strong>
                </span>
                <span style={{ color: 'var(--danger)' }}>
                  {isVi ? 'Vắng' : 'Absent'}: <strong>{card.data.absent}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Member stats table */}
        <div
          className="overflow-x-auto max-h-96 overflow-y-auto rounded-2xl border"
          style={{ borderColor: 'var(--line)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
        >
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr style={{ background: 'var(--bg-raised)', borderBottom: '1px solid var(--line)' }}>
                <th className="p-3 text-left font-semibold" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Thành viên' : 'Member'}
                </th>
                <th className="p-3 text-left font-semibold" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Ban' : 'Dept'}
                </th>
                <th className="p-3 text-center font-semibold" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Đăng ký' : 'Picked'}
                </th>
                <th className="p-3 text-center font-semibold" style={{ color: 'var(--green)' }}>
                  {isVi ? 'Có mặt' : 'Present'}
                </th>
                <th className="p-3 text-center font-semibold" style={{ color: 'var(--amber)' }}>
                  {isVi ? 'Đi muộn' : 'Late'}
                </th>
                <th className="p-3 text-center font-semibold" style={{ color: 'var(--accent)' }}>
                  {isVi ? 'Có phép' : 'Excused'}
                </th>
                <th className="p-3 text-center font-semibold" style={{ color: 'var(--danger)' }}>
                  {isVi ? 'Vắng' : 'Absent'}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredMemberStats.map((row) => (
                <tr
                  key={row.memberKey}
                  style={{
                    borderBottom: '1px solid var(--line)',
                    background: row.memberKey === me.memberKey ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  <td className="p-3 font-semibold" style={{ color: 'var(--fg)' }}>
                    {row.displayName}
                    {row.memberKey === me.memberKey && (
                      <span className="ml-1.5 text-[10px] font-mono" style={{ color: 'var(--accent)' }}>
                        ({isVi ? 'Bạn' : 'You'})
                      </span>
                    )}
                  </td>
                  <td className="p-3 font-mono" style={{ color: 'var(--fg-muted)' }}>
                    {getParticipantDeptLabel(row.department, isVi)}
                  </td>
                  <td className="p-3 text-center font-mono font-bold" style={{ color: 'var(--fg)' }}>
                    {row.signedUp}
                  </td>
                  <td className="p-3 text-center font-mono font-bold" style={{ color: 'var(--green)' }}>
                    {row.present}
                  </td>
                  <td className="p-3 text-center font-mono font-bold" style={{ color: 'var(--amber)' }}>
                    {row.late}
                  </td>
                  <td className="p-3 text-center font-mono font-bold" style={{ color: 'var(--accent)' }}>
                    {row.excused}
                  </td>
                  <td className="p-3 text-center font-mono font-bold" style={{ color: 'var(--danger)' }}>
                    {row.absent}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slot Detail & Pick Note Modal */}
      {detailSlot && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.72)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setDetailSlotId(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase" style={{ color: 'var(--accent)' }}>
                  {formatDayMonth(detailSlot.date)} · {isVi ? getSlotMeta(detailSlot.slotKey).labelVi : getSlotMeta(detailSlot.slotKey).labelEn} ({detailSlot.startTime}–{detailSlot.endTime})
                </div>
                <h3 className="text-lg font-bold mt-0.5" style={{ color: 'var(--fg)' }}>
                  {detailSlot.title || (isVi ? 'Ca làm việc đội F3DN' : 'F3DN Team Shift')}
                </h3>
                {detailSlot.note && (
                  <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                    {detailSlot.note}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailSlotId(null)}
                className="border-0 bg-transparent text-lg cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
              >
                ×
              </button>
            </div>

            {detailSlot.enabled && (() => {
              const isPicked = detailSlot.signups.some((s) => s.memberKey === me.memberKey);
              const submitPickAction = async (action: 'pick' | 'unpick') => {
                setBusySlotId(detailSlot.id);
                try {
                  const res = await apiClient.pickTeamScheduleSlot(detailSlot.id, {
                    action,
                    note: action === 'pick' ? pickNote.trim() || undefined : undefined,
                  });
                  onSlotUpdated(res.slot, res.weeklyStats);
                  if (action === 'unpick') setPickNote('');
                  onToast({
                    title:
                      action === 'unpick'
                        ? isVi
                          ? 'Đã hủy đăng ký ca'
                          : 'Cancelled registration'
                        : isPicked
                          ? isVi
                            ? 'Đã cập nhật ghi chú ca'
                            : 'Shift note updated'
                          : isVi
                            ? 'Đã đăng ký tham gia ca'
                            : 'Registered for shift',
                    type: 'success',
                  });
                } catch (err) {
                  onToast({
                    title: isVi ? 'Không thể cập nhật' : 'Update failed',
                    message: err instanceof ApiError ? err.message : undefined,
                    type: 'error',
                  });
                } finally {
                  setBusySlotId(null);
                }
              };

              return (
                <div className="rounded-2xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--line)', background: 'var(--bg-glass)' }}>
                  <label className="block text-xs font-semibold" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Ghi chú khi đăng ký (tùy chọn)' : 'Registration note (optional)'}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={pickNote}
                      onChange={(e) => setPickNote(e.target.value)}
                      placeholder={isVi ? 'VD: Đến trễ 15p / Làm cơ khí...' : 'e.g. Arriving 15m late / Mechanical...'}
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-xl text-xs border"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                    <button
                      type="button"
                      disabled={busySlotId === detailSlot.id}
                      onClick={() => void submitPickAction('pick')}
                      className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer shrink-0 disabled:opacity-50"
                      style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                    >
                      {isPicked
                        ? isVi
                          ? 'Lưu ghi chú'
                          : 'Save note'
                        : isVi
                          ? 'Đăng ký ca'
                          : 'Pick shift'}
                    </button>
                    {isPicked && (
                      <button
                        type="button"
                        disabled={busySlotId === detailSlot.id}
                        onClick={() => void submitPickAction('unpick')}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer shrink-0 disabled:opacity-50"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                      >
                        {isVi ? 'Hủy đăng ký' : 'Unpick'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2">
              <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                {isVi
                  ? `Danh sách đã đăng ký (${detailSlot.signups.length})`
                  : `Registered participants (${detailSlot.signups.length})`}
              </div>
              {detailSlot.signups.length === 0 ? (
                <div className="text-xs py-4 text-center rounded-xl border" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                  {isVi ? 'Chưa có thành viên nào đăng ký ca này.' : 'No members registered yet.'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {detailSlot.signups.map((s) => {
                    const att = detailSlot.attendance[s.memberKey];
                    return (
                      <div
                        key={s.memberKey}
                        className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        style={{ borderColor: 'var(--line)', background: 'var(--bg-glass)' }}
                      >
                        <div>
                          <div className="font-semibold" style={{ color: 'var(--fg)' }}>
                            {s.displayName}{' '}
                            <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                              · {getParticipantDeptLabel(s.department, isVi)}
                            </span>
                          </div>
                          {s.note && (
                            <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                              {s.note}
                            </div>
                          )}
                        </div>
                        {att && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                            style={{
                              color: getAttendanceStatusMeta(att.status, isVi).color,
                              background: 'var(--bg-sunken)',
                            }}
                          >
                            {getAttendanceStatusMeta(att.status, isVi).label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manager Slot Configuration Modal */}
      {configSlot && me.canManage && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.72)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setConfigSlot(null)}
        >
          <form
            onSubmit={handleSaveSlotConfig}
            className="w-full max-w-md rounded-3xl border p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Cài đặt ca làm việc' : 'Configure Shift Slot'} — {formatDayMonth(configSlot.date)}
              </h3>
              <button
                type="button"
                onClick={() => setConfigSlot(null)}
                className="border-0 bg-transparent text-lg cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
              >
                ×
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer" style={{ color: 'var(--fg)' }}>
              <input
                type="checkbox"
                checked={cfgEnabled}
                onChange={(e) => setCfgEnabled(e.target.checked)}
              />
              <span>{isVi ? 'Mở ca này cho thành viên pick lịch' : 'Open this shift for registration'}</span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                <span>{isVi ? 'Giờ bắt đầu' : 'Start time'}</span>
                <input
                  type="time"
                  value={cfgStart}
                  onChange={(e) => setCfgStart(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                <span>{isVi ? 'Giờ kết thúc' : 'End time'}</span>
                <input
                  type="time"
                  value={cfgEnd}
                  onChange={(e) => setCfgEnd(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Phạm vi ban' : 'Department scope'}</span>
              <select
                value={cfgScope}
                onChange={(e) => setCfgScope(e.target.value as TeamDepartmentScope)}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                <option value="all">{isVi ? 'Toàn đội (Tech & Non-Tech)' : 'All Team'}</option>
                <option value="tech">{isVi ? 'Ban Tech' : 'Tech'}</option>
                <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech'}</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Tiêu đề ca (tùy chọn)' : 'Shift title (optional)'}</span>
              <input
                type="text"
                value={cfgTitle}
                onChange={(e) => setCfgTitle(e.target.value)}
                placeholder={isVi ? 'VD: Lắp khung robot & Test Auto' : 'e.g. Chassis build & Auto test'}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <label className="block space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Ghi chú ca' : 'Notes'}</span>
              <textarea
                rows={2}
                value={cfgNote}
                onChange={(e) => setCfgNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfigSlot(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={cfgSaving}
                className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {cfgSaving ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Lưu lịch ca' : 'Save slot'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manager Attendance Check Modal */}
      {attendanceSlot && me.canManage && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.72)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setAttendanceSlotId(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl border p-5 sm:p-6 space-y-4 max-h-[86vh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase" style={{ color: 'var(--green)' }}>
                  {isVi ? 'CHECK ĐIỂM DANH CA LÀM VIỆC' : 'SHIFT ATTENDANCE CHECK'}
                </div>
                <h3 className="text-lg font-bold mt-0.5" style={{ color: 'var(--fg)' }}>
                  {formatDayMonth(attendanceSlot.date)} ·{' '}
                  {isVi
                    ? getSlotMeta(attendanceSlot.slotKey).labelVi
                    : getSlotMeta(attendanceSlot.slotKey).labelEn}{' '}
                  ({attendanceSlot.startTime}–{attendanceSlot.endTime})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAttendanceSlotId(null)}
                className="border-0 bg-transparent text-lg cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
              >
                ×
              </button>
            </div>

            {/* Add walk-in member */}
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={walkInMemberKey}
                onChange={(e) => setWalkInMemberKey(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                <option value="">
                  {isVi ? '+ Thêm thành viên đi đột xuất...' : '+ Add walk-in member...'}
                </option>
                {availableWalkIns.map((r) => (
                  <option key={r.memberKey} value={r.memberKey}>
                    {r.displayName} ({getParticipantDeptLabel(r.department, isVi)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!walkInMemberKey}
                onClick={handleAddWalkIn}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--bg-glass)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
              >
                {isVi ? 'Thêm vào danh sách' : 'Add'}
              </button>
            </div>

            {/* Attendance rows */}
            {Object.keys(attDraft).length === 0 ? (
              <div className="text-xs py-6 text-center rounded-2xl border" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                {isVi
                  ? 'Chưa có thành viên đăng ký ca này. Bạn có thể thêm thành viên đi đột xuất ở trên.'
                  : 'No signups yet. You can add walk-in members above.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {Object.entries(attDraft).map(([memberKey, row]) => (
                  <div
                    key={memberKey}
                    className="rounded-2xl border p-3 space-y-2"
                    style={{ borderColor: 'var(--line)', background: 'var(--bg-glass)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                        {row.displayName}{' '}
                        <span className="font-mono text-[10px] font-normal" style={{ color: 'var(--fg-faint)' }}>
                          · {getParticipantDeptLabel(row.department, isVi)}
                          {!row.wasSignedUp ? (isVi ? ' · Đột xuất' : ' · Walk-in') : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {(['present', 'late', 'excused', 'absent'] as const).map((st) => {
                          const meta = getAttendanceStatusMeta(st, isVi);
                          const active = row.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                setAttDraft((prev) => ({
                                  ...prev,
                                  [memberKey]: {
                                    ...prev[memberKey],
                                    status: active ? null : st,
                                  },
                                }))
                              }
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition"
                              style={{
                                background: active ? meta.color : 'var(--bg-sunken)',
                                borderColor: active ? meta.color : 'var(--line)',
                                color: active ? 'var(--fg-inverse)' : 'var(--fg-muted)',
                              }}
                            >
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={row.note}
                      onChange={(e) =>
                        setAttDraft((prev) => ({
                          ...prev,
                          [memberKey]: { ...prev[memberKey], note: e.target.value },
                        }))
                      }
                      placeholder={isVi ? 'Ghi chú điểm danh (tùy chọn)...' : 'Attendance note (optional)...'}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-[11px]"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAttendanceSlotId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
              <button
                type="button"
                disabled={attSaving}
                onClick={handleSaveAttendance}
                className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {attSaving ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Lưu điểm danh' : 'Save attendance'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Shift Templates Manager Modal (Admin / Mentor) */}
      {me.canManage && tplModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.72)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setTplModalOpen(false)}
        >
          <form
            onSubmit={handleSaveTemplates}
            className="w-full max-w-2xl rounded-3xl border p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase" style={{ color: 'var(--accent)' }}>
                  {isVi ? 'QUẢN LÝ KHUNG GIỜ LỊCH TUẦN' : 'WEEKLY SHIFT TEMPLATES'}
                </div>
                <h3 className="text-lg font-bold mt-0.5">
                  {isVi ? 'Tạo / Chỉnh sửa khung giờ làm việc' : 'Create & Edit Shift Time Slots'}
                </h3>
                <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Tùy chỉnh tên ca và giờ bắt đầu – kết thúc mặc định (đồng bộ chuẩn lịch F3DN, tối đa 12 khung giờ).'
                    : 'Customize shift names and default start/end times (up to 12 slots).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="border-0 bg-transparent text-lg cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
              >
                ×
              </button>
            </div>

            <div className="space-y-2.5">
              {tplDraft.map((tpl, idx) => (
                <div
                  key={tpl.key}
                  className="grid grid-cols-1 sm:grid-cols-[1fr_110px_110px_auto] gap-2 items-center rounded-2xl border p-3"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                >
                  <input
                    type="text"
                    value={tpl.labelVi}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTplDraft((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, labelVi: val, labelEn: val } : row))
                      );
                    }}
                    placeholder={isVi ? 'Tên khung giờ (VD: Ca Sáng)' : 'Shift name'}
                    className="rounded-xl border px-3 py-2 text-xs font-semibold"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    required
                  />
                  <input
                    type="time"
                    value={tpl.startTime}
                    onChange={(e) =>
                      setTplDraft((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, startTime: e.target.value } : row))
                      )
                    }
                    className="rounded-xl border px-2.5 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    required
                  />
                  <input
                    type="time"
                    value={tpl.endTime}
                    onChange={(e) =>
                      setTplDraft((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, endTime: e.target.value } : row))
                      )
                    }
                    className="rounded-xl border px-2.5 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    required
                  />
                  <button
                    type="button"
                    disabled={tplDraft.length <= 1}
                    onClick={() => setTplDraft((prev) => prev.filter((_, i) => i !== idx))}
                    className="px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-40"
                    style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                    title={isVi ? 'Xóa khung giờ này' : 'Remove slot'}
                  >
                    {isVi ? 'Xóa' : 'Del'}
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tplDraft.length >= 12}
                  onClick={() =>
                    setTplDraft((prev) => [
                      ...prev,
                      {
                        key: `slot_${Date.now().toString(36)}`,
                        labelVi: isVi ? `Ca mới ${prev.length + 1}` : `Shift ${prev.length + 1}`,
                        labelEn: `Shift ${prev.length + 1}`,
                        startTime: '14:00',
                        endTime: '16:00',
                      },
                    ])
                  }
                  className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-40"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--green)', color: 'var(--green)' }}
                >
                  + {isVi ? 'Thêm khung giờ mới' : 'Add new slot'}
                </button>
                <button
                  type="button"
                  disabled={tplSaving}
                  onClick={handleResetDefaultTemplates}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-50"
                  style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                >
                  {isVi ? '↺ Khôi phục 5 ca chuẩn' : '↺ Restore 5 defaults'}
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTplModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={tplSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                >
                  {tplSaving ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Lưu khung giờ' : 'Save templates'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
