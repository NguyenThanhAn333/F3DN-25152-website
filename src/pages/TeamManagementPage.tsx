import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import {
  getTeamRoleLabel,
  type TeamBootstrapResponse,
  type TeamNotification,
  type TeamScheduleSlot,
  type TeamTask,
  type TeamWeeklyStats,
} from '../types/team';
import {
  TeamBellIllust,
  TeamBotIllust,
  TeamHubIllust,
  TeamLockShieldIllust,
  TeamScheduleIllust,
  TeamTasksIllust,
} from '../features/team/TeamIllustrations';
import { WeeklySchedulePanel } from '../features/team/WeeklySchedulePanel';
import { TeamTasksPanel } from '../features/team/TeamTasksPanel';
import { MentorsAndRosterPanel } from '../features/team/MentorsAndRosterPanel';
import { DeadlineBotPanel } from '../features/team/DeadlineBotPanel';

type TeamTab = 'schedule' | 'tasks' | 'team' | 'bot';

function formatNotifTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TeamManagementPage: React.FC = () => {
  const { lang, user, setAuthModalOpen, navigate, pushToast } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [tab, setTab] = useState<TeamTab>('schedule');
  const [loading, setLoading] = useState(true);
  const [loadingWeek, setLoadingWeek] = useState(false);
  const [accessError, setAccessError] = useState<{ status: number; message: string } | null>(null);
  const [data, setData] = useState<TeamBootstrapResponse | null>(null);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>('');

  // Notification Center drawer
  const [notifOpen, setNotifOpen] = useState(false);
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);

  const loadBootstrap = useCallback(async (weekStart?: string, silent = false) => {
    if (silent) setLoadingWeek(true);
    else setLoading(true);
    setAccessError(null);
    try {
      const res = await apiClient.getTeamBootstrap(weekStart || undefined);
      setData(res);
      setSelectedWeekStart(res.weekStart);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setData(null);
        setAccessError({ status: err.status, message: err.message });
      } else {
        setAccessError({
          status: 500,
          message:
            err instanceof Error
              ? err.message
              : isVi
                ? 'Không thể tải dữ liệu Quản lý đội.'
                : 'Could not load Team Management data.',
        });
      }
    } finally {
      setLoading(false);
      setLoadingWeek(false);
    }
  }, [isVi]);

  useEffect(() => {
    void loadBootstrap(selectedWeekStart || undefined, false);
    // Re-fetch when user logs in or out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  const handleChangeWeek = useCallback(
    (nextWeekStart: string) => {
      void loadBootstrap(nextWeekStart || undefined, true);
    },
    [loadBootstrap]
  );

  const handleSlotUpdated = useCallback((slot: TeamScheduleSlot, weeklyStats: TeamWeeklyStats) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        slots: prev.slots.map((s) => (s.id === slot.id ? slot : s)),
        weeklyStats,
      };
    });
  }, []);

  const handleWeekBulkUpdated = useCallback((slots: TeamScheduleSlot[], weeklyStats: TeamWeeklyStats) => {
    setData((prev) => (prev ? { ...prev, slots, weeklyStats } : prev));
  }, []);

  const handleTaskUpserted = useCallback((task: TeamTask) => {
    setData((prev) => {
      if (!prev) return prev;
      const exists = prev.tasks.some((t) => t.id === task.id);
      const nextTasks = exists
        ? prev.tasks.map((t) => (t.id === task.id ? task : t))
        : [task, ...prev.tasks];
      return { ...prev, tasks: nextTasks };
    });
  }, []);

  const handleTaskDeleted = useCallback((taskId: string) => {
    setData((prev) => {
      if (!prev) return prev;
      const nextNotifications = prev.notifications.filter((n) => n.taskId !== taskId);
      const removedUnread = prev.notifications.filter(
        (n) => n.taskId === taskId && !n.read
      ).length;
      return {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
        notifications: nextNotifications,
        unreadCount: Math.max(0, prev.unreadCount - removedUnread),
      };
    });
  }, []);

  const handleOpenNotification = async (notif: TeamNotification) => {
    if (!notif.read) {
      try {
        const res = await apiClient.markTeamNotificationsRead({ id: notif.id });
        setData((prev) =>
          prev
            ? {
                ...prev,
                unreadCount: res.unreadCount,
                notifications: prev.notifications.map((n) =>
                  n.id === notif.id ? { ...n, read: true } : n
                ),
              }
            : prev
        );
      } catch {
        // ignore
      }
    }
    if (notif.taskId) {
      setTab('tasks');
      setFocusedTaskId(notif.taskId);
      setNotifOpen(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await apiClient.markTeamNotificationsRead({ all: true });
      setData((prev) =>
        prev
          ? {
              ...prev,
              unreadCount: res.unreadCount,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }
          : prev
      );
    } catch (err) {
      pushToast({
        title: isVi ? 'Không thể đánh dấu đã đọc' : 'Could not mark as read',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const pendingFeedbackCount = useMemo(
    () => (data?.tasks || []).filter((t) => t.feedbackRequested).length,
    [data?.tasks]
  );

  const myPickCount = useMemo(() => {
    if (!data) return 0;
    return data.slots.filter((s) => s.signups.some((u) => u.memberKey === data.me.memberKey)).length;
  }, [data]);

  const activeTasksCount = useMemo(
    () => (data?.tasks || []).filter((t) => t.status !== 'completed').length,
    [data?.tasks]
  );

  // Loading Screen
  if (loading) {
    return (
      <div className="f3-container pt-28 pb-24">
        <div
          className="rounded-3xl border p-12 text-center space-y-3"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          <div className="text-sm font-mono uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
            F3DN #25152 · TEAM MANAGEMENT
          </div>
          <div className="text-base font-semibold" style={{ color: 'var(--fg)' }}>
            {isVi ? 'Đang xác thực quyền truy cập thành viên & Mentor...' : 'Verifying team member & mentor access...'}
          </div>
        </div>
      </div>
    );
  }

  // Strict Access Gate (401 Unauthenticated or 403 Forbidden)
  if (!data || accessError) {
    const isUnauth = accessError?.status === 401 || !user || user.role === 'guest';
    return (
      <div className="f3-container pt-28 pb-24">
        <section
          className="max-w-xl mx-auto rounded-3xl border p-8 sm:p-10 text-center space-y-5"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          <div className="flex justify-center" style={{ color: 'var(--accent)' }}>
            <TeamLockShieldIllust size={64} />
          </div>
          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
              {isVi ? 'KHU VỰC NỘI BỘ · F3DN #25152' : 'INTERNAL AREA · F3DN #25152'}
            </div>
            <h1 className="text-2xl font-bold" style={{ color: 'var(--fg)' }}>
              {isUnauth
                ? isVi
                  ? 'Chỉ dành cho Thành viên & Mentor đội F3DN'
                  : 'F3DN Team Members & Mentors Only'
                : isVi
                  ? 'Tài khoản chưa được cấp quyền Quản lý đội'
                  : 'Access Restricted to Team Members & Mentors'}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {accessError?.message ||
                (isVi
                  ? 'Vui lòng đăng nhập bằng tài khoản email thành viên chính thức hoặc Mentor của đội tuyển FTC F3DN #25152 để xem lịch làm việc, điểm danh và giao nhận Task.'
                  : 'Please sign in with an official F3DN #25152 team member or Mentor account to access schedules, attendance, and tasks.')}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {isUnauth ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-6 py-3 rounded-2xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {isVi ? 'Đăng nhập tài khoản đội' : 'Sign in to Team Account'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loadBootstrap(undefined, false)}
                className="px-5 py-3 rounded-2xl text-xs font-bold border cursor-pointer"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {isVi ? 'Kiểm tra lại quyền' : 'Retry Access Check'}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('home', 'home')}
              className="px-5 py-3 rounded-2xl text-xs font-semibold border cursor-pointer"
              style={{ background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}
            >
              {isVi ? 'Về trang chủ' : 'Back to Home'}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="f3-container pt-24 pb-20 space-y-6">
      {/* Hero Header */}
      <section
        className="rounded-3xl border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="space-y-2 min-w-0 flex-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-widest border"
              style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--accent)' }}
            >
              <span>F3DN #25152</span>
              <span>·</span>
              <span>{isVi ? 'QUẢN LÝ ĐỘI' : 'TEAM MANAGEMENT'}</span>
            </span>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border"
              style={{
                background: 'var(--bg-raised)',
                borderColor: data.me.canManage ? 'var(--amber)' : 'var(--line-strong)',
                color: data.me.canManage ? 'var(--amber)' : 'var(--fg)',
              }}
            >
              {data.me.displayName} · {getTeamRoleLabel(data.me.teamRole, isVi)}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: 'var(--fg)' }}>
            {isVi ? 'Vận hành Lịch làm việc, Điểm danh & Task đội F3DN' : 'F3DN Weekly Schedule, Attendance & Tasks'}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Đăng ký lịch tham gia 3 ca (Trưa · Chiều · Tối) theo tuần, theo dõi điểm danh, nhận Task, nộp báo cáo và trao đổi Feedback 2 chiều với Mentor.'
              : 'Pick weekly shifts (Noon · Afternoon · Evening), track attendance, submit task reports, and exchange two-way feedback with Mentors.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Notification Bell */}
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative px-4 py-3 rounded-2xl text-xs font-bold border cursor-pointer transition hover:brightness-110 inline-flex items-center gap-2"
            style={{
              background: notifOpen ? 'var(--accent-fill)' : 'var(--bg-raised)',
              borderColor: data.unreadCount > 0 ? 'var(--amber)' : 'var(--line-strong)',
              color: notifOpen ? 'var(--on-accent)' : 'var(--fg)',
            }}
          >
            <TeamBellIllust size={18} />
            <span>{isVi ? 'Thông báo' : 'Notifications'}</span>
            {data.unreadCount > 0 && (
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                style={{ background: 'var(--danger)', color: '#fff' }}
              >
                {data.unreadCount}
              </span>
            )}
          </button>

          {/* Cross-link to Attendance */}
          <button
            type="button"
            onClick={() => navigate('attendance')}
            className="px-4 py-3 rounded-2xl text-xs font-bold border cursor-pointer transition hover:brightness-110 inline-flex items-center gap-2"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <span>{isVi ? 'Chấm công Lab →' : 'Lab Attendance →'}</span>
          </button>
        </div>
      </section>

      {/* Quick Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: isVi ? 'CA MỞ TUẦN NÀY' : 'OPEN SHIFTS',
            value: data.weeklyStats.overall.openSlots,
            color: 'var(--accent)',
          },
          {
            label: isVi ? 'CA BẠN ĐÃ PICK' : 'YOUR PICKS',
            value: myPickCount,
            color: 'var(--green)',
          },
          {
            label: isVi ? 'TASK ĐANG MỞ' : 'ACTIVE TASKS',
            value: activeTasksCount,
            color: 'var(--fg)',
          },
          {
            label: isVi ? 'CHỜ FEEDBACK' : 'NEEDS FEEDBACK',
            value: pendingFeedbackCount,
            color: pendingFeedbackCount > 0 ? 'var(--amber)' : 'var(--fg-faint)',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border px-4 py-3"
            style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)' }}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
              {stat.label}
            </div>
            <div className="text-2xl font-bold font-mono mt-0.5" style={{ color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Inline Notification Center Panel */}
      {notifOpen && (
        <section
          className="rounded-3xl border p-5 space-y-3"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TeamBellIllust size={18} />
              <h2 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                {isVi
                  ? `Trung tâm Thông báo Task (${data.unreadCount} chưa đọc)`
                  : `Task Notifications (${data.unreadCount} unread)`}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {data.unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  {isVi ? 'Đọc tất cả' : 'Mark all read'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="border-0 bg-transparent text-base cursor-pointer"
                style={{ color: 'var(--fg-faint)' }}
              >
                ×
              </button>
            </div>
          </div>

          {data.notifications.length === 0 ? (
            <div className="text-xs py-6 text-center" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'Chưa có thông báo Task nào.' : 'No task notifications yet.'}
            </div>
          ) : (
            <div
              className="max-h-72 overflow-y-auto space-y-2 pr-1"
              data-lenis-prevent
              data-lenis-prevent-wheel
              data-lenis-prevent-touch
            >
              {data.notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void handleOpenNotification(n)}
                  className="w-full text-left rounded-2xl border p-3 transition cursor-pointer flex items-start justify-between gap-3"
                  style={{
                    background: n.read ? 'var(--bg-glass)' : 'var(--accent-soft)',
                    borderColor: n.read ? 'var(--line)' : 'var(--accent)',
                  }}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--fg)' }}>
                      {!n.read && (
                        <span
                          className="h-2 w-2 rounded-full inline-block shrink-0"
                          style={{ background: 'var(--amber)' }}
                        />
                      )}
                      <span className="truncate">{n.title}</span>
                    </div>
                    <div className="text-xs line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                      {n.message}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] shrink-0" style={{ color: 'var(--fg-faint)' }}>
                    {formatNotifTime(n.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            {
              id: 'schedule',
              label: isVi ? 'Lịch làm việc & Điểm danh' : 'Weekly Schedule & Attendance',
              icon: <TeamScheduleIllust size={16} />,
              badge: 0,
            },
            {
              id: 'tasks',
              label: isVi ? 'Task, Báo cáo & Feedback' : 'Tasks, Reports & Feedback',
              icon: <TeamTasksIllust size={16} />,
              badge: pendingFeedbackCount,
            },
            {
              id: 'team',
              label: isVi ? 'Thành viên & Mentor' : 'Members & Mentors',
              icon: <TeamHubIllust size={16} />,
              badge: 0,
            },
            ...(data.me.canManage
              ? [
                  {
                    id: 'bot' as TeamTab,
                    label: isVi ? 'Bot Nhắc Deadline' : 'Deadline Bot',
                    icon: <TeamBotIllust size={16} />,
                    badge: 0,
                  },
                ]
              : []),
          ] as Array<{ id: TeamTab; label: string; icon: React.ReactNode; badge: number }>
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border cursor-pointer transition inline-flex items-center gap-2"
              style={{
                background: active ? 'var(--accent-fill)' : 'var(--bg-glass)',
                borderColor: active ? 'var(--accent)' : 'var(--line-strong)',
                color: active ? 'var(--on-accent)' : 'var(--fg)',
              }}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-mono"
                  style={{ background: 'var(--amber)', color: 'var(--fg-inverse)' }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {tab === 'schedule' && (
        <WeeklySchedulePanel
          isVi={isVi}
          me={data.me}
          today={data.today}
          weekStart={data.weekStart}
          weekDays={data.weekDays}
          slotTemplates={data.slotTemplates}
          slots={data.slots}
          weeklyStats={data.weeklyStats}
          roster={data.roster}
          loadingWeek={loadingWeek}
          onChangeWeek={handleChangeWeek}
          onSlotUpdated={handleSlotUpdated}
          onWeekBulkUpdated={handleWeekBulkUpdated}
          onTemplatesUpdated={(nextTemplates, nextSlots, nextStats) =>
            setData((prev) =>
              prev ? { ...prev, slotTemplates: nextTemplates, slots: nextSlots, weeklyStats: nextStats } : prev
            )
          }
          onToast={pushToast}
        />
      )}

      {tab === 'tasks' && (
        <TeamTasksPanel
          isVi={isVi}
          me={data.me}
          roster={data.roster}
          tasks={data.tasks}
          focusedTaskId={focusedTaskId}
          onClearFocusedTask={() => setFocusedTaskId(null)}
          onTaskUpserted={handleTaskUpserted}
          onTaskDeleted={handleTaskDeleted}
          onToast={pushToast}
        />
      )}

      {tab === 'team' && (
        <MentorsAndRosterPanel
          isVi={isVi}
          me={data.me}
          roster={data.roster}
          mentors={data.mentors}
          onMentorsChanged={() => void loadBootstrap(selectedWeekStart || undefined, true)}
          onToast={pushToast}
        />
      )}

      {tab === 'bot' && data.me.canManage && (
        <DeadlineBotPanel
          isVi={isVi}
          me={data.me}
          onToast={pushToast}
        />
      )}
    </div>
  );
};
