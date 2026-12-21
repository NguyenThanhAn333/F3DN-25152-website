import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MinimalIllust } from '../../components/MinimalIllustrations';
import { apiClient, ApiError } from '../../services/apiClient';
import {
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceAdminOverviewResponse,
  type AttendanceDepartment,
  type AttendancePunctuality,
  type AttendanceRecordItem,
  type AttendanceWorkMode,
  type OfficialFtcRosterStatusRow,
} from '../../types/attendance';

interface AdminAttendancePanelProps {
  isVi: boolean;
  onToast: (t: { title: string; message?: string; type: 'info' | 'success' | 'warning' | 'error' }) => void;
  onDataChanged: () => void;
}

function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function csvEscape(val: unknown): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const AdminAttendancePanel: React.FC<AdminAttendancePanelProps> = ({
  isVi,
  onToast,
  onDataChanged,
}) => {
  const [subTab, setSubTab] = useState<'records' | 'roster' | 'sessions' | 'biometrics' | 'settings'>('records');
  const [deptFilter, setDeptFilter] = useState<'all' | AttendanceDepartment>('all');
  const [periodFilter, setPeriodFilter] = useState<'week' | 'month' | 'all'>('month');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AttendanceAdminOverviewResponse | null>(null);

  // Create session form
  const [sessTitle, setSessTitle] = useState('');
  const [sessDesc, setSessDesc] = useState('');
  const [sessScope, setSessScope] = useState<'all' | AttendanceDepartment>('all');
  const [sessStart, setSessStart] = useState(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return toDatetimeLocalValue(d.toISOString());
  });
  const [sessEnd, setSessEnd] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    d.setMinutes(0, 0, 0);
    return toDatetimeLocalValue(d.toISOString());
  });
  const [sessGrace, setSessGrace] = useState(10);
  const [sessBusy, setSessBusy] = useState(false);

  // Edit record modal
  const [editingRec, setEditingRec] = useState<AttendanceRecordItem | null>(null);
  const [editIn, setEditIn] = useState('');
  const [editOut, setEditOut] = useState('');
  const [editWorkMode, setEditWorkMode] = useState<AttendanceWorkMode>('lab');
  const [editPunctuality, setEditPunctuality] = useState<AttendancePunctuality>('free');
  const [editGoal, setEditGoal] = useState('');
  const [editWorklog, setEditWorklog] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  // Settings form
  const [newKioskPin, setNewKioskPin] = useState('');
  const [requireApproval, setRequireApproval] = useState(false);
  const [matchThreshold, setMatchThreshold] = useState(0.52);
  const [defaultGrace, setDefaultGrace] = useState(10);
  const [deadlineSheetUrl, setDeadlineSheetUrl] = useState('');
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [sheetsExportUrlDraft, setSheetsExportUrlDraft] = useState('');
  const [sheetsBusy, setSheetsBusy] = useState(false);
  const [cfgBusy, setCfgBusy] = useState(false);
  const [deadlineSyncBusy, setDeadlineSyncBusy] = useState(false);
  const [deletingAdminPkKey, setDeletingAdminPkKey] = useState<string | null>(null);
  const [confirmAdminPkKey, setConfirmAdminPkKey] = useState<string | null>(null);

  // Admin Whitelist Member Management
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberClass, setNewMemberClass] = useState('');
  const [newMemberCode, setNewMemberCode] = useState('');
  const [newMemberDept, setNewMemberDept] = useState<AttendanceDepartment>('tech');
  const [addMemberBusy, setAddMemberBusy] = useState(false);
  const [syncSheetMembersBusy, setSyncSheetMembersBusy] = useState(false);

  const handleSyncMembersFromSheet = async () => {
    setSyncSheetMembersBusy(true);
    try {
      const res = await apiClient.adminSyncMembersFromSheet();
      await loadOverview();
      onDataChanged?.();
      onToast({
        title: isVi
          ? `Đã đồng bộ từ Form Google Sheet (+${res.membersAdded} TV, +${res.mentorsAdded} Mentor)`
          : `Synced from Google Sheet (+${res.membersAdded} members, +${res.mentorsAdded} mentors)`,
        message: isVi
          ? `Tổng: ${res.totalMembers} thành viên chấm công · ${res.totalMentors} Mentor (cập nhật ${res.membersUpdated} TV, ${res.mentorsUpdated} Mentor).`
          : `Total: ${res.totalMembers} members · ${res.totalMentors} mentors.`,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Đồng bộ Form thành viên thất bại' : 'Failed to sync members from Sheet',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSyncSheetMembersBusy(false);
    }
  };

  const [editingMember, setEditingMember] = useState<OfficialFtcRosterStatusRow | null>(null);
  const [editMName, setEditMName] = useState('');
  const [editMEmail, setEditMEmail] = useState('');
  const [editMClass, setEditMClass] = useState('');
  const [editMCode, setEditMCode] = useState('');
  const [editMDept, setEditMDept] = useState<AttendanceDepartment>('tech');
  const [editMEnabled, setEditMEnabled] = useState(true);
  const [editMemberBusy, setEditMemberBusy] = useState(false);
  const [memberActionId, setMemberActionId] = useState<string | null>(null);
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const now = Date.now();
      let from: string | undefined;
      if (periodFilter === 'week') from = new Date(now - 7 * 86400 * 1000).toISOString();
      else if (periodFilter === 'month') from = new Date(now - 30 * 86400 * 1000).toISOString();

      const res = await apiClient.getAttendanceAdminOverview({
        department: deptFilter,
        from,
      });
      setData(res);
      setRequireApproval(res.config.requireFaceApproval);
      setMatchThreshold(res.config.faceMatchThreshold);
      setDefaultGrace(res.config.defaultGraceMinutes);
      setSessGrace(res.config.defaultGraceMinutes);
      setDeadlineSheetUrl(res.config.deadlineSheetUrl || '');
      setSheetsExportUrlDraft(res.config.sheetsExportUrl || '');
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể tải bảng quản trị chấm công' : 'Failed to load admin overview',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [deptFilter, periodFilter, isVi, onToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const officialRosterStatus = useMemo(
    () => data?.allowedMembers || data?.officialRosterStatus || [],
    [data?.allowedMembers, data?.officialRosterStatus]
  );
  const officialNonTech = useMemo(
    () => officialRosterStatus.filter((m) => m.department === 'non-tech'),
    [officialRosterStatus]
  );
  const officialTech = useMemo(
    () => officialRosterStatus.filter((m) => m.department === 'tech'),
    [officialRosterStatus]
  );
  const officialStats = useMemo(() => {
    const total = officialRosterStatus.length;
    const enabled = officialRosterStatus.filter((m) => m.enabled !== false).length;
    const linked = officialRosterStatus.filter((m) => m.linked).length;
    const faceReady = officialRosterStatus.filter((m) => m.hasFace && m.faceStatus !== 'rejected').length;
    const passkeyReady = officialRosterStatus.filter((m) => m.hasPasskey).length;
    return { total, enabled, linked, faceReady, passkeyReady };
  }, [officialRosterStatus]);

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    const q = searchText.trim().toLowerCase();
    if (!q) return data.records;
    return data.records.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q) ||
        r.goal.toLowerCase().includes(q) ||
        (r.worklog || '').toLowerCase().includes(q) ||
        (r.sessionTitle || '').toLowerCase().includes(q)
    );
  }, [data, searchText]);

  const sheetsFeedUrl = useMemo(() => {
    const token = data?.config?.sheetsFeedToken;
    if (!token || typeof window === 'undefined') return '';
    const params = new URLSearchParams({ token });
    if (deptFilter !== 'all') params.set('dept', deptFilter);
    if (periodFilter !== 'all') params.set('range', periodFilter);
    return `${window.location.origin}/api/attendance/sheets/feed.csv?${params.toString()}`;
  }, [data?.config?.sheetsFeedToken, deptFilter, periodFilter]);

  const sheetsImportFormula = sheetsFeedUrl ? `=IMPORTDATA("${sheetsFeedUrl}")` : '';

  const handleCopySheetsText = async (text: string, labelVi: string, labelEn: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onToast({ title: isVi ? `Đã copy ${labelVi}` : `Copied ${labelEn}`, type: 'success' });
    } catch {
      onToast({ title: isVi ? 'Không thể copy tự động, hãy bôi đen copy thủ công' : 'Copy failed', type: 'warning' });
    }
  };

  const handleOpenNewGoogleSheet = async () => {
    if (sheetsImportFormula) {
      try {
        await navigator.clipboard.writeText(sheetsImportFormula);
      } catch {
        // ignore clipboard permission error
      }
    }
    window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
    onToast({
      title: isVi ? 'Đã copy công thức =IMPORTDATA & mở Google Sheets mới' : 'Copied =IMPORTDATA & opened sheets.new',
      message: isVi ? 'Chỉ cần dán (Ctrl+V) vào ô A1 là dữ liệu chấm công tự đồng bộ!' : 'Paste (Ctrl+V) into cell A1 to live-sync!',
      type: 'success',
    });
  };

  const handleSaveSheetsUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetsBusy(true);
    try {
      const res = await apiClient.adminUpdateAttendanceConfig({
        sheetsExportUrl: sheetsExportUrlDraft.trim(),
      });
      setData((prev) => (prev ? { ...prev, config: res.config } : prev));
      setSheetsExportUrlDraft(res.config.sheetsExportUrl || '');
      onToast({
        title: isVi ? 'Đã lưu link Google Sheet chấm công' : 'Saved Attendance Google Sheet link',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Lưu link Google Sheet thất bại' : 'Failed to save Google Sheet link',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleRotateSheetsToken = async () => {
    setSheetsBusy(true);
    try {
      const res = await apiClient.adminUpdateAttendanceConfig({ rotateSheetsToken: true });
      setData((prev) => (prev ? { ...prev, config: res.config } : prev));
      onToast({
        title: isVi ? 'Đã tạo lại Token Google Sheets mới (link cũ đã bị thu hồi)' : 'Rotated Sheets feed token',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Đổi token thất bại' : 'Failed to rotate token',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (!filteredRecords.length) {
      onToast({ title: isVi ? 'Chưa có dữ liệu để xuất' : 'No records to export', type: 'warning' });
      return;
    }
    const headers = [
      'ID',
      isVi ? 'Thành viên' : 'Member',
      'Username',
      isVi ? 'Ban' : 'Department',
      isVi ? 'Tiểu ban' : 'Subteam',
      isVi ? 'Chế độ' : 'Mode',
      isVi ? 'Buổi chuẩn' : 'Session',
      isVi ? 'Đúng giờ' : 'Punctuality',
      isVi ? 'Đi muộn (phút)' : 'Late (min)',
      isVi ? 'Giờ vào' : 'Check-in',
      isVi ? 'Giờ ra' : 'Check-out',
      isVi ? 'Tổng phút' : 'Duration (min)',
      isVi ? 'Xác thực' : 'Auth',
      isVi ? 'Mục tiêu' : 'Goal',
      isVi ? 'Kết quả (Worklog)' : 'Worklog',
      isVi ? 'Trạng thái' : 'Status',
      isVi ? 'Loại chấm công' : 'Entry Type',
    ];
    const rows = filteredRecords.map((r) => [
      r.id,
      r.displayName,
      `@${r.username}`,
      r.department === 'tech' ? 'Tech' : 'Non-Tech',
      getSubteamLabel(r.department, r.subteam, isVi),
      r.workMode === 'lab' ? 'Lab' : 'Online',
      r.sessionTitle || (isVi ? 'Tự do' : 'Free'),
      r.punctuality,
      r.lateMinutes || 0,
      new Date(r.checkInAt).toLocaleString('vi-VN'),
      r.checkOutAt ? new Date(r.checkOutAt).toLocaleString('vi-VN') : '',
      r.durationMinutes ?? '',
      r.authMethods.join('+'),
      r.goal,
      r.worklog || '',
      r.status,
      r.isMakeup ? (isVi ? 'Chấm bù' : 'Makeup') : isVi ? 'Trực tiếp' : 'Live',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `f3dn-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast({
      title: isVi ? 'Đã xuất báo cáo CSV (UTF-8 Excel)' : 'Exported CSV report (UTF-8 Excel)',
      type: 'success',
    });
  };

  const openEditModal = (rec: AttendanceRecordItem) => {
    setEditingRec(rec);
    setEditIn(toDatetimeLocalValue(rec.checkInAt));
    setEditOut(rec.checkOutAt ? toDatetimeLocalValue(rec.checkOutAt) : toDatetimeLocalValue(new Date().toISOString()));
    setEditWorkMode(rec.workMode);
    setEditPunctuality(rec.punctuality);
    setEditGoal(rec.goal);
    setEditWorklog(rec.worklog || '');
    setEditNote('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRec) return;
    setEditBusy(true);
    try {
      await apiClient.adminAdjustAttendanceRecord(editingRec.id, {
        checkInAt: editIn ? new Date(editIn).toISOString() : undefined,
        checkOutAt: editOut ? new Date(editOut).toISOString() : null,
        workMode: editWorkMode,
        punctuality: editPunctuality,
        goal: editGoal,
        worklog: editWorklog,
        editNote: editNote.trim() || undefined,
      });
      onToast({ title: isVi ? 'Đã cập nhật bản ghi chấm công' : 'Updated attendance record', type: 'success' });
      setEditingRec(null);
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Cập nhật thất bại' : 'Update failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      await apiClient.adminDeleteAttendanceRecord(id);
      onToast({ title: isVi ? 'Đã xóa bản ghi' : 'Deleted record', type: 'info' });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể xóa' : 'Delete failed',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessBusy(true);
    try {
      await apiClient.createAttendanceSession({
        title: sessTitle.trim(),
        description: sessDesc.trim() || undefined,
        departmentScope: sessScope,
        startTime: new Date(sessStart).toISOString(),
        endTime: new Date(sessEnd).toISOString(),
        lateGraceMinutes: sessGrace,
      });
      setSessTitle('');
      setSessDesc('');
      onToast({ title: isVi ? 'Đã tạo buổi chuẩn mới' : 'Created standard session', type: 'success' });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Tạo buổi chuẩn thất bại' : 'Failed to create session',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSessBusy(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await apiClient.deleteAttendanceSession(id);
      onToast({ title: isVi ? 'Đã xóa buổi chuẩn' : 'Deleted session', type: 'info' });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({ title: err instanceof Error ? err.message : 'Error', type: 'error' });
    }
  };

  const handleFaceAction = async (userId: string, action: 'approve' | 'reject' | 'reset') => {
    try {
      await apiClient.adminReviewAttendanceFace(userId, action);
      onToast({
        title: isVi ? `Đã cập nhật mẫu khuôn mặt (${action})` : `Face template updated (${action})`,
        type: 'success',
      });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({ title: err instanceof Error ? err.message : 'Error', type: 'error' });
    }
  };

  const handleAdminDeletePasskey = async (userId: string, credentialId: string, label: string) => {
    const key = `${userId}:${credentialId}`;
    setDeletingAdminPkKey(key);
    try {
      await apiClient.adminDeleteAttendancePasskey(userId, credentialId);
      setConfirmAdminPkKey(null);
      onToast({
        title: isVi ? `Đã xóa Passkey "${label}"` : `Deleted Passkey "${label}"`,
        type: 'info',
      });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể xóa Passkey' : 'Failed to delete Passkey',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setDeletingAdminPkKey(null);
    }
  };

  const handleAdminSyncDeadlines = async () => {
    setDeadlineSyncBusy(true);
    try {
      const res = await apiClient.adminSyncAttendanceDeadlines(deadlineSheetUrl.trim() || undefined);
      onToast({
        title: res.ok
          ? isVi
            ? `Đã đồng bộ ${res.summary.total} deadline từ Google Sheet`
            : `Synced ${res.summary.total} deadlines from Google Sheet`
          : isVi
            ? 'Không thể đồng bộ Google Sheet'
            : 'Could not sync Google Sheet',
        message: res.ok ? undefined : res.error,
        type: res.ok ? 'success' : 'warning',
      });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Đồng bộ Sheet thất bại' : 'Sheet sync failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setDeadlineSyncBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !newMemberEmail.trim()) return;
    setAddMemberBusy(true);
    try {
      const res = await apiClient.adminAddAttendanceMember({
        displayName: newMemberName.trim(),
        email: newMemberEmail.trim(),
        className: newMemberClass.trim() || undefined,
        studentCode: newMemberCode.trim() || undefined,
        department: newMemberDept,
      });
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberClass('');
      setNewMemberCode('');
      onToast({
        title: isVi ? `Đã thêm ${res.member.displayName} vào chấm công` : `Added ${res.member.displayName} to roster`,
        message: res.member.email,
        type: 'success',
      });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể thêm thành viên' : 'Failed to add member',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setAddMemberBusy(false);
    }
  };

  const openEditMember = (m: OfficialFtcRosterStatusRow) => {
    setEditingMember(m);
    setEditMName(m.displayName || m.fullName);
    setEditMEmail(m.email || '');
    setEditMClass(m.className || '');
    setEditMCode(m.studentCode || '');
    setEditMDept(m.department);
    setEditMEnabled(m.enabled !== false);
  };

  const handleSaveEditMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setEditMemberBusy(true);
    try {
      await apiClient.adminUpdateAttendanceMember(editingMember.id, {
        displayName: editMName.trim(),
        email: editMEmail.trim(),
        className: editMClass.trim(),
        studentCode: editMCode.trim(),
        department: editMDept,
        enabled: editMEnabled,
      });
      onToast({
        title: isVi ? 'Đã cập nhật thông tin thành viên' : 'Updated member info',
        type: 'success',
      });
      setEditingMember(null);
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Cập nhật thất bại' : 'Update failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setEditMemberBusy(false);
    }
  };

  const handleToggleMemberEnabled = async (m: OfficialFtcRosterStatusRow) => {
    setMemberActionId(m.id);
    try {
      const nextEnabled = m.enabled === false;
      await apiClient.adminUpdateAttendanceMember(m.id, { enabled: nextEnabled });
      onToast({
        title: nextEnabled
          ? isVi
            ? `Đã bật quyền chấm công: ${m.fullName}`
            : `Enabled attendance: ${m.fullName}`
          : isVi
            ? `Đã tạm tắt quyền chấm công: ${m.fullName}`
            : `Disabled attendance: ${m.fullName}`,
        type: 'info',
      });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể đổi trạng thái' : 'Toggle failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setMemberActionId(null);
    }
  };

  const handleDeleteMember = async (m: OfficialFtcRosterStatusRow) => {
    setMemberActionId(m.id);
    try {
      await apiClient.adminDeleteAttendanceMember(m.id);
      setConfirmDeleteMemberId(null);
      onToast({
        title: isVi ? `Đã gỡ ${m.fullName} khỏi danh sách chấm công` : `Removed ${m.fullName} from roster`,
        type: 'info',
      });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể gỡ thành viên' : 'Failed to remove member',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setMemberActionId(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfgBusy(true);
    try {
      await apiClient.adminUpdateAttendanceConfig({
        newKioskPin: newKioskPin.trim() || undefined,
        requireFaceApproval: requireApproval,
        faceMatchThreshold: matchThreshold,
        defaultGraceMinutes: defaultGrace,
        deadlineSheetUrl: deadlineSheetUrl.trim(),
      });
      setNewKioskPin('');
      onToast({ title: isVi ? 'Đã lưu cấu hình Kiosk & Sinh trắc học' : 'Saved Kiosk & Biometric settings', type: 'success' });
      await loadOverview();
      onDataChanged();
    } catch (err) {
      onToast({
        title: isVi ? 'Lưu cấu hình thất bại' : 'Save failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setCfgBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: isVi ? 'Đang trong ca' : 'Active Now',
            value: String(data?.stats.activeCount ?? 0),
            sub: isVi ? 'Trực tiếp' : 'Live shifts',
            color: 'var(--green)',
          },
          {
            label: isVi ? 'Tổng giờ công' : 'Total Hours',
            value: formatHours(data?.stats.totalMinutes ?? 0),
            sub: `Tech: ${formatHours(data?.stats.techMinutes ?? 0)} · Non-Tech: ${formatHours(data?.stats.nonTechMinutes ?? 0)}`,
            color: 'var(--accent)',
          },
          {
            label: isVi ? 'Tỷ lệ đúng giờ' : 'On-time Rate',
            value: `${data?.stats.onTimeRate ?? 100}%`,
            sub: `${data?.stats.onTimeCount ?? 0} ${isVi ? 'đúng giờ' : 'on-time'} · ${data?.stats.lateCount ?? 0} ${isVi ? 'muộn' : 'late'}`,
            color: 'var(--amber)',
          },
          {
            label: isVi ? 'Số lượt chấm công' : 'Total Shifts',
            value: String(data?.stats.totalRecords ?? 0),
            sub: `${data?.members.length ?? 0} ${isVi ? 'tài khoản' : 'accounts'}`,
            color: 'var(--fg)',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border p-4"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
              {kpi.label}
            </div>
            <div className="text-2xl font-bold mt-1" style={{ color: kpi.color }}>
              {kpi.value}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--fg-muted)' }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'records', label: isVi ? 'Bảng công & Worklog' : 'Attendance & Worklog' },
              {
                id: 'roster',
                label: isVi
                  ? `Danh sách chấm công (${officialStats.enabled}/${officialStats.total})`
                  : `Allowed Roster (${officialStats.enabled}/${officialStats.total})`,
              },
              { id: 'sessions', label: isVi ? 'Lịch buổi chuẩn' : 'Standard Sessions' },
              { id: 'biometrics', label: isVi ? 'Quản lý khuôn mặt & Passkey' : 'Faces & Passkeys' },
              { id: 'settings', label: isVi ? 'Cài đặt Kiosk & PIN' : 'Kiosk & PIN Settings' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className="px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer"
              style={{
                background: subTab === t.id ? 'var(--accent-fill)' : 'var(--bg-raised)',
                borderColor: subTab === t.id ? 'var(--accent)' : 'var(--line)',
                color: subTab === t.id ? 'var(--on-accent)' : 'var(--fg)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSheetsModalOpen(true)}
            className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer transition hover:brightness-110"
            style={{ background: 'var(--accent-fill)', borderColor: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            {isVi ? 'Link Google Sheets (Live)' : 'Live Google Sheets'}
          </button>

          {data?.config?.sheetsExportUrl && (
            <a
              href={data.config.sheetsExportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-full text-xs font-bold border no-underline transition hover:brightness-110"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Mở Sheet đội ↗' : 'Open Team Sheet ↗'}
            </a>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer"
            style={{ background: 'rgba(125,211,176,0.16)', borderColor: 'var(--green)', color: 'var(--green)' }}
          >
            ⬇ {isVi ? 'Xuất CSV / Excel' : 'Export CSV / Excel'}
          </button>
        </div>
      </div>

      {/* TAB 1: Records & Worklog */}
      {subTab === 'records' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value as 'all' | AttendanceDepartment)}
              className="rounded-xl border px-3 py-2 text-xs"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              <option value="all">{isVi ? 'Tất cả 2 ban' : 'All Departments'}</option>
              <option value="tech">{isVi ? 'Ban Tech' : 'Tech Dept'}</option>
              <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech Dept'}</option>
            </select>

            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value as 'week' | 'month' | 'all')}
              className="rounded-xl border px-3 py-2 text-xs"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              <option value="week">{isVi ? '7 ngày gần nhất' : 'Last 7 days'}</option>
              <option value="month">{isVi ? '30 ngày gần nhất' : 'Last 30 days'}</option>
              <option value="all">{isVi ? 'Toàn bộ lịch sử' : 'All time'}</option>
            </select>

            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={isVi ? 'Lọc theo tên, mục tiêu, worklog...' : 'Filter by member, goal, worklog...'}
              className="flex-1 min-w-[200px] rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            />
          </div>

          <div
            className="rounded-2xl border overflow-x-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            {loading ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Đang tải dữ liệu...' : 'Loading...'}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Không có bản ghi chấm công nào trong bộ lọc này.' : 'No attendance records match this filter.'}
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                    <th className="py-3 px-3">{isVi ? 'Thành viên' : 'Member'}</th>
                    <th className="py-3 px-3">{isVi ? 'Ban' : 'Dept'}</th>
                    <th className="py-3 px-3">{isVi ? 'Thời gian' : 'Time'}</th>
                    <th className="py-3 px-3">{isVi ? 'Mục tiêu & Worklog' : 'Goal & Worklog'}</th>
                    <th className="py-3 px-3">{isVi ? 'Trạng thái' : 'Status'}</th>
                    <th className="py-3 px-3 text-right">{isVi ? 'Thao tác' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((r) => (
                    <tr key={r.id} className="border-b align-top" style={{ borderColor: 'var(--line)' }}>
                      <td className="py-3 px-3">
                        <div className="font-semibold">{r.displayName}</div>
                        <div style={{ color: 'var(--fg-faint)' }}>@{r.username}</div>
                        <div className="font-mono text-[10px] mt-0.5" style={{ color: 'var(--accent)' }}>
                          {r.authMethods.join(' + ')}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold">{getDepartmentLabel(r.department, isVi)}</div>
                        <div style={{ color: 'var(--fg-faint)' }}>{getSubteamLabel(r.department, r.subteam, isVi)}</div>
                        <div className="text-[10px] mt-0.5">{r.workMode === 'lab' ? 'Lab' : 'Online'}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div>In: {new Date(r.checkInAt).toLocaleString('vi-VN')}</div>
                        <div>
                          Out:{' '}
                          {r.checkOutAt ? new Date(r.checkOutAt).toLocaleString('vi-VN') : <span style={{ color: 'var(--green)' }}>Active</span>}
                        </div>
                        {r.durationMinutes !== undefined && (
                          <div className="font-mono font-semibold mt-0.5" style={{ color: 'var(--accent)' }}>
                            {formatHours(r.durationMinutes)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        {r.sessionTitle && (
                          <div className="font-mono text-[10px] mb-0.5" style={{ color: 'var(--accent)' }}>
                            [{r.sessionTitle}]
                          </div>
                        )}
                        <div>
                          <b>{isVi ? 'Mục tiêu:' : 'Goal:'}</b> {r.goal}
                        </div>
                        {r.worklog && (
                          <div className="mt-1" style={{ color: 'var(--fg-muted)' }}>
                            <b>Worklog:</b> {r.worklog}
                          </div>
                        )}
                        {r.editHistory && r.editHistory.length > 0 && (
                          <div className="text-[10px] mt-1" style={{ color: 'var(--amber)' }}>
                            ✎ {isVi ? `Đã chỉnh sửa (${r.editHistory.length})` : `Edited (${r.editHistory.length})`} — {r.editHistory[0].note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                            style={{
                              background:
                                r.punctuality === 'late'
                                  ? 'rgba(242,139,130,0.16)'
                                  : r.punctuality === 'on-time'
                                    ? 'rgba(125,211,176,0.16)'
                                    : 'var(--accent-soft)',
                              color:
                                r.punctuality === 'late'
                                  ? 'var(--danger)'
                                  : r.punctuality === 'on-time'
                                    ? 'var(--green)'
                                    : 'var(--accent)',
                            }}
                          >
                            {r.punctuality === 'on-time'
                              ? isVi
                                ? 'Đúng giờ'
                                : 'On-time'
                              : r.punctuality === 'late'
                                ? `${isVi ? 'Muộn' : 'Late'} ${r.lateMinutes || 0}m`
                                : isVi
                                  ? 'Ca tự do'
                                  : 'Free'}
                          </span>
                          {r.isMakeup && (
                            <span
                              className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                              style={{
                                background: 'rgba(240,207,133,0.18)',
                                color: 'var(--amber)',
                              }}
                            >
                              {isVi ? 'Chấm bù' : 'Makeup'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer"
                          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                        >
                          {isVi ? 'Sửa / Đóng ca' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(r.id)}
                          className="px-2 py-1 rounded-lg border text-[11px] cursor-pointer"
                          style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 1B: Admin-Managed Attendance Whitelist Roster */}
      {subTab === 'roster' && (
        <div className="space-y-5">
          {/* Quick Add Member to Attendance Whitelist */}
          <form
            onSubmit={handleAddMember}
            className="rounded-2xl border p-5 space-y-3.5"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  {isVi ? 'CHỈ THÀNH VIÊN TRONG DANH SÁCH NÀY MỚI ĐƯỢC HIỆN & CHẤM CÔNG' : 'ONLY MEMBERS IN THIS LIST CAN ACCESS ATTENDANCE'}
                </div>
                <h3 className="font-bold text-sm mt-0.5">
                  {isVi ? '➕ Thêm thành viên mới vào danh sách chấm công' : '➕ Add Member to Attendance Roster'}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncSheetMembersBusy}
                  onClick={handleSyncMembersFromSheet}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                  style={{ background: 'rgba(125,211,176,0.16)', borderColor: 'var(--green)', color: 'var(--green)' }}
                >
                  {syncSheetMembersBusy
                    ? isVi
                      ? 'Đang đồng bộ...'
                      : 'Syncing...'
                    : isVi
                      ? '↻ Đồng bộ từ Form Google Sheet (TV + Mentor)'
                      : '↻ Sync from Google Sheet Form'}
                </button>
                <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                  {officialStats.enabled}/{officialStats.total} {isVi ? 'đang bật' : 'enabled'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>{isVi ? 'Họ và tên *' : 'Full Name *'}</span>
                <input
                  required
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder={isVi ? 'VD: Nguyễn Văn A' : 'e.g. Nguyen Van A'}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>Email *</span>
                <input
                  required
                  type="email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  placeholder="member@gmail.com"
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>{isVi ? 'Lớp' : 'Class'}</span>
                <input
                  value={newMemberClass}
                  onChange={(e) => setNewMemberClass(e.target.value)}
                  placeholder="11A2"
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none font-mono"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>{isVi ? 'Mã học sinh' : 'Student ID'}</span>
                <input
                  value={newMemberCode}
                  onChange={(e) => setNewMemberCode(e.target.value.toUpperCase())}
                  placeholder="FHH31692"
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none font-mono"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>{isVi ? 'Ban *' : 'Department *'}</span>
                <select
                  value={newMemberDept}
                  onChange={(e) => setNewMemberDept(e.target.value as AttendanceDepartment)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="tech">{isVi ? 'Ban Tech' : 'Tech Dept'}</option>
                  <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech Dept'}</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={addMemberBusy || !newMemberName.trim() || !newMemberEmail.trim()}
                className="px-5 py-2 rounded-full text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
              >
                {addMemberBusy
                  ? isVi
                    ? 'Đang thêm...'
                    : 'Adding...'
                  : isVi
                    ? '+ Thêm vào chấm công'
                    : '+ Add to Attendance'}
              </button>
            </div>
          </form>

          {/* Roster Readiness Summary Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              className="rounded-2xl border p-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'ĐANG BẬT QUYỀN' : 'ENABLED'}
              </div>
              <div className="text-xl font-bold mt-1" style={{ color: 'var(--green)' }}>
                {officialStats.enabled} / {officialStats.total}
              </div>
            </div>
            <div
              className="rounded-2xl border p-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'ĐÃ LIÊN KẾT TÀI KHOẢN' : 'LINKED ACCOUNTS'}
              </div>
              <div className="text-xl font-bold mt-1" style={{ color: 'var(--accent)' }}>
                {officialStats.linked} / {officialStats.total}
              </div>
            </div>
            <div
              className="rounded-2xl border p-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'ĐÃ ĐĂNG KÝ KHUÔN MẶT AI' : 'FACE AI ENROLLED'}
              </div>
              <div className="text-xl font-bold mt-1" style={{ color: 'var(--green)' }}>
                {officialStats.faceReady} / {officialStats.total}
              </div>
            </div>
            <div
              className="rounded-2xl border p-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'ĐÃ ĐĂNG KÝ PASSKEY' : 'PASSKEY ENROLLED'}
              </div>
              <div className="text-xl font-bold mt-1" style={{ color: 'var(--amber)' }}>
                {officialStats.passkeyReady} / {officialStats.total}
              </div>
            </div>
          </div>

          {[
            {
              key: 'non-tech',
              title: isVi
                ? `Ban Non-Tech (${officialNonTech.length} thành viên)`
                : `Non-Tech Dept (${officialNonTech.length} members)`,
              badgeColor: 'var(--amber)',
              rows: officialNonTech,
              startIndex: 1,
            },
            {
              key: 'tech',
              title: isVi
                ? `Ban Tech (${officialTech.length} thành viên)`
                : `Tech Dept (${officialTech.length} members)`,
              badgeColor: 'var(--accent)',
              rows: officialTech,
              startIndex: officialNonTech.length + 1,
            },
          ].map((group) => (
            <div
              key={group.key}
              className="rounded-2xl border overflow-hidden"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div
                className="px-4 py-3 border-b flex items-center justify-between gap-2"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
              >
                <h3 className="font-bold text-sm" style={{ color: group.badgeColor }}>
                  {group.title}
                </h3>
                <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                  {group.rows.filter((r) => r.enabled !== false).length}/{group.rows.length}{' '}
                  {isVi ? 'đang bật' : 'enabled'} · {group.rows.filter((r) => r.linked).length}{' '}
                  {isVi ? 'đã liên kết' : 'linked'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">{isVi ? 'Họ tên & Email' : 'Name & Email'}</th>
                      <th className="py-2.5 px-3">{isVi ? 'Lớp · Mã HS' : 'Class · ID'}</th>
                      <th className="py-2.5 px-3">{isVi ? 'Tài khoản' : 'Account'}</th>
                      <th className="py-2.5 px-3">{isVi ? 'Khuôn mặt' : 'Face AI'}</th>
                      <th className="py-2.5 px-3">Passkey</th>
                      <th className="py-2.5 px-3 text-right">{isVi ? 'Giờ công' : 'Hours'}</th>
                      <th className="py-2.5 px-3 text-right">{isVi ? 'Thao tác' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.rows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                          {isVi ? 'Chưa có thành viên nào trong ban này.' : 'No members in this department yet.'}
                        </td>
                      </tr>
                    ) : (
                      group.rows.map((m, idx) => {
                        const isRowBusy = memberActionId === m.id;
                        const isEnabled = m.enabled !== false;
                        return (
                          <tr
                            key={m.id || m.email}
                            className="border-b"
                            style={{
                              borderColor: 'var(--line)',
                              opacity: isEnabled ? 1 : 0.58,
                            }}
                          >
                            <td className="py-2.5 px-3 font-mono" style={{ color: 'var(--fg-faint)' }}>
                              {group.startIndex + idx}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                                <span>{m.displayName || m.fullName}</span>
                                {m.isActiveNow && (
                                  <span
                                    className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold"
                                    style={{ background: 'rgba(125,211,176,0.18)', color: 'var(--green)' }}
                                  >
                                    LIVE
                                  </span>
                                )}
                                {!isEnabled && (
                                  <span
                                    className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold"
                                    style={{ background: 'rgba(242,139,130,0.16)', color: 'var(--danger)' }}
                                  >
                                    {isVi ? 'ĐÃ TẮT' : 'DISABLED'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                {m.email}
                              </div>
                              {m.subteam && (
                                <div className="text-[10px]" style={{ color: 'var(--fg-muted)' }}>
                                  {getSubteamLabel(m.department, m.subteam, isVi)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                              {m.className || m.studentCode ? (
                                <span
                                  className="px-2 py-0.5 rounded-full border text-[11px]"
                                  style={{
                                    background: 'var(--bg-sunken)',
                                    borderColor: 'var(--line-strong)',
                                    color: 'var(--fg)',
                                  }}
                                >
                                  {[m.className, m.studentCode].filter(Boolean).join(' · ')}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--fg-faint)' }}>—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {m.linked ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold"
                                  style={{ background: 'rgba(125,211,176,0.16)', color: 'var(--green)' }}
                                >
                                  ✓ @{m.linkedUsername}
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono"
                                  style={{ background: 'var(--bg-sunken)', color: 'var(--fg-faint)' }}
                                >
                                  {isVi ? 'Chưa liên kết' : 'Not linked'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                                style={{
                                  background:
                                    m.hasFace && m.faceStatus === 'approved'
                                      ? 'rgba(125,211,176,0.16)'
                                      : m.hasFace && m.faceStatus === 'pending'
                                        ? 'rgba(240,207,133,0.16)'
                                        : m.faceStatus === 'rejected'
                                          ? 'rgba(242,139,130,0.16)'
                                          : 'var(--bg-sunken)',
                                  color:
                                    m.hasFace && m.faceStatus === 'approved'
                                      ? 'var(--green)'
                                      : m.hasFace && m.faceStatus === 'pending'
                                        ? 'var(--amber)'
                                        : m.faceStatus === 'rejected'
                                          ? 'var(--danger)'
                                          : 'var(--fg-faint)',
                                }}
                              >
                                {m.hasFace
                                  ? m.faceStatus === 'approved'
                                    ? isVi
                                      ? '✓ Đã đăng ký'
                                      : '✓ Ready'
                                    : m.faceStatus === 'pending'
                                      ? isVi
                                        ? 'Chờ duyệt'
                                        : 'Pending'
                                      : m.faceStatus === 'rejected'
                                        ? isVi
                                          ? 'Bị từ chối'
                                          : 'Rejected'
                                        : m.faceStatus
                                  : isVi
                                    ? 'Chưa có'
                                    : 'None'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {m.hasPasskey ? (
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                                  style={{ background: 'rgba(125,211,176,0.16)', color: 'var(--green)' }}
                                >
                                  ✓ {m.passkeysCount} {isVi ? 'thiết bị' : 'keys'}
                                </span>
                              ) : (
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                                  style={{ background: 'var(--bg-sunken)', color: 'var(--fg-faint)' }}
                                >
                                  {isVi ? 'Chưa có' : 'None'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                              {formatHours(m.totalMinutes)}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => void handleToggleMemberEnabled(m)}
                                className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                style={{
                                  background: isEnabled ? 'rgba(125,211,176,0.14)' : 'var(--bg-sunken)',
                                  borderColor: isEnabled ? 'var(--green)' : 'var(--line-strong)',
                                  color: isEnabled ? 'var(--green)' : 'var(--fg-muted)',
                                }}
                                title={isEnabled ? (isVi ? 'Tạm tắt quyền chấm công' : 'Disable') : isVi ? 'Bật lại quyền chấm công' : 'Enable'}
                              >
                                {isEnabled ? (isVi ? 'Bật' : 'On') : isVi ? 'Tắt' : 'Off'}
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => openEditMember(m)}
                                className="px-2 py-1 rounded-lg border text-[11px] cursor-pointer disabled:opacity-50"
                                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                              >
                                {isVi ? 'Sửa' : 'Edit'}
                              </button>
                              {confirmDeleteMemberId === m.id ? (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => void handleDeleteMember(m)}
                                  className="px-2 py-1 rounded-lg border-0 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  style={{ background: 'var(--danger)', color: '#fff' }}
                                >
                                  {isVi ? 'Chắc chắn gỡ?' : 'Confirm?'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => setConfirmDeleteMemberId(m.id)}
                                  className="px-2 py-1 rounded-lg border text-[11px] cursor-pointer disabled:opacity-50"
                                  style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                                >
                                  {isVi ? 'Gỡ' : 'Remove'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Standard Sessions */}
      {subTab === 'sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr] gap-5">
          <form
            onSubmit={handleCreateSession}
            className="rounded-2xl border p-5 space-y-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <h3 className="font-bold text-sm">{isVi ? 'Tạo Buổi Lab / Buổi họp chuẩn' : 'Create Standard Session'}</h3>
            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Tên buổi' : 'Session title'}</span>
              <input
                required
                value={sessTitle}
                onChange={(e) => setSessTitle(e.target.value)}
                placeholder={isVi ? 'VD: Buổi Lab Thứ 7 — Tech & Non-Tech' : 'e.g. Saturday Lab Session'}
                className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Áp dụng cho ban' : 'Department scope'}</span>
                <select
                  value={sessScope}
                  onChange={(e) => setSessScope(e.target.value as 'all' | AttendanceDepartment)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="all">{isVi ? 'Toàn đội (2 ban)' : 'All Team'}</option>
                  <option value="tech">{isVi ? 'Chỉ Ban Tech' : 'Tech Only'}</option>
                  <option value="non-tech">{isVi ? 'Chỉ Ban Non-Tech' : 'Non-Tech Only'}</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Ngưỡng trễ (phút)' : 'Late grace (min)'}</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={sessGrace}
                  onChange={(e) => setSessGrace(Number(e.target.value))}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Bắt đầu' : 'Start time'}</span>
                <input
                  type="datetime-local"
                  required
                  value={sessStart}
                  onChange={(e) => setSessStart(e.target.value)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Kết thúc' : 'End time'}</span>
                <input
                  type="datetime-local"
                  required
                  value={sessEnd}
                  onChange={(e) => setSessEnd(e.target.value)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Ghi chú (tuỳ chọn)' : 'Notes (optional)'}</span>
              <input
                value={sessDesc}
                onChange={(e) => setSessDesc(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <button
              type="submit"
              disabled={sessBusy}
              className="w-full py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {sessBusy ? '...' : isVi ? '+ Tạo buổi chuẩn' : '+ Create Session'}
            </button>
          </form>

          <div
            className="rounded-2xl border p-5 space-y-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <h3 className="font-bold text-sm">
              {isVi ? 'Danh sách buổi chuẩn' : 'Scheduled Sessions'} ({data?.sessions.length ?? 0})
            </h3>
            <div
              data-lenis-prevent
              data-lenis-prevent-wheel
              data-lenis-prevent-touch
              onWheel={(e) => e.stopPropagation()}
              className="space-y-2 max-h-96 overflow-y-auto overscroll-contain touch-pan-y"
            >
              {(data?.sessions || []).map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border p-3 flex items-start justify-between gap-3 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                >
                  <div>
                    <div className="font-bold">{s.title}</div>
                    <div className="mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                      {new Date(s.startTime).toLocaleString('vi-VN')} → {new Date(s.endTime).toLocaleTimeString('vi-VN')}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {s.departmentScope === 'all'
                        ? isVi
                          ? 'Toàn đội'
                          : 'All Team'
                        : getDepartmentLabel(s.departmentScope, isVi)}{' '}
                      · {isVi ? `Ân hạn ${s.lateGraceMinutes} phút` : `${s.lateGraceMinutes}m grace`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s.id)}
                    className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer"
                    style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                  >
                    {isVi ? 'Xóa' : 'Delete'}
                  </button>
                </div>
              ))}
              {(!data?.sessions || data.sessions.length === 0) && (
                <div className="text-xs py-6 text-center" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Chưa có buổi chuẩn nào.' : 'No scheduled sessions yet.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Biometrics, Passkeys & Face Templates */}
      {subTab === 'biometrics' && (
        <div
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          className="rounded-2xl border overflow-x-auto"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                <th className="py-3 px-3">{isVi ? 'Thành viên & Setup' : 'Member & Setup'}</th>
                <th className="py-3 px-3">{isVi ? 'Phân ban' : 'Department'}</th>
                <th className="py-3 px-3">{isVi ? 'Danh sách Passkey (tên theo thành viên)' : 'Passkeys (Named by Member)'}</th>
                <th className="py-3 px-3">{isVi ? 'Khuôn mặt 128-d' : 'Face Template'}</th>
                <th className="py-3 px-3">{isVi ? 'Tổng giờ' : 'Hours'}</th>
                <th className="py-3 px-3 text-right">{isVi ? 'Quản lý mẫu mặt' : 'Face Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {(data?.members || []).map((m) => {
                const memberPasskeys = m.passkeys || [];
                const setupOk = m.setupStatus?.isComplete;
                return (
                  <tr key={m.userId} className="border-b align-top" style={{ borderColor: 'var(--line)' }}>
                    <td className="py-3 px-3">
                      <div className="font-semibold">{m.displayName}</div>
                      <div style={{ color: 'var(--fg-faint)' }}>
                        @{m.username} · {m.uid}
                        {(m.profile?.className || m.profile?.studentCode) && (
                          <span className="ml-1.5 font-mono" style={{ color: 'var(--accent)' }}>
                            · {[m.profile.className, m.profile.studentCode].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      {m.setupStatus && (
                        <div className="mt-1">
                          <span
                            className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                            style={{
                              background: setupOk ? 'rgba(125,211,176,0.16)' : 'rgba(240,207,133,0.16)',
                              color: setupOk ? 'var(--green)' : 'var(--amber)',
                            }}
                          >
                            {setupOk
                              ? isVi
                                ? '✓ Setup 3/3'
                                : '✓ Setup 3/3'
                              : isVi
                                ? `Thiếu: ${m.setupStatus.missing.join(', ')}`
                                : `Missing: ${m.setupStatus.missing.join(', ')}`}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {m.profile ? (
                        <>
                          <div className="font-semibold">{getDepartmentLabel(m.profile.department, isVi)}</div>
                          <div style={{ color: 'var(--fg-faint)' }}>
                            {getSubteamLabel(m.profile.department, m.profile.subteam, isVi)}
                          </div>
                        </>
                      ) : (
                        <span style={{ color: 'var(--fg-faint)' }}>{isVi ? 'Chưa thiết lập' : 'Not set'}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 min-w-[230px]">
                      {memberPasskeys.length === 0 ? (
                        <span style={{ color: 'var(--fg-faint)' }}>
                          {isVi ? 'Chưa đăng ký Passkey' : 'No Passkey'}
                        </span>
                      ) : (
                        <div className="space-y-1.5">
                          {memberPasskeys.map((pk) => {
                            const pkKey = `${m.userId}:${pk.id}`;
                            const isDeleting = deletingAdminPkKey === pkKey;
                            return (
                              <div
                                key={pk.id}
                                className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2"
                                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-[11px] break-words">{pk.deviceName}</div>
                                  <div className="text-[10px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                    {new Date(pk.createdAt).toLocaleDateString('vi-VN')}
                                  </div>
                                </div>
                                {confirmAdminPkKey === pkKey ? (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => void handleAdminDeletePasskey(m.userId, pk.id, pk.deviceName)}
                                      className="px-2 py-0.5 rounded-md border-0 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                      style={{ background: 'var(--danger)', color: '#fff' }}
                                    >
                                      {isDeleting ? '...' : isVi ? 'Xác nhận' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => setConfirmAdminPkKey(null)}
                                      className="px-1.5 py-0.5 rounded-md border text-[10px] cursor-pointer"
                                      style={{ borderColor: 'var(--line)', color: 'var(--fg-muted)', background: 'transparent' }}
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={Boolean(deletingAdminPkKey)}
                                    onClick={() => setConfirmAdminPkKey(pkKey)}
                                    className="px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                                    style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'transparent' }}
                                  >
                                    {isVi ? 'Xóa' : 'Del'}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                        style={{
                          background:
                            m.profile?.faceStatus === 'approved'
                              ? 'rgba(125,211,176,0.16)'
                              : m.profile?.faceStatus === 'pending'
                                ? 'rgba(240,207,133,0.16)'
                                : m.profile?.faceStatus === 'rejected'
                                  ? 'rgba(242,139,130,0.16)'
                                  : 'var(--bg-sunken)',
                          color:
                            m.profile?.faceStatus === 'approved'
                              ? 'var(--green)'
                              : m.profile?.faceStatus === 'pending'
                                ? 'var(--amber)'
                                : m.profile?.faceStatus === 'rejected'
                                  ? 'var(--danger)'
                                  : 'var(--fg-faint)',
                        }}
                      >
                        {m.profile?.faceStatus || 'none'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono">{formatHours(m.totalMinutes)}</td>
                    <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                      {m.profile?.hasFace && m.profile.faceStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleFaceAction(m.userId, 'approve')}
                          className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer"
                          style={{ borderColor: 'var(--green)', color: 'var(--green)', background: 'transparent' }}
                        >
                          {isVi ? 'Duyệt' : 'Approve'}
                        </button>
                      )}
                      {m.profile?.hasFace && (
                        <button
                          type="button"
                          onClick={() => handleFaceAction(m.userId, 'reset')}
                          className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer"
                          style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'transparent' }}
                        >
                          {isVi ? 'Xóa mặt' : 'Reset Face'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: Kiosk & Policy Settings */}
      {subTab === 'settings' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl border p-5 max-w-xl space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
        >
          <h3 className="font-bold text-sm">{isVi ? 'Cài đặt chế độ Kiosk & Sinh trắc học' : 'Kiosk & Biometric Policy'}</h3>
          <label className="block space-y-1 text-xs">
            <span>
              {isVi
                ? `Đổi mã PIN chế độ Kiosk (4–8 chữ số · Mặc định hiện tại: ${data?.config.hasCustomKioskPin ? 'Đã tùy chỉnh' : '25152'})`
                : `Change Kiosk Admin PIN (4–8 digits · Current: ${data?.config.hasCustomKioskPin ? 'Custom' : '25152'})`}
            </span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={newKioskPin}
              onChange={(e) => setNewKioskPin(e.target.value.replace(/\D/g, ''))}
              placeholder={isVi ? 'Để trống nếu không đổi...' : 'Leave blank to keep current...'}
              className="w-full rounded-xl border px-3 py-2 text-sm font-mono tracking-widest outline-none"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            />
          </label>

          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
            />
            <span>
              {isVi
                ? 'Yêu cầu Admin duyệt mẫu khuôn mặt mới trước khi cho phép chấm công bằng mặt'
                : 'Require Admin approval before newly enrolled face templates can be used'}
            </span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Ngưỡng khớp khuôn mặt (0.35–0.65)' : 'Face match threshold (0.35–0.65)'}</span>
              <input
                type="number"
                step="0.02"
                min={0.35}
                max={0.65}
                value={matchThreshold}
                onChange={(e) => setMatchThreshold(Number(e.target.value))}
                className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Phút ân hạn mặc định' : 'Default grace minutes'}</span>
              <input
                type="number"
                min={0}
                max={60}
                value={defaultGrace}
                onChange={(e) => setDefaultGrace(Number(e.target.value))}
                className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
          </div>

          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
          >
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">
                <MinimalIllust name="calendar" size={14} /> {isVi ? 'Link Google Sheet Deadline (CSV Sync)' : 'Deadline Google Sheet URL (CSV Sync)'}
              </span>
              <input
                type="url"
                value={deadlineSheetUrl}
                onChange={(e) => setDeadlineSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--fg-faint)' }}>
              <span>
                {isVi
                  ? 'Để trống để khôi phục Google Sheet mặc định của F3DN.'
                  : 'Leave blank to restore the default F3DN Google Sheet.'}
              </span>
              <button
                type="button"
                disabled={deadlineSyncBusy}
                onClick={() => void handleAdminSyncDeadlines()}
                className="px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                {deadlineSyncBusy ? '...' : isVi ? '↻ Đồng bộ Sheet ngay' : '↻ Sync Sheet Now'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={cfgBusy}
            className="px-5 py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer"
            style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            {cfgBusy ? '...' : isVi ? 'Lưu cấu hình' : 'Save Settings'}
          </button>
        </form>
      )}

      {/* Edit Allowed Member Modal */}
      {editingMember && (
        <div
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
          style={{ background: 'rgba(2,18,47,0.78)', backdropFilter: 'blur(8px)' }}
        >
          <form
            onSubmit={handleSaveEditMember}
            onWheel={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border p-5 space-y-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {isVi ? `Sửa thành viên · ${editingMember.fullName}` : `Edit Member · ${editingMember.fullName}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="h-8 w-8 rounded-full border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                ✕
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Họ và tên *' : 'Full Name *'}</span>
              <input
                required
                value={editMName}
                onChange={(e) => setEditMName(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span>Email *</span>
              <input
                required
                type="email"
                value={editMEmail}
                onChange={(e) => setEditMEmail(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Lớp' : 'Class'}</span>
                <input
                  value={editMClass}
                  onChange={(e) => setEditMClass(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Mã học sinh' : 'Student ID'}</span>
                <input
                  value={editMCode}
                  onChange={(e) => setEditMCode(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Ban' : 'Department'}</span>
                <select
                  value={editMDept}
                  onChange={(e) => setEditMDept(e.target.value as AttendanceDepartment)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="tech">{isVi ? 'Ban Tech' : 'Tech Dept'}</option>
                  <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech Dept'}</option>
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={editMEnabled}
                onChange={(e) => setEditMEnabled(e.target.checked)}
              />
              <span>
                {isVi ? 'Cho phép tài khoản này truy cập & chấm công' : 'Allow this account to access attendance'}
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 rounded-full text-xs border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={editMemberBusy}
                className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {editMemberBusy ? '...' : isVi ? 'Lưu thông tin' : 'Save Member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Record Modal */}
      {editingRec && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          style={{ background: 'rgba(2,18,47,0.78)', backdropFilter: 'blur(8px)' }}
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl border p-5 space-y-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {isVi ? `Chỉnh sửa ca công · ${editingRec.displayName}` : `Edit Shift · ${editingRec.displayName}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRec(null)}
                className="h-8 w-8 rounded-full border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Giờ Check-in' : 'Check-in time'}</span>
                <input
                  type="datetime-local"
                  value={editIn}
                  onChange={(e) => setEditIn(e.target.value)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Giờ Check-out' : 'Check-out time'}</span>
                <input
                  type="datetime-local"
                  value={editOut}
                  onChange={(e) => setEditOut(e.target.value)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Chế độ làm việc' : 'Work mode'}</span>
                <select
                  value={editWorkMode}
                  onChange={(e) => setEditWorkMode(e.target.value as AttendanceWorkMode)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="lab">{isVi ? 'Tại Lab' : 'At Lab'}</option>
                  <option value="online">Online</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span>{isVi ? 'Trạng thái đúng giờ' : 'Punctuality'}</span>
                <select
                  value={editPunctuality}
                  onChange={(e) => setEditPunctuality(e.target.value as AttendancePunctuality)}
                  className="w-full rounded-xl border px-2.5 py-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="on-time">{isVi ? 'Đúng giờ' : 'On-time'}</option>
                  <option value="late">{isVi ? 'Đi muộn' : 'Late'}</option>
                  <option value="free">{isVi ? 'Ca tự do' : 'Free'}</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Mục tiêu' : 'Goal'}</span>
              <input
                value={editGoal}
                onChange={(e) => setEditGoal(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span>Worklog</span>
              <textarea
                rows={2}
                value={editWorklog}
                onChange={(e) => setEditWorklog(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span>{isVi ? 'Lý do chỉnh sửa (lưu vết)' : 'Edit reason (audit log)'}</span>
              <input
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder={isVi ? 'VD: Quên check-out lúc rời Lab' : 'e.g. Forgot to check out'}
                className="w-full rounded-xl border px-3 py-2 text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingRec(null)}
                className="px-4 py-2 rounded-full text-xs border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {editBusy ? '...' : isVi ? 'Lưu chỉnh sửa' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Google Sheets Live Sync (SaaS) Modal */}
      {sheetsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 18, 47, 0.72)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setSheetsModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-3xl border p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  GOOGLE SHEETS LIVE SYNC · SAAS FEED
                </div>
                <h3 className="text-lg font-bold mt-0.5">
                  {isVi ? 'Kết nối Bảng chấm công sang Google Sheets' : 'Live Sync Attendance to Google Sheets'}
                </h3>
                <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Dán công thức bên dưới vào ô A1 trên Google Sheets — dữ liệu chấm công (theo bộ lọc Ban & Thời gian hiện tại) sẽ tự cập nhật trực tiếp từ server.'
                    : 'Paste the formula below into cell A1 in Google Sheets to auto-sync live attendance records.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetsModalOpen(false)}
                className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 rounded-2xl border p-4" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase font-bold" style={{ color: 'var(--green)' }}>
                  {isVi ? 'Bước 1 · Công thức đồng bộ trực tiếp (dán vào ô A1)' : 'Step 1 · Live formula (paste into A1)'}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopySheetsText(sheetsImportFormula, 'công thức =IMPORTDATA', 'formula')}
                  className="px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  {isVi ? 'Copy công thức' : 'Copy formula'}
                </button>
              </div>
              <code
                className="block w-full rounded-xl border px-3 py-2 text-[11px] font-mono break-all select-all"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                {sheetsImportFormula || '—'}
              </code>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleOpenNewGoogleSheet}
                  className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
                  style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                >
                  {isVi ? '+ Tạo Google Sheet mới (sheets.new) & Copy công thức ↗' : '+ Create Google Sheet (sheets.new) & Copy ↗'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopySheetsText(sheetsFeedUrl, 'link CSV Feed', 'CSV Feed URL')}
                  className="px-3 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  {isVi ? 'Copy link CSV Feed' : 'Copy CSV Feed URL'}
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveSheetsUrl}
              className="space-y-2.5 rounded-2xl border p-4"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
            >
              <div className="text-[11px] font-mono uppercase font-bold" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Bước 2 · Lưu link Google Sheet chấm công của đội (để mở nhanh 1 chạm)' : 'Step 2 · Save your team Google Sheet URL'}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={sheetsExportUrlDraft}
                  onChange={(e) => setSheetsExportUrlDraft(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 rounded-xl border px-3 py-2 text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
                <button
                  type="submit"
                  disabled={sheetsBusy}
                  className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer shrink-0"
                  style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                >
                  {sheetsBusy ? '...' : isVi ? 'Lưu link Sheet' : 'Save Sheet URL'}
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]" style={{ color: 'var(--fg-faint)' }}>
              <span>
                {isVi
                  ? 'Bảo mật: Link Feed dùng token riêng. Đổi token nếu muốn thu hồi link cũ.'
                  : 'Security: Feed uses a private token. Rotate to revoke old links.'}
              </span>
              <button
                type="button"
                disabled={sheetsBusy}
                onClick={handleRotateSheetsToken}
                className="px-3 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--amber)', color: 'var(--amber)' }}
              >
                {isVi ? 'Đổi Token bảo mật' : 'Rotate Token'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
