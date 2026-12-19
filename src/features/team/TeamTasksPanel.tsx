import React, { useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../../services/apiClient';
import type { ToastItem } from '../../types';
import {
  getDeptScopeLabel,
  getParticipantDeptLabel,
  getTeamRoleLabel,
  type TeamDepartmentScope,
  type TeamIdentity,
  type TeamRosterItem,
  type TeamTask,
  type TeamTaskPriority,
  type TeamTaskStatus,
  type WeeklyMentorTaskSummary,
} from '../../types/team';

interface TeamTasksPanelProps {
  isVi: boolean;
  me: TeamIdentity;
  roster: TeamRosterItem[];
  tasks: TeamTask[];
  focusedTaskId: string | null;
  onClearFocusedTask: () => void;
  onTaskUpserted: (task: TeamTask) => void;
  onTaskDeleted: (taskId: string) => void;
  onToast: (toast: Omit<ToastItem, 'id'>) => void;
}

type TaskFilterTab = 'all' | 'mine' | 'feedback' | 'active' | 'completed';

function getPriorityMeta(priority: TeamTaskPriority, isVi: boolean) {
  switch (priority) {
    case 'urgent':
      return { label: isVi ? 'Khẩn cấp' : 'Urgent', color: 'var(--danger)' };
    case 'high':
      return { label: isVi ? 'Cao' : 'High', color: 'var(--amber)' };
    case 'medium':
      return { label: isVi ? 'Trung bình' : 'Medium', color: 'var(--accent)' };
    case 'low':
      return { label: isVi ? 'Thấp' : 'Low', color: 'var(--fg-faint)' };
  }
}

function getStatusMeta(status: TeamTaskStatus, isVi: boolean) {
  switch (status) {
    case 'todo':
      return { label: isVi ? 'Chưa làm' : 'To do', color: 'var(--fg-faint)' };
    case 'in_progress':
      return { label: isVi ? 'Đang làm' : 'In progress', color: 'var(--accent)' };
    case 'review_requested':
      return { label: isVi ? 'Chờ Feedback' : 'Feedback requested', color: 'var(--amber)' };
    case 'changes_requested':
      return { label: isVi ? 'Cần chỉnh sửa' : 'Changes requested', color: 'var(--danger)' };
    case 'completed':
      return { label: isVi ? 'Hoàn thành' : 'Completed', color: 'var(--green)' };
  }
}

function getTodayIsoLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function formatIsoDm(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : iso;
}

interface QuickTaskRow {
  id: string;
  title: string;
  assigneeKeys: string[];
}

function makeQuickRow(): QuickTaskRow {
  return {
    id: `qr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    assigneeKeys: [],
  };
}

function formatDateTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TeamTasksPanel: React.FC<TeamTasksPanelProps> = ({
  isVi,
  me,
  roster,
  tasks,
  focusedTaskId,
  onClearFocusedTask,
  onTaskUpserted,
  onTaskDeleted,
  onToast,
}) => {
  const [filterTab, setFilterTab] = useState<TaskFilterTab>('all');
  const [deptFilter, setDeptFilter] = useState<'all' | 'tech' | 'non-tech'>('all');
  const [search, setSearch] = useState('');

  // Selected task detail modal
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Create / Edit Task modal (Manager)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formDept, setFormDept] = useState<TeamDepartmentScope>('all');
  const [formPriority, setFormPriority] = useState<TeamTaskPriority>('medium');
  const [formDueDate, setFormDueDate] = useState('');
  const [formAssigneeKeys, setFormAssigneeKeys] = useState<string[]>([]);
  const [formSaving, setFormSaving] = useState(false);

  // Report submission form inside Task Detail
  const [reportSummary, setReportSummary] = useState('');
  const [reportProofUrl, setReportProofUrl] = useState('');
  const [reportMarkComplete, setReportMarkComplete] = useState(true);
  const [reportRequestFeedback, setReportRequestFeedback] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);

  // Quick daily task assigner (Manager)
  const [quickDate, setQuickDate] = useState<string>(() => getTodayIsoLocal());
  const [quickRows, setQuickRows] = useState<QuickTaskRow[]>(() => [makeQuickRow()]);
  const [openPickerRowId, setOpenPickerRowId] = useState<string | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);

  // Weekly Mentor Summary (Manager)
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [weeklySummary, setWeeklySummary] = useState<WeeklyMentorTaskSummary | null>(null);
  const [weeklyEmailConfigured, setWeeklyEmailConfigured] = useState(false);
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [weeklySending, setWeeklySending] = useState(false);
  const [weeklyShowEmpty, setWeeklyShowEmpty] = useState(false);

  // Feedback request form (Member/Mentor)
  const [fbRequestMsg, setFbRequestMsg] = useState('');
  const [fbRequestBusy, setFbRequestBusy] = useState(false);

  // Manager feedback reply form
  const [fbReplyMsg, setFbReplyMsg] = useState('');
  const [fbReplyBusy, setFbReplyBusy] = useState(false);

  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (focusedTaskId) {
      setSelectedTaskId(focusedTaskId);
      onClearFocusedTask();
    }
  }, [focusedTaskId, onClearFocusedTask]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) || null : null),
    [selectedTaskId, tasks]
  );

  const feedbackCount = useMemo(() => tasks.filter((t) => t.feedbackRequested).length, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (deptFilter !== 'all' && t.department !== deptFilter && t.department !== 'all') return false;
      if (filterTab === 'mine' && !t.assignees.some((a) => a.memberKey === me.memberKey)) return false;
      if (filterTab === 'feedback' && !t.feedbackRequested) return false;
      if (filterTab === 'active' && t.status === 'completed') return false;
      if (filterTab === 'completed' && t.status !== 'completed') return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.assignees.map((a) => a.displayName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [deptFilter, filterTab, me.memberKey, search, tasks]);

  const openCreateModal = () => {
    setEditingTaskId(null);
    setFormTitle('');
    setFormDesc('');
    setFormDept('all');
    setFormPriority('medium');
    setFormDueDate('');
    setFormAssigneeKeys([]);
    setEditorOpen(true);
  };

  const openEditModal = (task: TeamTask) => {
    setEditingTaskId(task.id);
    setFormTitle(task.title);
    setFormDesc(task.description);
    setFormDept(task.department);
    setFormPriority(task.priority);
    setFormDueDate(task.dueDate || '');
    setFormAssigneeKeys(task.assignees.map((a) => a.memberKey));
    setEditorOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setFormSaving(true);
    try {
      if (editingTaskId) {
        const res = await apiClient.updateTeamTask(editingTaskId, {
          title: formTitle.trim(),
          description: formDesc.trim(),
          department: formDept,
          priority: formPriority,
          dueDate: formDueDate || null,
          assigneeKeys: formAssigneeKeys,
        });
        onTaskUpserted(res.task);
        onToast({ title: isVi ? 'Đã cập nhật Task' : 'Task updated', type: 'success' });
      } else {
        const res = await apiClient.createTeamTask({
          title: formTitle.trim(),
          description: formDesc.trim(),
          department: formDept,
          priority: formPriority,
          dueDate: formDueDate || undefined,
          assigneeKeys: formAssigneeKeys,
        });
        onTaskUpserted(res.task);
        onToast({ title: isVi ? 'Đã tạo & giao Task mới' : 'Task created & assigned', type: 'success' });
      }
      setEditorOpen(false);
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể lưu Task' : 'Failed to save task',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setFormSaving(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm(isVi ? 'Bạn chắc chắn muốn xóa Task này?' : 'Delete this task?')) return;
    try {
      await apiClient.deleteTeamTask(taskId);
      onTaskDeleted(taskId);
      if (selectedTaskId === taskId) setSelectedTaskId(null);
      onToast({ title: isVi ? 'Đã xóa Task' : 'Task deleted', type: 'info' });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể xóa Task' : 'Delete failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleToggleComplete = async (task: TeamTask) => {
    const nextStatus = task.status === 'completed' ? 'in_progress' : 'completed';
    setStatusBusyId(task.id);
    try {
      const res = await apiClient.updateTeamTaskStatus(task.id, nextStatus);
      onTaskUpserted(res.task);
      onToast({
        title:
          nextStatus === 'completed'
            ? isVi
              ? 'Đã đánh dấu hoàn thành Task'
              : 'Marked task as completed'
            : isVi
              ? 'Đã mở lại Task'
              : 'Reopened task',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể đổi trạng thái' : 'Status update failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setStatusBusyId(null);
    }
  };

  const loadWeeklySummary = async (weekStart?: string) => {
    if (!me.canManage) return;
    setWeeklyLoading(true);
    try {
      const res = await apiClient.getWeeklyMentorTaskSummary(weekStart);
      setWeeklySummary(res.summary);
      setWeeklyEmailConfigured(res.emailConfigured);
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể tải tổng hợp tuần' : 'Could not load weekly summary',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setWeeklyLoading(false);
    }
  };

  useEffect(() => {
    if (weeklyOpen && me.canManage) {
      void loadWeeklySummary(weeklySummary?.weekStart);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeklyOpen, tasks.length]);

  const handleQuickAssignAll = async (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = quickRows
      .map((r) => ({ ...r, title: r.title.trim() }))
      .filter((r) => r.title.length > 0);
    if (validRows.length === 0) {
      onToast({
        title: isVi ? 'Vui lòng nhập ít nhất 1 nhiệm vụ nhỏ' : 'Enter at least one task',
        type: 'warning',
      });
      return;
    }
    setQuickBusy(true);
    const succeededIds = new Set<string>();
    try {
      for (const row of validRows) {
        const res = await apiClient.createTeamTask({
          title: row.title,
          description: '',
          department: 'all',
          priority: 'medium',
          dueDate: quickDate || undefined,
          assigneeKeys: row.assigneeKeys,
        });
        onTaskUpserted(res.task);
        succeededIds.add(row.id);
      }
      setQuickRows([makeQuickRow()]);
      setOpenPickerRowId(null);
      onToast({
        title: isVi
          ? `Đã giao ${succeededIds.size} nhiệm vụ (${formatIsoDm(quickDate)}) & gửi thông báo tới thành viên`
          : `Assigned ${succeededIds.size} tasks & notified members`,
        type: 'success',
      });
    } catch (err) {
      if (succeededIds.size > 0) {
        setQuickRows((prev) => {
          const remaining = prev.filter((r) => !succeededIds.has(r.id));
          return remaining.length > 0 ? remaining : [makeQuickRow()];
        });
      }
      onToast({
        title: isVi ? 'Giao nhiệm vụ thất bại' : 'Assignment failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setQuickBusy(false);
    }
  };

  const handleSendWeeklyToMentors = async () => {
    if (!weeklySummary) return;
    setWeeklySending(true);
    try {
      const res = await apiClient.sendWeeklyMentorTaskSummary({
        weekStart: weeklySummary.weekStart,
        sendEmail: true,
      });
      setWeeklySummary(res.summary);
      setWeeklyEmailConfigured(res.emailConfigured);
      onToast({
        title: isVi ? 'Đã gửi tổng hợp tuần đến Mentor' : 'Weekly summary sent to Mentors',
        message: isVi
          ? `${res.notifiedCount} thông báo trong web${res.emailSent > 0 ? ` · ${res.emailSent} email Gmail` : ''}`
          : `${res.notifiedCount} in-app notifications${res.emailSent > 0 ? ` · ${res.emailSent} emails` : ''}`,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể gửi tổng hợp tuần' : 'Send failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setWeeklySending(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    const trimmedSummary = reportSummary.trim();
    const trimmedProof = reportProofUrl.trim();
    if (!trimmedSummary && !trimmedProof) {
      onToast({
        title: isVi
          ? 'Hãy nhập báo cáo hoặc dán link Google kết quả'
          : 'Enter a report summary or paste a Google result link',
        type: 'warning',
      });
      return;
    }
    setReportBusy(true);
    try {
      const res = await apiClient.submitTeamTaskReport(selectedTask.id, {
        summary: trimmedSummary,
        proofUrl: trimmedProof || undefined,
        markStatus: reportMarkComplete ? 'completed' : 'in_progress',
        requestFeedback: reportRequestFeedback,
      });
      onTaskUpserted(res.task);
      setReportSummary('');
      setReportProofUrl('');
      setReportMarkComplete(true);
      setReportRequestFeedback(false);
      onToast({
        title: reportRequestFeedback
          ? isVi
            ? 'Đã gửi báo cáo & yêu cầu Feedback tới Mentor'
            : 'Sent report & feedback request to Mentors'
          : isVi
            ? 'Đã gửi báo cáo tới Mentor'
            : 'Report sent to Mentors',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể gửi báo cáo' : 'Report failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setReportBusy(false);
    }
  };

  const handleRequestFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !fbRequestMsg.trim()) return;
    setFbRequestBusy(true);
    try {
      const res = await apiClient.requestTeamTaskFeedback(selectedTask.id, fbRequestMsg.trim());
      onTaskUpserted(res.task);
      setFbRequestMsg('');
      onToast({
        title: isVi ? 'Đã gửi yêu cầu Feedback tới Mentor/Admin' : 'Feedback requested from Mentors',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể gửi yêu cầu Feedback' : 'Request failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setFbRequestBusy(false);
    }
  };

  const handleManagerFeedback = async (decision: 'comment' | 'approve' | 'request_changes') => {
    if (!selectedTask) return;
    if (decision !== 'approve' && !fbReplyMsg.trim()) {
      onToast({
        title: isVi ? 'Vui lòng nhập nội dung phản hồi Feedback' : 'Please enter feedback message',
        type: 'warning',
      });
      return;
    }
    setFbReplyBusy(true);
    try {
      const res = await apiClient.replyTeamTaskFeedback(selectedTask.id, {
        message:
          fbReplyMsg.trim() ||
          (isVi ? 'Đã duyệt hoàn thành Task.' : 'Approved task completion.'),
        decision,
      });
      onTaskUpserted(res.task);
      setFbReplyMsg('');
      onToast({
        title:
          decision === 'approve'
            ? isVi
              ? 'Đã duyệt hoàn thành Task'
              : 'Task approved'
            : decision === 'request_changes'
              ? isVi
                ? 'Đã gửi yêu cầu chỉnh sửa'
                : 'Changes requested'
              : isVi
                ? 'Đã gửi phản hồi Feedback'
                : 'Feedback sent',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể gửi phản hồi' : 'Feedback failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setFbReplyBusy(false);
    }
  };

  const sortedRoster = useMemo(() => {
    return [...roster].sort((a, b) => {
      const aM = a.department === 'mentor' ? 1 : 0;
      const bM = b.department === 'mentor' ? 1 : 0;
      if (aM !== bM) return aM - bM;
      return a.displayName.localeCompare(b.displayName, 'vi');
    });
  }, [roster]);

  const rosterNameByKey = useMemo(
    () => new Map(roster.map((r) => [r.memberKey, r.displayName])),
    [roster]
  );

  const validQuickCount = quickRows.filter((r) => r.title.trim().length > 0).length;

  return (
    <div className="space-y-5">
      {/* Quick Daily Task Assigner (Manager / Mentor) */}
      {me.canManage && (
        <form
          onSubmit={handleQuickAssignAll}
          className="rounded-2xl border p-4 sm:p-5 space-y-3"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Giao nhanh nhiệm vụ theo ngày' : 'Quick Daily Task Assignment'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Chọn ngày → thêm nhiệm vụ nhỏ → gắn tên thành viên → Giao (tự báo vào giao diện thành viên).'
                  : 'Pick date → add sub-tasks → pick members → Assign (notifies members in-app).'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--fg-muted)' }}>
                <span>{isVi ? 'Ngày:' : 'Date:'}</span>
                <input
                  type="date"
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border text-xs font-mono"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
              <button
                type="button"
                onClick={() => setWeeklyOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
                style={{
                  background: weeklyOpen ? 'var(--accent-fill)' : 'var(--bg-raised)',
                  borderColor: weeklyOpen ? 'var(--accent)' : 'var(--line-strong)',
                  color: weeklyOpen ? 'var(--on-accent)' : 'var(--fg)',
                }}
              >
                {isVi ? 'Tổng hợp tuần Mentor' : 'Weekly Mentor Digest'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {quickRows.map((row, idx) => {
              const pickerOpen = openPickerRowId === row.id;
              return (
                <div
                  key={row.id}
                  className="rounded-xl border p-2.5 space-y-2"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <span className="font-mono text-[11px] font-bold shrink-0 px-1.5" style={{ color: 'var(--fg-faint)' }}>
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) =>
                        setQuickRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, title: e.target.value } : r))
                        )
                      }
                      placeholder={isVi ? 'Gõ tên nhiệm vụ nhỏ...' : 'Type task title...'}
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border text-xs"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOpenPickerRowId(pickerOpen ? null : row.id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
                        style={{
                          background: pickerOpen || row.assigneeKeys.length > 0 ? 'var(--accent-fill)' : 'var(--bg-raised)',
                          borderColor: pickerOpen || row.assigneeKeys.length > 0 ? 'var(--accent)' : 'var(--line-strong)',
                          color: pickerOpen || row.assigneeKeys.length > 0 ? 'var(--on-accent)' : 'var(--fg)',
                        }}
                      >
                        {row.assigneeKeys.length > 0
                          ? `+ Tên (${row.assigneeKeys.length})`
                          : isVi
                            ? '+ Tên'
                            : '+ Member'}
                      </button>
                      {quickRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuickRows((prev) => prev.filter((r) => r.id !== row.id));
                            if (pickerOpen) setOpenPickerRowId(null);
                          }}
                          aria-label={isVi ? 'Xóa dòng' : 'Remove row'}
                          className="w-7 h-7 rounded-lg border text-xs font-bold cursor-pointer"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--danger)' }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  {row.assigneeKeys.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-6">
                      {row.assigneeKeys.map((k) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                        >
                          <span>{rosterNameByKey.get(k) || k}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setQuickRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, assigneeKeys: r.assigneeKeys.filter((x) => x !== k) }
                                    : r
                                )
                              )
                            }
                            className="border-0 bg-transparent p-0 text-[11px] cursor-pointer"
                            style={{ color: 'var(--fg-faint)' }}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {pickerOpen && (
                    <div
                      data-lenis-prevent
                      data-lenis-prevent-wheel
                      data-lenis-prevent-touch
                      onWheel={(e) => e.stopPropagation()}
                      className="rounded-xl border p-2 flex flex-wrap gap-1.5 max-h-40 overflow-y-auto"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                    >
                      {sortedRoster.map((member) => {
                        const checked = row.assigneeKeys.includes(member.memberKey);
                        return (
                          <button
                            key={member.memberKey}
                            type="button"
                            onClick={() =>
                              setQuickRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? {
                                        ...r,
                                        assigneeKeys: checked
                                          ? r.assigneeKeys.filter((x) => x !== member.memberKey)
                                          : [...r.assigneeKeys, member.memberKey],
                                      }
                                    : r
                                )
                              )
                            }
                            className="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition"
                            style={{
                              background: checked ? 'var(--accent-fill)' : 'var(--bg-sunken)',
                              borderColor: checked ? 'var(--accent)' : 'var(--line)',
                              color: checked ? 'var(--on-accent)' : 'var(--fg)',
                            }}
                          >
                            {checked ? '✓ ' : ''}
                            {member.displayName}
                            {member.className ? ` (${member.className})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setQuickRows((prev) => [...prev, makeQuickRow()])}
              className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? '+ Nhiệm vụ nhỏ' : '+ Add sub-task'}
            </button>
            <button
              type="submit"
              disabled={quickBusy || validQuickCount === 0}
              className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {quickBusy
                ? isVi
                  ? 'Đang giao...'
                  : 'Assigning...'
                : isVi
                  ? `Giao${validQuickCount > 0 ? ` (${validQuickCount})` : ''}`
                  : `Assign${validQuickCount > 0 ? ` (${validQuickCount})` : ''}`}
            </button>
          </div>
        </form>
      )}

      {/* Weekly Mentor Summary (1x/week per member) */}
      {me.canManage && weeklyOpen && (
        <div
          className="rounded-2xl border p-4 sm:p-5 space-y-4"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--accent)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Tổng hợp Task theo tuần gửi Mentor' : 'Weekly Mentor Task Summary'}
                </h3>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                  style={{ background: 'var(--bg-raised)', color: 'var(--fg-muted)', border: '1px solid var(--line)' }}
                >
                  {isVi ? 'Tự động gửi 1 lần/tuần (CN 19:00)' : 'Auto 1x/week (Sun 19:00)'}
                </span>
                {weeklySummary?.lastSentWeek === weeklySummary?.weekStart && weeklySummary && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                    style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                  >
                    {isVi ? 'Đã gửi tuần này' : 'Sent this week'}
                  </span>
                )}
              </div>
              {weeklySummary && (
                <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                  {formatIsoDm(weeklySummary.weekStart)} – {formatIsoDm(weeklySummary.weekEnd)}/{weeklySummary.weekEnd.slice(0, 4)} ·{' '}
                  {isVi
                    ? `Tổng ${weeklySummary.totalTasks} task · Đã xong ${weeklySummary.totalCompleted} · Chưa xong ${weeklySummary.totalIncomplete}`
                    : `${weeklySummary.totalTasks} total · ${weeklySummary.totalCompleted} done · ${weeklySummary.totalIncomplete} open`}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={weeklyLoading || !weeklySummary}
                onClick={() => weeklySummary && void loadWeeklySummary(shiftIsoDate(weeklySummary.weekStart, -7))}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                ←
              </button>
              <button
                type="button"
                disabled={weeklyLoading}
                onClick={() => void loadWeeklySummary()}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                {isVi ? 'Tuần này' : 'This week'}
              </button>
              <button
                type="button"
                disabled={weeklyLoading || !weeklySummary}
                onClick={() => weeklySummary && void loadWeeklySummary(shiftIsoDate(weeklySummary.weekStart, 7))}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                →
              </button>
              <button
                type="button"
                disabled={!weeklySummary}
                onClick={() => {
                  if (!weeklySummary) return;
                  void navigator.clipboard.writeText(weeklySummary.summaryText);
                  onToast({ title: isVi ? 'Đã copy tổng hợp tuần' : 'Copied weekly summary', type: 'success' });
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {isVi ? 'Copy text' : 'Copy'}
              </button>
              <button
                type="button"
                disabled={weeklySending || !weeklySummary}
                onClick={handleSendWeeklyToMentors}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {weeklySending
                  ? isVi
                    ? 'Đang gửi...'
                    : 'Sending...'
                  : isVi
                    ? `Gửi Mentor${weeklyEmailConfigured ? ' (Web + Gmail)' : ''}`
                    : 'Send to Mentors'}
              </button>
            </div>
          </div>

          {weeklyLoading && !weeklySummary ? (
            <div className="text-xs py-4 text-center" style={{ color: 'var(--fg-muted)' }}>
              {isVi ? 'Đang tổng hợp dữ liệu tuần...' : 'Loading weekly summary...'}
            </div>
          ) : weeklySummary ? (
            <div className="space-y-2.5">
              {weeklySummary.members
                .filter((m) => weeklyShowEmpty || m.totalTasks > 0)
                .map((m) => (
                  <div
                    key={m.memberKey}
                    className="rounded-xl border p-3 space-y-1.5"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <strong style={{ color: 'var(--fg)' }}>
                        {m.displayName}
                        {m.className ? ` · ${m.className}` : ''}
                      </strong>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? `Tổng số task: ${m.totalTasks}` : `Total: ${m.totalTasks}`}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full font-bold"
                          style={{
                            background: m.incompleteCount > 0 ? 'var(--amber)' : 'var(--green)',
                            color: 'var(--fg-inverse)',
                          }}
                        >
                          {isVi ? `Chưa hoàn thành: ${m.incompleteCount}` : `Open: ${m.incompleteCount}`}
                        </span>
                      </div>
                    </div>
                    {m.tasks.length > 0 ? (
                      <ul className="space-y-1 pl-3 text-xs">
                        {m.tasks.map((t) => (
                          <li key={t.id} className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedTaskId(t.id)}
                              className="text-left border-0 bg-transparent p-0 cursor-pointer hover:underline"
                              style={{ color: 'var(--fg-muted)' }}
                            >
                              <span className="font-mono font-bold" style={{ color: 'var(--fg)' }}>
                                {isVi ? `Ngày ${t.dateDisplay}` : t.dateDisplay}
                              </span>{' '}
                              — {t.title}
                            </button>
                            <div className="flex items-center gap-2 shrink-0">
                              {t.latestProofUrl && (
                                <a
                                  href={t.latestProofUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[10px] font-bold underline"
                                  style={{ color: 'var(--accent)' }}
                                >
                                  {isVi ? 'Link GG' : 'Link'}
                                </a>
                              )}
                              <span
                                className="font-mono text-[10px] font-bold"
                                style={{ color: t.completed ? 'var(--green)' : t.feedbackRequested ? 'var(--amber)' : 'var(--fg-faint)' }}
                              >
                                {t.completed
                                  ? isVi
                                    ? 'Đã xong'
                                    : 'Done'
                                  : t.feedbackRequested
                                    ? isVi
                                      ? 'Chờ Feedback'
                                      : 'Feedback'
                                    : isVi
                                      ? 'Chưa xong'
                                      : 'Open'}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Không có task trong tuần này.' : 'No tasks this week.'}
                      </div>
                    )}
                  </div>
                ))}

              {weeklySummary.members.every((m) => m.totalTasks === 0) && (
                <div className="text-xs text-center py-3" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? 'Chưa có task nào được giao trong tuần này.' : 'No tasks in this week.'}
                </div>
              )}

              {weeklySummary.members.some((m) => m.totalTasks === 0) && (
                <button
                  type="button"
                  onClick={() => setWeeklyShowEmpty((v) => !v)}
                  className="text-[11px] font-semibold underline border-0 bg-transparent p-0 cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  {weeklyShowEmpty
                    ? isVi
                      ? 'Ẩn thành viên chưa có task'
                      : 'Hide members with 0 tasks'
                    : isVi
                      ? 'Hiện cả thành viên chưa có task trong tuần'
                      : 'Show members with 0 tasks'}
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Toolbar */}
      <div
        className="rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: isVi ? `Tất cả (${tasks.length})` : `All (${tasks.length})` },
              { id: 'mine', label: isVi ? 'Task của tôi' : 'My Tasks' },
              {
                id: 'feedback',
                label: isVi ? `Cần Feedback (${feedbackCount})` : `Needs Feedback (${feedbackCount})`,
              },
              { id: 'active', label: isVi ? 'Đang mở' : 'Active' },
              { id: 'completed', label: isVi ? 'Hoàn thành' : 'Completed' },
            ] as Array<{ id: TaskFilterTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
              style={{
                background: filterTab === t.id ? 'var(--accent-fill)' : 'var(--bg-raised)',
                borderColor:
                  filterTab === t.id
                    ? 'var(--accent)'
                    : t.id === 'feedback' && feedbackCount > 0
                      ? 'var(--amber)'
                      : 'var(--line)',
                color: filterTab === t.id ? 'var(--on-accent)' : 'var(--fg-muted)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value as 'all' | 'tech' | 'non-tech')}
            className="px-3 py-2 rounded-xl border text-xs"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <option value="all">{isVi ? 'Mọi ban' : 'All depts'}</option>
            <option value="tech">{isVi ? 'Ban Tech' : 'Tech'}</option>
            <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech'}</option>
          </select>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isVi ? 'Tìm task hoặc người phụ trách...' : 'Search tasks...'}
            className="px-3 py-2 rounded-xl border text-xs min-w-[180px]"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          />

          {me.canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {isVi ? '+ Giao Task mới' : '+ Assign Task'}
            </button>
          )}
        </div>
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center space-y-2"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)' }}
        >
          <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
            {isVi ? 'Chưa có Task nào phù hợp bộ lọc' : 'No matching tasks found'}
          </div>
          <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
            {me.canManage
              ? isVi
                ? 'Bấm "+ Giao Task mới" để tạo công việc và phân công cho thành viên đội.'
                : 'Click "+ Assign Task" to create and assign work to team members.'
              : isVi
                ? 'Khi Mentor/Admin giao Task mới, bạn sẽ thấy ngay tại đây và nhận thông báo.'
                : 'Assigned tasks from Mentors/Admins will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTasks.map((task) => {
            const pMeta = getPriorityMeta(task.priority, isVi);
            const sMeta = getStatusMeta(task.status, isVi);
            const isMine = task.assignees.some((a) => a.memberKey === me.memberKey);
            const isDone = task.status === 'completed';
            const latestProofUrl = task.reports.find((r) => Boolean(r.proofUrl))?.proofUrl;

            return (
              <article
                key={task.id}
                className="rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3 transition"
                style={{
                  background: 'var(--bg-glass)',
                  borderColor: task.feedbackRequested
                    ? 'var(--amber)'
                    : isMine
                      ? 'var(--accent)'
                      : 'var(--line-strong)',
                }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                        style={{ color: sMeta.color, borderColor: sMeta.color, background: 'var(--bg-sunken)' }}
                      >
                        {sMeta.label}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                        style={{ color: pMeta.color, background: 'var(--bg-raised)' }}
                      >
                        {pMeta.label}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                        style={{ color: 'var(--fg-muted)', background: 'var(--bg-raised)' }}
                      >
                        {getDeptScopeLabel(task.department, isVi)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={statusBusyId === task.id}
                      onClick={() => handleToggleComplete(task)}
                      title={isDone ? (isVi ? 'Mở lại Task' : 'Reopen') : isVi ? 'Check hoàn thành' : 'Mark completed'}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0"
                      style={{
                        background: isDone ? 'var(--green)' : 'var(--bg-raised)',
                        borderColor: isDone ? 'var(--green)' : 'var(--line-strong)',
                        color: isDone ? 'var(--fg-inverse)' : 'var(--fg)',
                      }}
                    >
                      {isDone ? '✓ ' + (isVi ? 'Xong' : 'Done') : isVi ? 'Check xong' : 'Complete'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(task.id)}
                    className="text-left border-0 bg-transparent p-0 cursor-pointer block w-full"
                  >
                    <h4
                      className="text-sm sm:text-base font-bold leading-snug hover:underline"
                      style={{ color: 'var(--fg)' }}
                    >
                      {task.title}
                    </h4>
                  </button>

                  {task.description && (
                    <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                      {task.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {task.assignees.length === 0 ? (
                      <span className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Chưa gán người phụ trách' : 'Unassigned'}
                      </span>
                    ) : (
                      task.assignees.map((a) => (
                        <span
                          key={a.memberKey}
                          className="px-2 py-0.5 rounded-full text-[11px] border"
                          style={{
                            background: a.memberKey === me.memberKey ? 'var(--accent-soft)' : 'var(--bg-raised)',
                            borderColor: a.memberKey === me.memberKey ? 'var(--accent)' : 'var(--line)',
                            color: 'var(--fg)',
                          }}
                        >
                          {a.displayName}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div
                  className="pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  style={{ borderTop: '1px solid var(--line)', color: 'var(--fg-faint)' }}
                >
                  <div className="flex flex-wrap items-center gap-3 font-mono">
                    {task.dueDate && (
                      <span>
                        {isVi ? 'Hạn:' : 'Due:'} <strong style={{ color: 'var(--fg-muted)' }}>{task.dueDate}</strong>
                      </span>
                    )}
                    <span>
                      {task.reports.length} {isVi ? 'báo cáo' : 'reports'}
                    </span>
                    <span>
                      {task.feedbackThread.length} feedback
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {latestProofUrl && (
                      <a
                        href={latestProofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border no-underline"
                        style={{
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        {isVi ? 'Mở link kết quả ↗' : 'Result link ↗'}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(task.id)}
                      className="px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    >
                      {isVi ? 'Báo cáo & Link GG →' : 'Report & Link →'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Task Detail Modal (Reports, Status, Two-way Feedback) */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.75)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setSelectedTaskId(null)}
        >
          <div
            className="w-full max-w-3xl rounded-3xl border p-5 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                    style={{
                      color: getStatusMeta(selectedTask.status, isVi).color,
                      borderColor: getStatusMeta(selectedTask.status, isVi).color,
                    }}
                  >
                    {getStatusMeta(selectedTask.status, isVi).label}
                  </span>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                    style={{ color: getPriorityMeta(selectedTask.priority, isVi).color, background: 'var(--bg-sunken)' }}
                  >
                    {getPriorityMeta(selectedTask.priority, isVi).label}
                  </span>
                  <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                    {getDeptScopeLabel(selectedTask.department, isVi)}
                    {selectedTask.dueDate ? ` · ${isVi ? 'Hạn' : 'Due'} ${selectedTask.dueDate}` : ''}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold" style={{ color: 'var(--fg)' }}>
                  {selectedTask.title}
                </h3>
                <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Giao bởi' : 'Assigned by'}: <strong>{selectedTask.createdByName}</strong>
                  {selectedTask.approvedBy && (
                    <span className="ml-2" style={{ color: 'var(--green)' }}>
                      · {isVi ? 'Đã duyệt bởi' : 'Approved by'} {selectedTask.approvedBy}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {me.canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedTask)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    >
                      {isVi ? 'Sửa' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(selectedTask.id)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{ background: 'var(--bg-glass)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                    >
                      {isVi ? 'Xóa' : 'Delete'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(null)}
                  className="border-0 bg-transparent text-xl cursor-pointer px-1"
                  style={{ color: 'var(--fg-faint)' }}
                >
                  ×
                </button>
              </div>
            </div>

            {selectedTask.description && (
              <div
                className="rounded-2xl border p-4 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed"
                style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
              >
                {selectedTask.description}
              </div>
            )}

            {/* Quick Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5" style={{ borderColor: 'var(--line)', background: 'var(--bg-glass)' }}>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span style={{ color: 'var(--fg-faint)' }}>{isVi ? 'Phụ trách:' : 'Assignees:'}</span>
                {selectedTask.assignees.map((a) => (
                  <span
                    key={a.memberKey}
                    className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                    style={{ background: 'var(--bg-raised)', color: 'var(--fg)' }}
                  >
                    {a.displayName}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {(['todo', 'in_progress', 'completed'] as const).map((st) => {
                  const active = selectedTask.status === st;
                  const meta = getStatusMeta(st, isVi);
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={statusBusyId === selectedTask.id}
                      onClick={async () => {
                        setStatusBusyId(selectedTask.id);
                        try {
                          const res = await apiClient.updateTeamTaskStatus(selectedTask.id, st);
                          onTaskUpserted(res.task);
                        } catch (err) {
                          onToast({
                            title: isVi ? 'Lỗi đổi trạng thái' : 'Status error',
                            message: err instanceof ApiError ? err.message : undefined,
                            type: 'error',
                          });
                        } finally {
                          setStatusBusyId(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer"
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

            {/* Section A: Work Reports */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                {isVi
                  ? `Báo cáo tiến độ & kết quả (${selectedTask.reports.length})`
                  : `Progress Reports (${selectedTask.reports.length})`}
              </h4>

              <form onSubmit={handleSubmitReport} className="rounded-2xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--line)', background: 'var(--bg-glass)' }}>
                <input
                  type="text"
                  inputMode="url"
                  value={reportProofUrl}
                  onChange={(e) => setReportProofUrl(e.target.value)}
                  placeholder={
                    isVi
                      ? 'Dán link kết quả Google Docs / Drive / Sheets (vd: docs.google.com/...)'
                      : 'Paste Google Docs / Drive / Sheets result link...'
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                />
                <textarea
                  rows={2}
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder={
                    isVi
                      ? 'Ghi chú báo cáo tiến độ / kết quả (không bắt buộc nếu đã dán link Google ở trên)...'
                      : 'Progress notes (optional if Google link is provided)...'
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0 font-semibold" style={{ color: 'var(--fg)' }}>
                      <input
                        type="checkbox"
                        checked={reportMarkComplete}
                        onChange={(e) => setReportMarkComplete(e.target.checked)}
                      />
                      <span>{isVi ? 'Check done' : 'Check done'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0" style={{ color: 'var(--fg-muted)' }}>
                      <input
                        type="checkbox"
                        checked={reportRequestFeedback}
                        onChange={(e) => setReportRequestFeedback(e.target.checked)}
                      />
                      <span>{isVi ? 'Yêu cầu Feedback' : 'Request Feedback'}</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={reportBusy || (!reportSummary.trim() && !reportProofUrl.trim())}
                    className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer shrink-0 disabled:opacity-50"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    {reportBusy
                      ? isVi
                        ? 'Đang gửi...'
                        : 'Sending...'
                      : reportRequestFeedback
                        ? isVi
                          ? 'Gửi Mentor (có Feedback)'
                          : 'Send to Mentor (+Feedback)'
                        : isVi
                          ? 'Gửi Mentor'
                          : 'Send to Mentor'}
                  </button>
                </div>
              </form>

              {selectedTask.reports.length > 0 && (
                <div className="space-y-2">
                  {selectedTask.reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border p-3 text-xs space-y-1"
                      style={{ borderColor: 'var(--line)', background: 'var(--bg-sunken)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong style={{ color: 'var(--fg)' }}>{rep.authorName}</strong>
                        <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                          {formatDateTimeShort(rep.createdAt)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {rep.summary}
                      </p>
                      {rep.proofUrl && (
                        <a
                          href={rep.proofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-[11px] underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          {rep.proofUrl}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section B: Two-Way Feedback Thread */}
            <div className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi
                    ? `Yêu cầu Feedback & Phản hồi từ Mentor (${selectedTask.feedbackThread.length})`
                    : `Feedback Requests & Mentor Replies (${selectedTask.feedbackThread.length})`}
                </h4>
                {selectedTask.feedbackRequested && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold" style={{ background: 'var(--amber)', color: 'var(--fg-inverse)' }}>
                    {isVi ? 'ĐANG CHỜ MENTOR FEEDBACK' : 'AWAITING FEEDBACK'}
                  </span>
                )}
              </div>

              {selectedTask.feedbackThread.length > 0 && (
                <div className="space-y-2">
                  {selectedTask.feedbackThread.map((item) => {
                    const tagColor =
                      item.kind === 'approve'
                        ? 'var(--green)'
                        : item.kind === 'request_changes'
                          ? 'var(--danger)'
                          : item.kind === 'request'
                            ? 'var(--amber)'
                            : 'var(--accent)';
                    const tagText =
                      item.kind === 'approve'
                        ? isVi
                          ? 'Duyệt hoàn thành'
                          : 'Approved'
                        : item.kind === 'request_changes'
                          ? isVi
                            ? 'Yêu cầu chỉnh sửa'
                            : 'Changes requested'
                          : item.kind === 'request'
                            ? isVi
                              ? 'Yêu cầu Feedback'
                              : 'Feedback request'
                            : 'Feedback';
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border p-3 text-xs space-y-1"
                        style={{ borderColor: tagColor, background: 'var(--bg-sunken)' }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <strong style={{ color: 'var(--fg)' }}>{item.authorName}</strong>
                            <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                              ({getTeamRoleLabel(item.authorRole, isVi)})
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold"
                              style={{ color: tagColor, background: 'var(--bg-raised)' }}
                            >
                              {tagText}
                            </span>
                          </div>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                            {formatDateTimeShort(item.createdAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                          {item.message}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Request Feedback Form (for Members & Mentors) */}
              <form
                onSubmit={handleRequestFeedback}
                className="rounded-2xl border p-3.5 space-y-2.5"
                style={{ borderColor: 'var(--line)', background: 'var(--bg-glass)' }}
              >
                <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Gửi yêu cầu Feedback tới Mentor/Admin' : 'Request Feedback from Mentors'}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={fbRequestMsg}
                    onChange={(e) => setFbRequestMsg(e.target.value)}
                    placeholder={
                      isVi
                        ? 'Nêu câu hỏi hoặc phần bạn cần Mentor góp ý / review...'
                        : 'Describe what you need Mentor feedback on...'
                    }
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                  <button
                    type="submit"
                    disabled={fbRequestBusy}
                    className="px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer shrink-0 disabled:opacity-50"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)', color: 'var(--amber)' }}
                  >
                    {fbRequestBusy
                      ? isVi
                        ? 'Đang gửi...'
                        : 'Sending...'
                      : isVi
                        ? 'Gửi yêu cầu Feedback'
                        : 'Request Feedback'}
                  </button>
                </div>
              </form>

              {/* Manager Feedback / Approve / Request Changes */}
              {me.canManage && (
                <div
                  className="rounded-2xl border p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--accent)', background: 'var(--bg-glass)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                    {isVi ? 'Phản hồi & Duyệt (Mentor / Admin)' : 'Mentor / Admin Review'}
                  </div>
                  <textarea
                    rows={2}
                    value={fbReplyMsg}
                    onChange={(e) => setFbReplyMsg(e.target.value)}
                    placeholder={isVi ? 'Viết góp ý chi tiết cho thành viên...' : 'Write detailed feedback for assignees...'}
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={fbReplyBusy}
                      onClick={() => handleManagerFeedback('comment')}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                    >
                      {isVi ? 'Gửi Feedback' : 'Send Feedback'}
                    </button>
                    <button
                      type="button"
                      disabled={fbReplyBusy}
                      onClick={() => handleManagerFeedback('request_changes')}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                    >
                      {isVi ? 'Yêu cầu chỉnh sửa' : 'Request Changes'}
                    </button>
                    <button
                      type="button"
                      disabled={fbReplyBusy}
                      onClick={() => handleManagerFeedback('approve')}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                    >
                      {isVi ? '✓ Duyệt hoàn thành' : '✓ Approve'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Task Modal (Manager) */}
      {editorOpen && me.canManage && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ background: 'rgba(2, 12, 30, 0.75)', backdropFilter: 'blur(6px)' }}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSaveTask}
            className="w-full max-w-xl rounded-3xl border p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            onWheel={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                {editingTaskId
                  ? isVi
                    ? 'Chỉnh sửa Task'
                    : 'Edit Task'
                  : isVi
                    ? 'Tạo & Giao Task mới'
                    : 'Create & Assign Task'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="border-0 bg-transparent text-lg cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
              >
                ×
              </button>
            </div>

            <label className="block space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Tiêu đề Task *' : 'Task Title *'}</span>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={isVi ? 'VD: Hoàn thiện bản vẽ CAD cơ cấu Intake v3' : 'e.g. Finish Intake v3 CAD'}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <label className="block space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Mô tả chi tiết & tiêu chí hoàn thành' : 'Description & acceptance criteria'}</span>
              <textarea
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                <span>{isVi ? 'Ban' : 'Department'}</span>
                <select
                  value={formDept}
                  onChange={(e) => setFormDept(e.target.value as TeamDepartmentScope)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="all">{isVi ? 'Toàn đội' : 'All Team'}</option>
                  <option value="tech">{isVi ? 'Ban Tech' : 'Tech'}</option>
                  <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech'}</option>
                </select>
              </label>

              <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                <span>{isVi ? 'Mức ưu tiên' : 'Priority'}</span>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value as TeamTaskPriority)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  <option value="low">{isVi ? 'Thấp' : 'Low'}</option>
                  <option value="medium">{isVi ? 'Trung bình' : 'Medium'}</option>
                  <option value="high">{isVi ? 'Cao' : 'High'}</option>
                  <option value="urgent">{isVi ? 'Khẩn cấp' : 'Urgent'}</option>
                </select>
              </label>

              <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                <span>{isVi ? 'Hạn chót' : 'Due Date'}</span>
                <input
                  type="date"
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? `Người phụ trách (${formAssigneeKeys.length} đã chọn)`
                  : `Assignees (${formAssigneeKeys.length} selected)`}
              </div>
              <div
                className="max-h-44 overflow-y-auto rounded-2xl border p-2.5 flex flex-wrap gap-1.5"
                style={{ borderColor: 'var(--line-strong)', background: 'var(--bg-sunken)' }}
                data-lenis-prevent
                data-lenis-prevent-wheel
                data-lenis-prevent-touch
              >
                {roster.map((r) => {
                  const selected = formAssigneeKeys.includes(r.memberKey);
                  return (
                    <button
                      key={r.memberKey}
                      type="button"
                      onClick={() =>
                        setFormAssigneeKeys((prev) =>
                          prev.includes(r.memberKey)
                            ? prev.filter((x) => x !== r.memberKey)
                            : [...prev, r.memberKey]
                        )
                      }
                      className="px-2.5 py-1 rounded-full text-xs border cursor-pointer transition"
                      style={{
                        background: selected ? 'var(--accent-fill)' : 'var(--bg-raised)',
                        borderColor: selected ? 'var(--accent)' : 'var(--line)',
                        color: selected ? 'var(--on-accent)' : 'var(--fg-muted)',
                      }}
                    >
                      {selected ? '✓ ' : ''}
                      {r.displayName} ({getParticipantDeptLabel(r.department, isVi)})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={formSaving}
                className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {formSaving
                  ? isVi
                    ? 'Đang lưu...'
                    : 'Saving...'
                  : editingTaskId
                    ? isVi
                      ? 'Lưu thay đổi'
                      : 'Save Changes'
                    : isVi
                      ? 'Tạo & Giao Task'
                      : 'Create & Assign'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
