import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../../services/apiClient';
import type {
  MemberReminderDigest,
  PublicReminderBotConfig,
  ReminderBotMemberRow,
  ReminderChannel,
  ReminderDeliveryLog,
  ReminderPreviewResponse,
  ReminderZaloMode,
  TeamIdentity,
} from '../../types/team';
import { TeamBotIllust } from './TeamIllustrations';

interface DeadlineBotPanelProps {
  isVi: boolean;
  me: TeamIdentity;
  onToast: (t: { title: string; message?: string; type: 'info' | 'success' | 'warning' | 'error' }) => void;
}

type BulkChannelChoice = 'both' | 'gmail' | 'zalo';

function formatVnDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDaysLeftLabel(daysLeft: number, isVi: boolean): string {
  if (daysLeft < 0) {
    const d = Math.abs(daysLeft);
    return isVi ? `Quá hạn ${d} ngày` : `${d}d overdue`;
  }
  if (daysLeft === 0) return isVi ? 'Hôm nay' : 'Today';
  if (daysLeft === 1) return isVi ? 'Còn 1 ngày' : '1d left';
  return isVi ? `Còn ${daysLeft} ngày` : `${daysLeft}d left`;
}

function hasValidZaloGroupId(raw?: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  return trimmed.replace(/^(?:group:\s*)+/i, '').trim().length > 0;
}

export const DeadlineBotPanel: React.FC<DeadlineBotPanelProps> = ({ isVi, me, onToast }) => {
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingGroupConfig, setSavingGroupConfig] = useState(false);
  const [savingZaloIds, setSavingZaloIds] = useState(false);
  const [refreshingPreview, setRefreshingPreview] = useState(false);
  const [runningBulk, setRunningBulk] = useState(false);
  const [sendingGroup, setSendingGroup] = useState(false);
  const [sendingMemberKey, setSendingMemberKey] = useState<string | null>(null);

  const [config, setConfig] = useState<PublicReminderBotConfig | null>(null);
  const [mailConfigured, setMailConfigured] = useState(false);
  const [cronConfigured, setCronConfigured] = useState(false);
  const [members, setMembers] = useState<ReminderBotMemberRow[]>([]);
  const [logs, setLogs] = useState<ReminderDeliveryLog[]>([]);
  const [preview, setPreview] = useState<ReminderPreviewResponse | null>(null);

  // Editable config form state
  const [enabled, setEnabled] = useState(false);
  const [gmailEnabled, setGmailEnabled] = useState(true);
  const [zaloEnabled, setZaloEnabled] = useState(false);
  const [zaloDmEnabled, setZaloDmEnabled] = useState(true);
  const [zaloGroupEnabled, setZaloGroupEnabled] = useState(false);
  const [zaloGroupId, setZaloGroupId] = useState('');
  const [zaloMode, setZaloMode] = useState<ReminderZaloMode>('webhook');
  const [zaloWebhookUrl, setZaloWebhookUrl] = useState('');
  const [newWebhookSecret, setNewWebhookSecret] = useState('');
  const [newOaToken, setNewOaToken] = useState('');
  const [daysBefore, setDaysBefore] = useState(3);
  const [sendHourVn, setSendHourVn] = useState(7);
  const [sendMinuteVn, setSendMinuteVn] = useState(30);
  const [includeTeamTasks, setIncludeTeamTasks] = useState(true);
  const [includeSheetDeadlines, setIncludeSheetDeadlines] = useState(true);
  const [zaloMapDraft, setZaloMapDraft] = useState<Record<string, string>>({});
  const [memberSearch, setMemberSearch] = useState('');

  // Run controls & UI state
  const [bulkChannel, setBulkChannel] = useState<BulkChannelChoice>('both');
  const [forceResend, setForceResend] = useState(false);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [subView, setSubView] = useState<'preview' | 'config' | 'zalo-ids' | 'logs'>('preview');

  const syncFormFromConfig = useCallback((cfg: PublicReminderBotConfig) => {
    setConfig(cfg);
    setEnabled(cfg.enabled);
    setGmailEnabled(cfg.gmailEnabled);
    setZaloEnabled(cfg.zaloEnabled);
    setZaloDmEnabled(cfg.zaloDmEnabled ?? true);
    setZaloGroupEnabled(cfg.zaloGroupEnabled ?? false);
    setZaloGroupId(cfg.zaloGroupId || '');
    setZaloMode(cfg.zaloMode);
    setZaloWebhookUrl(cfg.zaloWebhookUrl || '');
    setDaysBefore(cfg.daysBefore);
    setSendHourVn(cfg.sendHourVn);
    setSendMinuteVn(cfg.sendMinuteVn);
    setIncludeTeamTasks(cfg.includeTeamTasks);
    setIncludeSheetDeadlines(cfg.includeSheetDeadlines);
    setZaloMapDraft({ ...(cfg.zaloUserIdByMemberId || {}) });
    setNewWebhookSecret('');
    setNewOaToken('');
  }, []);

  const loadAll = useCallback(
    async (forceSheet = false) => {
      if (!forceSheet) setLoading(true);
      else setRefreshingPreview(true);
      try {
        const [cfgRes, prevRes] = await Promise.all([
          apiClient.getTeamReminderConfig(),
          apiClient.getTeamReminderPreview(forceSheet),
        ]);
        syncFormFromConfig(cfgRes.config);
        setMailConfigured(cfgRes.mailConfigured);
        setCronConfigured(cfgRes.cronConfigured);
        setMembers(cfgRes.members);
        setLogs(cfgRes.logs);
        setPreview(prevRes);
      } catch (err) {
        onToast({
          title: isVi ? 'Không thể tải cấu hình Bot Nhắc Deadline' : 'Could not load Deadline Bot',
          message: err instanceof ApiError ? err.message : undefined,
          type: 'error',
        });
      } finally {
        setLoading(false);
        setRefreshingPreview(false);
      }
    },
    [isVi, onToast, syncFormFromConfig]
  );

  useEffect(() => {
    if (me.canManage) {
      void loadAll(false);
    }
  }, [me.canManage, loadAll]);

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await apiClient.updateTeamReminderConfig({
        enabled,
        gmailEnabled,
        zaloEnabled,
        zaloDmEnabled,
        zaloGroupEnabled,
        zaloGroupId: zaloGroupId.trim(),
        zaloMode,
        zaloWebhookUrl: zaloWebhookUrl.trim(),
        zaloWebhookSecret: newWebhookSecret.trim() || undefined,
        zaloOaAccessToken: newOaToken.trim() || undefined,
        daysBefore: Number(daysBefore),
        sendHourVn: Number(sendHourVn),
        sendMinuteVn: Number(sendMinuteVn),
        includeTeamTasks,
        includeSheetDeadlines,
      });
      syncFormFromConfig(res.config);
      onToast({
        title: isVi ? 'Đã lưu cấu hình Bot Nhắc Deadline' : 'Saved Deadline Bot settings',
        type: 'success',
      });
      // Refresh preview with updated daysBefore / source toggles
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);
    } catch (err) {
      onToast({
        title: isVi ? 'Lưu cấu hình thất bại' : 'Failed to save configuration',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleClearSecret = async (which: 'webhook' | 'oa') => {
    setSavingConfig(true);
    try {
      const res = await apiClient.updateTeamReminderConfig(
        which === 'webhook' ? { clearZaloWebhookSecret: true } : { clearZaloOaToken: true }
      );
      setConfig(res.config);
      if (which === 'webhook') setNewWebhookSecret('');
      else setNewOaToken('');
      onToast({
        title:
          which === 'webhook'
            ? isVi
              ? 'Đã xóa Webhook Secret'
              : 'Cleared Webhook Secret'
            : isVi
              ? 'Đã xóa Zalo OA Token'
              : 'Cleared Zalo OA Token',
        type: 'info',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể xóa secret' : 'Could not clear secret',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveZaloIds = async () => {
    setSavingZaloIds(true);
    try {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(zaloMapDraft)) {
        const trimmed = v.trim();
        if (trimmed) cleaned[k] = trimmed;
      }
      const res = await apiClient.updateTeamReminderConfig({
        zaloUserIdByMemberId: cleaned,
      });
      setConfig(res.config);
      setZaloMapDraft({ ...(res.config.zaloUserIdByMemberId || {}) });
      setMembers((prev) => prev.map((m) => ({ ...m, zaloUserId: cleaned[m.id] || '' })));
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);
      onToast({
        title: isVi ? 'Đã lưu Zalo ID cho thành viên' : 'Saved member Zalo IDs',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Lưu Zalo ID thất bại' : 'Failed to save Zalo IDs',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingZaloIds(false);
    }
  };

  const handleSaveGroupConfig = async () => {
    setSavingGroupConfig(true);
    try {
      const res = await apiClient.updateTeamReminderConfig({
        zaloDmEnabled,
        zaloGroupEnabled,
        zaloGroupId: zaloGroupId.trim(),
      });
      setConfig(res.config);
      setZaloDmEnabled(res.config.zaloDmEnabled ?? true);
      setZaloGroupEnabled(res.config.zaloGroupEnabled ?? false);
      setZaloGroupId(res.config.zaloGroupId || '');
      onToast({
        title: isVi ? 'Đã lưu cấu hình Nhóm Zalo' : 'Saved Zalo Group settings',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Lưu cấu hình Nhóm thất bại' : 'Failed to save Zalo Group settings',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingGroupConfig(false);
    }
  };

  const handleSendZaloGroup = async () => {
    setSendingGroup(true);
    try {
      const res = await apiClient.sendTeamReminders({
        channels: ['zalo'],
        memberId: '__group__',
        force: true,
      });
      setLogs(res.logs);
      if (res.lastRunAt) {
        setConfig((prev) => (prev ? { ...prev, lastRunAt: res.lastRunAt } : prev));
      }
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);
      const entry = res.results[0];
      if (entry?.status === 'sent') {
        onToast({
          title: isVi
            ? 'Đã gửi tổng hợp deadline vào Nhóm Zalo'
            : 'Sent deadline summary to Zalo Group',
          message: isVi
            ? `Đã tổng hợp ${res.summary.targetedMembers} thành viên (${entry.itemCount} nhiệm vụ).`
            : `Aggregated ${res.summary.targetedMembers} members (${entry.itemCount} items).`,
          type: 'success',
        });
      } else if (!entry && res.summary.targetedMembers === 0) {
        onToast({
          title: isVi
            ? 'Không có deadline nào cần gửi vào Nhóm'
            : 'No deadlines to send to Zalo Group',
          type: 'info',
        });
      } else {
        onToast({
          title: isVi ? 'Gửi vào Nhóm Zalo thất bại' : 'Failed to send to Zalo Group',
          message:
            entry?.error ||
            (isVi ? 'Kiểm tra lại Webhook URL và Group ID.' : 'Check Webhook URL and Group ID.'),
          type: 'error',
        });
      }
    } catch (err) {
      onToast({
        title: isVi ? 'Gửi vào Nhóm Zalo thất bại' : 'Failed to send to Zalo Group',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSendingGroup(false);
    }
  };

  const handleRunBulk = async () => {
    setRunningBulk(true);
    try {
      const channels: ReminderChannel[] =
        bulkChannel === 'both' ? ['gmail', 'zalo'] : [bulkChannel];
      const res = await apiClient.sendTeamReminders({
        channels,
        force: forceResend,
      });
      setLogs(res.logs);
      if (res.lastRunAt) {
        setConfig((prev) => (prev ? { ...prev, lastRunAt: res.lastRunAt } : prev));
      }
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);

      if (res.skipped) {
        onToast({
          title: isVi ? 'Bot chưa chạy gửi nhắc' : 'Bot skipped run',
          message: res.reason,
          type: 'info',
        });
      } else {
        onToast({
          title: isVi
            ? `Hoàn tất nhắc deadline (${res.summary.sent} gửi thành công)`
            : `Reminder run complete (${res.summary.sent} sent)`,
          message: isVi
            ? `Thành công: ${res.summary.sent} · Lỗi: ${res.summary.failed} · Bỏ qua (đã nhắc hôm nay): ${res.summary.skipped}`
            : `Sent: ${res.summary.sent} · Failed: ${res.summary.failed} · Skipped: ${res.summary.skipped}`,
          type: res.summary.failed > 0 && res.summary.sent === 0 ? 'error' : 'success',
        });
      }
    } catch (err) {
      onToast({
        title: isVi ? 'Chạy Bot thất bại' : 'Failed to run bot',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setRunningBulk(false);
    }
  };

  const handleSendSingleMember = async (
    digest: MemberReminderDigest,
    channel: ReminderChannel
  ) => {
    const opKey = `${digest.member.id}:${channel}`;
    setSendingMemberKey(opKey);
    try {
      const res = await apiClient.sendTeamReminders({
        memberId: digest.member.id,
        channels: [channel],
        force: true,
      });
      setLogs(res.logs);
      if (res.lastRunAt) {
        setConfig((prev) => (prev ? { ...prev, lastRunAt: res.lastRunAt } : prev));
      }
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);
      const entry = res.results[0];
      if (entry?.status === 'sent') {
        onToast({
          title: isVi
            ? `Đã gửi ${channel === 'gmail' ? 'Gmail' : 'Zalo'} cho ${digest.member.displayName}`
            : `Sent ${channel.toUpperCase()} to ${digest.member.displayName}`,
          type: 'success',
        });
      } else {
        onToast({
          title: isVi
            ? `Gửi ${channel === 'gmail' ? 'Gmail' : 'Zalo'} thất bại`
            : `Failed to send ${channel.toUpperCase()}`,
          message: entry?.error || (isVi ? 'Kiểm tra lại cấu hình kênh gửi.' : 'Check channel settings.'),
          type: 'error',
        });
      }
    } catch (err) {
      onToast({
        title: isVi ? 'Gửi nhắc thất bại' : 'Send failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSendingMemberKey(null);
    }
  };

  const handleCopyZaloMessage = async (digest: MemberReminderDigest) => {
    try {
      await navigator.clipboard.writeText(digest.messageText);
      onToast({
        title: isVi
          ? `Đã copy tin nhắn Zalo cho ${digest.member.displayName}`
          : `Copied Zalo message for ${digest.member.displayName}`,
        message: isVi ? 'Dán trực tiếp vào Zalo cá nhân hoặc nhóm đội.' : 'Paste directly into Zalo.',
        type: 'success',
      });
    } catch {
      onToast({
        title: isVi ? 'Trình duyệt chặn copy tự động' : 'Clipboard copy blocked',
        type: 'error',
      });
    }
  };

  const savedGroupReady = Boolean(config?.zaloGroupEnabled && hasValidZaloGroupId(config?.zaloGroupId));
  const groupConfigDirty =
    config !== null &&
    (zaloGroupEnabled !== (config.zaloGroupEnabled ?? false) ||
      zaloDmEnabled !== (config.zaloDmEnabled ?? true) ||
      zaloGroupId.trim() !== (config.zaloGroupId || '').trim());

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.className.toLowerCase().includes(q) ||
        m.studentCode.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  if (!me.canManage) {
    return (
      <section
        className="rounded-3xl border p-8 text-center space-y-2"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
          {isVi
            ? 'Chỉ Mentor, Admin hoặc Owner mới có quyền quản lý Bot Nhắc Deadline.'
            : 'Only Mentors, Admins, or Owners can manage the Deadline Reminder Bot.'}
        </div>
      </section>
    );
  }

  if (loading && !config) {
    return (
      <section
        className="rounded-3xl border p-10 text-center space-y-2"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="font-mono text-xs uppercase tracking-widest" style={{ color: 'var(--accent)' }}>
          F3DN DEADLINE BOT
        </div>
        <div className="text-sm font-semibold" style={{ color: 'var(--fg)' }}>
          {isVi ? 'Đang tổng hợp nhiệm vụ từ Team Tasks & Google Sheet...' : 'Aggregating Team Tasks & Google Sheet deadlines...'}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Status & Quick Run Bar */}
      <section
        className="rounded-3xl border p-5 sm:p-6 space-y-4"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border"
                style={{
                  background: config?.enabled ? 'rgba(34,197,94,0.12)' : 'var(--bg-raised)',
                  borderColor: config?.enabled ? 'var(--green)' : 'var(--line-strong)',
                  color: config?.enabled ? 'var(--green)' : 'var(--fg-muted)',
                }}
              >
                <TeamBotIllust size={14} />
                <span>
                  {config?.enabled
                    ? isVi
                      ? `Tự động BẬT (${String(config.sendHourVn).padStart(2, '0')}:${String(config.sendMinuteVn).padStart(2, '0')} giờ VN)`
                      : `Auto ON (${String(config.sendHourVn).padStart(2, '0')}:${String(config.sendMinuteVn).padStart(2, '0')} VN)`
                    : isVi
                      ? 'Tự động đang TẮT'
                      : 'Auto OFF'}
                </span>
              </span>

              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-mono border"
                style={{
                  background: mailConfigured ? 'var(--accent-soft)' : 'rgba(245,158,11,0.12)',
                  borderColor: mailConfigured ? 'var(--accent)' : 'var(--amber)',
                  color: mailConfigured ? 'var(--accent)' : 'var(--amber)',
                }}
              >
                {mailConfigured
                  ? isVi
                    ? 'Gmail/SMTP sẵn sàng'
                    : 'Gmail/SMTP ready'
                  : isVi
                    ? 'Chưa cấu hình SMTP/Gmail trên server'
                    : 'Server SMTP/Gmail not configured'}
              </span>

              {config?.lastRunAt && (
                <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Chạy gần nhất:' : 'Last run:'} {formatVnDateTime(config.lastRunAt)}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-bold" style={{ color: 'var(--fg)' }}>
              {isVi
                ? 'F3DN Deadline Reminder Bot (Gmail & Zalo)'
                : 'F3DN Deadline Reminder Bot (Gmail & Zalo)'}
            </h2>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Tự động gom nhiệm vụ riêng cho từng thành viên từ Team Tasks & Google Sheet Deadlines, gửi email cá nhân hóa và tin nhắn Zalo kèm chống gửi trùng trong ngày.'
                : 'Automatically aggregates individual tasks from Team Tasks & Google Sheet Deadlines, sending personalized Gmail & Zalo reminders with same-day deduplication.'}
            </p>
          </div>

          {/* Bulk Trigger Controls */}
          <div
            className="rounded-2xl border p-3.5 space-y-2.5 shrink-0 lg:min-w-[300px]"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'both', label: isVi ? 'Gmail + Zalo' : 'Gmail + Zalo' },
                  { id: 'gmail', label: 'Gmail' },
                  { id: 'zalo', label: 'Zalo' },
                ] as Array<{ id: BulkChannelChoice; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBulkChannel(opt.id)}
                  className="flex-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition"
                  style={{
                    background: bulkChannel === opt.id ? 'var(--accent-soft)' : 'transparent',
                    borderColor: bulkChannel === opt.id ? 'var(--accent)' : 'var(--line)',
                    color: bulkChannel === opt.id ? 'var(--accent)' : 'var(--fg-muted)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-[11px] cursor-pointer" style={{ color: 'var(--fg-muted)' }}>
              <input
                type="checkbox"
                checked={forceResend}
                onChange={(e) => setForceResend(e.target.checked)}
              />
              <span>
                {isVi ? 'Gửi lại kể cả đã nhắc hôm nay (Force)' : 'Force resend even if already sent today'}
              </span>
            </label>

            <button
              type="button"
              disabled={runningBulk}
              onClick={() => void handleRunBulk()}
              className="w-full px-4 py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {runningBulk
                ? isVi
                  ? 'Đang gửi nhắc toàn đội...'
                  : 'Sending reminders...'
                : isVi
                  ? 'Chạy Bot nhắc toàn đội ngay'
                  : 'Run Team Reminder Bot Now'}
            </button>
          </div>
        </div>

        {/* Sub-navigation pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
          {(
            [
              {
                id: 'preview',
                label: isVi
                  ? `Xem trước từng thành viên (${preview?.summary.membersWithDeadlines ?? 0})`
                  : `Live Member Preview (${preview?.summary.membersWithDeadlines ?? 0})`,
              },
              {
                id: 'config',
                label: isVi ? 'Cấu hình Bot & Lịch chạy' : 'Bot Settings & Schedule',
              },
              {
                id: 'zalo-ids',
                label: isVi ? `Gắn Zalo ID (${members.length})` : `Member Zalo IDs (${members.length})`,
              },
              {
                id: 'logs',
                label: isVi ? `Nhật ký gửi (${logs.length})` : `Delivery Logs (${logs.length})`,
              },
            ] as Array<{ id: typeof subView; label: string }>
          ).map((item) => {
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--accent)' : 'var(--line)',
                  color: active ? 'var(--accent)' : 'var(--fg-muted)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* SUB-VIEW 1: LIVE DRY-RUN PREVIEW */}
      {subView === 'preview' && (
        <section
          className="rounded-3xl border p-5 sm:p-6 space-y-4"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi
                  ? `Danh sách thành viên cần nhắc (${preview?.dateKey || ''})`
                  : `Members Due for Reminders (${preview?.dateKey || ''})`}
              </h3>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? `Ngưỡng nhắc: Quá hạn, Hôm nay và Sắp đến hạn trong ${preview?.daysBefore ?? daysBefore} ngày tới.`
                  : `Window: Overdue, Today, and Upcoming within ${preview?.daysBefore ?? daysBefore} days.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {savedGroupReady && (
                <button
                  type="button"
                  disabled={sendingGroup}
                  onClick={() => void handleSendZaloGroup()}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                  style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                >
                  {sendingGroup
                    ? isVi
                      ? 'Đang gửi Nhóm Zalo...'
                      : 'Sending to Group...'
                    : isVi
                      ? 'Gửi tổng hợp vào Nhóm Zalo'
                      : 'Send Summary to Zalo Group'}
                </button>
              )}
              <button
                type="button"
                disabled={refreshingPreview}
                onClick={() => void loadAll(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {refreshingPreview
                  ? isVi
                    ? 'Đang đồng bộ...'
                    : 'Syncing...'
                  : isVi
                    ? 'Đồng bộ lại Sheet & Làm mới'
                    : 'Sync Sheet & Refresh'}
              </button>
            </div>
          </div>

          {preview && preview.sheetSync.enabled && !preview.sheetSync.ok && (
            <div
              className="rounded-2xl border p-3 text-xs"
              style={{
                background: 'rgba(245,158,11,0.1)',
                borderColor: 'var(--amber)',
                color: 'var(--amber)',
              }}
            >
              {isVi
                ? `Cảnh báo đồng bộ Google Sheet: ${preview.sheetSync.error || 'Không đọc được Sheet'}. Bot vẫn tiếp tục tổng hợp từ Team Tasks.`
                : `Google Sheet sync warning: ${preview.sheetSync.error || 'Unable to read sheet'}. Bot continues using Team Tasks.`}
            </div>
          )}

          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: isVi ? 'THÀNH VIÊN CẦN NHẮC' : 'MEMBERS TO REMIND',
                value: preview?.summary.membersWithDeadlines ?? 0,
                color: 'var(--accent)',
              },
              {
                label: isVi ? 'QUÁ HẠN' : 'OVERDUE',
                value: preview?.summary.overdue ?? 0,
                color: (preview?.summary.overdue ?? 0) > 0 ? 'var(--danger)' : 'var(--fg-faint)',
              },
              {
                label: isVi ? 'HẠN HÔM NAY' : 'DUE TODAY',
                value: preview?.summary.today ?? 0,
                color: (preview?.summary.today ?? 0) > 0 ? 'var(--amber)' : 'var(--fg-faint)',
              },
              {
                label: isVi ? 'SẮP ĐẾN HẠN' : 'UPCOMING',
                value: preview?.summary.upcoming ?? 0,
                color: 'var(--fg)',
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl border px-3.5 py-2.5"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <div className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
                  {s.label}
                </div>
                <div className="text-xl font-bold font-mono mt-0.5" style={{ color: s.color }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          {/* Per-member digest list */}
          {!preview || preview.digests.length === 0 ? (
            <div
              className="rounded-2xl border p-8 text-center text-xs"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
            >
              {isVi
                ? 'Không có thành viên nào có nhiệm vụ quá hạn hoặc sắp đến hạn trong ngưỡng hiện tại.'
                : 'No team members have overdue or upcoming deadlines within the configured threshold.'}
            </div>
          ) : (
            <div
              className="space-y-3 max-h-[620px] overflow-y-auto pr-1"
              data-lenis-prevent
              data-lenis-prevent-wheel
              data-lenis-prevent-touch
            >
              {preview.digests.map((digest) => {
                const isExpanded = expandedMemberId === digest.member.id;
                const sendingGmail = sendingMemberKey === `${digest.member.id}:gmail`;
                const sendingZalo = sendingMemberKey === `${digest.member.id}:zalo`;

                return (
                  <div
                    key={digest.member.id}
                    className="rounded-2xl border overflow-hidden"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    <div className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMemberId(isExpanded ? null : digest.member.id)
                        }
                        className="text-left bg-transparent border-0 p-0 cursor-pointer flex-1 min-w-0 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                            {digest.member.displayName}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-mono border"
                            style={{ borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
                          >
                            {digest.member.className} · {digest.member.department === 'tech' ? 'Tech' : 'Non-Tech'}
                          </span>
                          {digest.member.zaloUserId ? (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                            >
                              Zalo ID ✓
                            </span>
                          ) : (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                              style={{ background: 'var(--bg-glass)', color: 'var(--fg-faint)' }}
                            >
                              {isVi ? 'Chưa gắn Zalo ID' : 'No Zalo ID'}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          {digest.summary.overdue > 0 && (
                            <span
                              className="px-2 py-0.5 rounded-md font-bold"
                              style={{ background: 'rgba(239,68,68,0.14)', color: 'var(--danger)' }}
                            >
                              {isVi ? `Quá hạn: ${digest.summary.overdue}` : `Overdue: ${digest.summary.overdue}`}
                            </span>
                          )}
                          {digest.summary.today > 0 && (
                            <span
                              className="px-2 py-0.5 rounded-md font-bold"
                              style={{ background: 'rgba(245,158,11,0.14)', color: 'var(--amber)' }}
                            >
                              {isVi ? `Hôm nay: ${digest.summary.today}` : `Today: ${digest.summary.today}`}
                            </span>
                          )}
                          {digest.summary.upcoming > 0 && (
                            <span
                              className="px-2 py-0.5 rounded-md font-bold"
                              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                            >
                              {isVi ? `Sắp đến hạn: ${digest.summary.upcoming}` : `Upcoming: ${digest.summary.upcoming}`}
                            </span>
                          )}
                          {digest.alreadySentToday.gmail && (
                            <span style={{ color: 'var(--green)' }}>
                              {isVi ? '· Đã gửi Gmail hôm nay' : '· Gmail sent today'}
                            </span>
                          )}
                          {digest.alreadySentToday.zalo && (
                            <span style={{ color: 'var(--green)' }}>
                              {isVi ? '· Đã gửi Zalo hôm nay' : '· Zalo sent today'}
                            </span>
                          )}
                          <span style={{ color: 'var(--fg-faint)' }}>
                            {isExpanded
                              ? isVi
                                ? '▲ Thu gọn'
                                : '▲ Collapse'
                              : isVi
                                ? `▼ Xem ${digest.summary.total} nhiệm vụ`
                                : `▼ View ${digest.summary.total} tasks`}
                          </span>
                        </div>
                      </button>

                      {/* 3 Action Buttons per Member */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={sendingGmail}
                          onClick={() => void handleSendSingleMember(digest, 'gmail')}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                          style={{
                            background: 'var(--bg-glass)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          {sendingGmail
                            ? isVi
                              ? 'Đang gửi...'
                              : 'Sending...'
                            : isVi
                              ? 'Gửi Gmail'
                              : 'Send Gmail'}
                        </button>
                        <button
                          type="button"
                          disabled={sendingZalo || config?.zaloDmEnabled === false}
                          title={
                            config?.zaloDmEnabled === false
                              ? isVi
                                ? 'Gửi Inbox riêng đang tắt trong cấu hình Zalo'
                                : 'Individual Zalo DMs are disabled in settings'
                              : undefined
                          }
                          onClick={() => void handleSendSingleMember(digest, 'zalo')}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{
                            background: 'var(--bg-glass)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          {sendingZalo
                            ? isVi
                              ? 'Đang gửi...'
                              : 'Sending...'
                            : isVi
                              ? 'Gửi Zalo'
                              : 'Send Zalo'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyZaloMessage(digest)}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
                          style={{
                            background: 'var(--accent-fill)',
                            color: 'var(--on-accent)',
                          }}
                        >
                          {isVi ? 'Copy tin nhắn Zalo' : 'Copy Zalo Text'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div
                        className="px-4 pb-4 pt-3 border-t space-y-3"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        <div className="space-y-2">
                          {digest.items.map((item) => (
                            <div
                              key={`${item.source}_${item.id}`}
                              className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                              style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)' }}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                                  {item.title}
                                </div>
                                <div className="text-[11px] font-mono" style={{ color: 'var(--fg-muted)' }}>
                                  <span>
                                    {item.source === 'team-task'
                                      ? 'Team Task'
                                      : `Google Sheet${item.code ? ` · ${item.code}` : ''}`}
                                  </span>
                                  <span> · {item.statusLabel}</span>
                                </div>
                              </div>
                              <span
                                className="px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold shrink-0"
                                style={{
                                  background:
                                    item.urgency === 'overdue'
                                      ? 'rgba(239,68,68,0.14)'
                                      : item.urgency === 'today'
                                        ? 'rgba(245,158,11,0.14)'
                                        : 'var(--accent-soft)',
                                  color:
                                    item.urgency === 'overdue'
                                      ? 'var(--danger)'
                                      : item.urgency === 'today'
                                        ? 'var(--amber)'
                                        : 'var(--accent)',
                                }}
                              >
                                {item.dueDateDisplay} · {formatDaysLeftLabel(item.daysLeft, isVi)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Nội dung tin nhắn Zalo định dạng sẵn' : 'Formatted Zalo Message Preview'}
                          </div>
                          <pre
                            className="rounded-xl border p-3 text-[11px] font-mono whitespace-pre-wrap overflow-x-auto m-0"
                            style={{
                              background: 'var(--bg-glass)',
                              borderColor: 'var(--line)',
                              color: 'var(--fg-muted)',
                            }}
                          >
                            {digest.messageText}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-VIEW 2: BOT CONFIGURATION */}
      {subView === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-3xl border p-5 sm:p-6 space-y-5"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Cấu hình Bot Nhắc Deadline' : 'Deadline Bot Configuration'}
              </h3>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Thiết lập kênh gửi Gmail/Zalo, nguồn nhiệm vụ và giờ chạy tự động hàng ngày theo giờ Việt Nam (UTC+7).'
                  : 'Configure Gmail/Zalo channels, task sources, and daily schedule in Vietnam time (UTC+7).'}
              </p>
            </div>
            <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
              {cronConfigured
                ? isVi
                  ? 'CRON_SECRET đã thiết lập'
                  : 'CRON_SECRET configured'
                : isVi
                  ? 'Chưa đặt CRON_SECRET env'
                  : 'CRON_SECRET env not set'}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* General & Schedule */}
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="text-xs font-mono uppercase tracking-wider font-bold" style={{ color: 'var(--accent)' }}>
                {isVi ? '1. Lịch chạy & Nguồn nhiệm vụ' : '1. Schedule & Task Sources'}
              </div>

              {[
                {
                  checked: enabled,
                  onChange: setEnabled,
                  label: isVi ? 'Bật chạy tự động hàng ngày (Cron / Scheduler)' : 'Enable daily auto-reminder (Cron / Scheduler)',
                },
                {
                  checked: gmailEnabled,
                  onChange: setGmailEnabled,
                  label: isVi ? 'Gửi qua Gmail (HTML cá nhân hóa)' : 'Send via Gmail (personalized HTML)',
                },
                {
                  checked: zaloEnabled,
                  onChange: setZaloEnabled,
                  label: isVi ? 'Gửi qua Zalo (Webhook hoặc Zalo OA)' : 'Send via Zalo (Webhook or Zalo OA)',
                },
                {
                  checked: includeTeamTasks,
                  onChange: setIncludeTeamTasks,
                  label: isVi ? 'Bao gồm nhiệm vụ trong Team Tasks (#/team)' : 'Include Team Tasks (#/team)',
                },
                {
                  checked: includeSheetDeadlines,
                  onChange: setIncludeSheetDeadlines,
                  label: isVi ? 'Bao gồm Google Sheet Deadlines (#/attendance)' : 'Include Google Sheet Deadlines (#/attendance)',
                },
              ].map((toggle) => (
                <label
                  key={toggle.label}
                  className="flex items-center gap-2.5 text-xs cursor-pointer"
                  style={{ color: 'var(--fg)' }}
                >
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.onChange(e.target.checked)}
                  />
                  <span>{toggle.label}</span>
                </label>
              ))}

              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Nhắc trước (ngày)' : 'Days before'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={daysBefore}
                    onChange={(e) => setDaysBefore(Number(e.target.value))}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Giờ chạy (VN)' : 'Hour (VN)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={sendHourVn}
                    onChange={(e) => setSendHourVn(Number(e.target.value))}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Phút (VN)' : 'Minute (VN)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={sendMinuteVn}
                    onChange={(e) => setSendMinuteVn(Number(e.target.value))}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </label>
              </div>
            </div>

            {/* Zalo Channel Settings */}
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="text-xs font-mono uppercase tracking-wider font-bold" style={{ color: 'var(--accent)' }}>
                {isVi ? '2. Cấu hình kênh Zalo' : '2. Zalo Channel Settings'}
              </div>

              <div className="flex gap-2">
                {(
                  [
                    { id: 'webhook', label: isVi ? 'Zalo Webhook (n8n / Make / zca-js)' : 'Zalo Webhook (n8n / Make / zca-js)' },
                    { id: 'oa', label: 'Zalo OA API v3' },
                  ] as Array<{ id: ReminderZaloMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setZaloMode(m.id)}
                    className="flex-1 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer transition"
                    style={{
                      background: zaloMode === m.id ? 'var(--accent-soft)' : 'transparent',
                      borderColor: zaloMode === m.id ? 'var(--accent)' : 'var(--line)',
                      color: zaloMode === m.id ? 'var(--accent)' : 'var(--fg-muted)',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {zaloMode === 'webhook' ? (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                      {isVi ? 'Zalo Webhook URL (HTTPS)' : 'Zalo Webhook URL (HTTPS)'}
                    </span>
                    <input
                      type="url"
                      placeholder="https://n8n.example.com/webhook/f3dn-zalo"
                      value={zaloWebhookUrl}
                      onChange={(e) => setZaloWebhookUrl(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                      style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                  </label>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                        {isVi ? 'X-Webhook-Secret (tùy chọn)' : 'X-Webhook-Secret (optional)'}
                      </span>
                      {config?.hasZaloWebhookSecret && (
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <span style={{ color: 'var(--green)' }}>
                            {isVi ? 'Đã lưu' : 'Saved'} ({config.zaloWebhookSecretPreview})
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleClearSecret('webhook')}
                            className="border-0 bg-transparent underline cursor-pointer text-[11px]"
                            style={{ color: 'var(--danger)' }}
                          >
                            {isVi ? 'Xóa' : 'Clear'}
                          </button>
                        </div>
                      )}
                    </div>
                    <input
                      type="password"
                      placeholder={
                        config?.hasZaloWebhookSecret
                          ? isVi
                            ? 'Để trống để giữ nguyên secret hiện tại'
                            : 'Leave blank to keep existing secret'
                          : isVi
                            ? 'Nhập secret gửi kèm header X-Webhook-Secret'
                            : 'Enter secret for X-Webhook-Secret header'
                      }
                      value={newWebhookSecret}
                      onChange={(e) => setNewWebhookSecret(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                      style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                      Zalo OA Access Token (API v3)
                    </span>
                    {config?.hasZaloOaToken && (
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span style={{ color: 'var(--green)' }}>
                          {isVi ? 'Đã lưu' : 'Saved'} ({config.zaloOaTokenPreview})
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleClearSecret('oa')}
                          className="border-0 bg-transparent underline cursor-pointer text-[11px]"
                          style={{ color: 'var(--danger)' }}
                        >
                          {isVi ? 'Xóa' : 'Clear'}
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="password"
                    placeholder={
                      config?.hasZaloOaToken
                        ? isVi
                          ? 'Để trống để giữ nguyên token hiện tại'
                          : 'Leave blank to keep existing token'
                        : isVi
                          ? 'Dán Zalo OA Access Token'
                          : 'Paste Zalo OA Access Token'
                    }
                    value={newOaToken}
                    onChange={(e) => setNewOaToken(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                  <p className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                    {isVi
                      ? 'Gửi trực tiếp qua https://openapi.zalo.me/v3.0/oa/message/cs. Cần gắn Zalo User ID cho từng thành viên ở tab "Gắn Zalo ID".'
                      : 'Sends directly via https://openapi.zalo.me/v3.0/oa/message/cs. Assign member Zalo User IDs in the Member Zalo IDs tab.'}
                  </p>
                </div>
              )}

              {/* Synced Zalo Group & DM Controls */}
              <div
                className="rounded-xl border p-3 space-y-2.5 mt-2"
                style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)' }}
              >
                <div className="text-[11px] font-mono uppercase tracking-wider font-bold" style={{ color: 'var(--accent)' }}>
                  {isVi ? 'Nhóm Zalo chung (Group ID) & Inbox riêng' : 'Shared Zalo Group (Group ID) & Direct DM'}
                </div>
                <label className="flex items-center gap-2.5 text-xs cursor-pointer" style={{ color: 'var(--fg)' }}>
                  <input
                    type="checkbox"
                    checked={zaloGroupEnabled}
                    onChange={(e) => setZaloGroupEnabled(e.target.checked)}
                  />
                  <span>
                    {isVi ? 'Bật gửi bản tin tổng hợp vào Nhóm Zalo chung' : 'Enable aggregated summary to Shared Zalo Group'}
                  </span>
                </label>
                <label className="flex items-center gap-2.5 text-xs cursor-pointer" style={{ color: 'var(--fg)' }}>
                  <input
                    type="checkbox"
                    checked={zaloDmEnabled}
                    onChange={(e) => setZaloDmEnabled(e.target.checked)}
                  />
                  <span>
                    {isVi ? 'Bật gửi Inbox riêng cho từng thành viên' : 'Enable individual Direct Messages (DM)'}
                  </span>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                    Zalo Group ID
                  </span>
                  <input
                    type="text"
                    placeholder={
                      isVi
                        ? 'VD: 6977267660335643243 hoặc group:6977267660335643243'
                        : 'e.g. 6977267660335643243 or group:6977267660335643243'
                    }
                    value={zaloGroupId}
                    onChange={(e) => setZaloGroupId(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="px-5 py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {savingConfig
                ? isVi
                  ? 'Đang lưu...'
                  : 'Saving...'
                : isVi
                  ? 'Lưu cấu hình Bot'
                  : 'Save Bot Configuration'}
            </button>
          </div>
        </form>
      )}

      {/* SUB-VIEW 3: MEMBER ZALO ID MAPPING */}
      {subView === 'zalo-ids' && (
        <section
          className="rounded-3xl border p-5 sm:p-6 space-y-5"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          {/* Prominent Zalo Group Card */}
          <div
            className="rounded-2xl border p-4 sm:p-5 space-y-4"
            style={{
              background: 'var(--bg-raised)',
              borderColor: zaloGroupEnabled ? 'var(--accent)' : 'var(--line-strong)',
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Nhóm Zalo chung (Group ID)' : 'Shared Zalo Group (Group ID)'}
                  </h3>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                    style={{
                      background: zaloGroupEnabled ? 'rgba(34,197,94,0.12)' : 'var(--bg-glass)',
                      borderColor: zaloGroupEnabled ? 'var(--green)' : 'var(--line)',
                      color: zaloGroupEnabled ? 'var(--green)' : 'var(--fg-muted)',
                    }}
                  >
                    {zaloGroupEnabled ? (isVi ? 'NHÓM: BẬT' : 'GROUP: ON') : isVi ? 'NHÓM: TẮT' : 'GROUP: OFF'}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                    style={{
                      background: zaloDmEnabled ? 'var(--accent-soft)' : 'var(--bg-glass)',
                      borderColor: zaloDmEnabled ? 'var(--accent)' : 'var(--line)',
                      color: zaloDmEnabled ? 'var(--accent)' : 'var(--fg-muted)',
                    }}
                  >
                    {zaloDmEnabled ? (isVi ? 'INBOX RIÊNG: BẬT' : 'DM: ON') : isVi ? 'INBOX RIÊNG: TẮT' : 'DM: OFF'}
                  </span>
                  {groupConfigDirty && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                      style={{
                        background: 'rgba(245,158,11,0.12)',
                        borderColor: 'var(--amber)',
                        color: 'var(--amber)',
                      }}
                    >
                      {isVi ? 'CHƯA LƯU' : 'UNSAVED'}
                    </span>
                  )}
                </div>
                <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Gửi 1 bản tin tổng hợp deadline toàn đội vào Nhóm Zalo qua Webhook (tự chuẩn hóa tiền tố group:<id> cho zca-js). Có thể bật/tắt độc lập với gửi inbox riêng.'
                    : 'Sends 1 aggregated team deadline summary to a Zalo Group via Webhook (auto-normalized as group:<id>). Independently toggleable from personal DMs.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label
                className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer"
                style={{
                  background: zaloGroupEnabled ? 'var(--accent-soft)' : 'var(--bg-glass)',
                  borderColor: zaloGroupEnabled ? 'var(--accent)' : 'var(--line)',
                }}
              >
                <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Bật gửi vào Nhóm Zalo' : 'Enable Zalo Group Reminders'}
                </span>
                <input
                  type="checkbox"
                  checked={zaloGroupEnabled}
                  onChange={(e) => setZaloGroupEnabled(e.target.checked)}
                />
              </label>

              <label
                className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer"
                style={{
                  background: zaloDmEnabled ? 'var(--accent-soft)' : 'var(--bg-glass)',
                  borderColor: zaloDmEnabled ? 'var(--accent)' : 'var(--line)',
                }}
              >
                <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Bật gửi Inbox riêng từng thành viên' : 'Enable Individual Member DMs'}
                </span>
                <input
                  type="checkbox"
                  checked={zaloDmEnabled}
                  onChange={(e) => setZaloDmEnabled(e.target.checked)}
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <label className="flex-1 space-y-1 min-w-0">
                <span className="block text-[11px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? 'Zalo Group ID' : 'Zalo Group ID'}
                </span>
                <input
                  type="text"
                  value={zaloGroupId}
                  onChange={(e) => setZaloGroupId(e.target.value)}
                  placeholder={
                    isVi
                      ? 'VD: 6977267660335643243 hoặc group:6977267660335643243'
                      : 'e.g. 6977267660335643243 or group:6977267660335643243'
                  }
                  className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                  style={{
                    background: 'var(--bg-glass)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                  }}
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingGroupConfig}
                  onClick={() => void handleSaveGroupConfig()}
                  className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                  style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                >
                  {savingGroupConfig
                    ? isVi
                      ? 'Đang lưu...'
                      : 'Saving...'
                    : isVi
                      ? 'Lưu cấu hình Nhóm'
                      : 'Save Group Settings'}
                </button>
                <button
                  type="button"
                  disabled={sendingGroup || groupConfigDirty || !savedGroupReady}
                  onClick={() => void handleSendZaloGroup()}
                  title={
                    groupConfigDirty
                      ? isVi
                        ? 'Bạn có thay đổi chưa lưu — hãy bấm "Lưu cấu hình Nhóm" trước khi gửi'
                        : 'Unsaved changes — click "Save Group Settings" before sending'
                      : !savedGroupReady
                        ? isVi
                          ? 'Hãy bật gửi Nhóm, nhập Group ID hợp lệ và bấm Lưu cấu hình Nhóm trước'
                          : 'Enable group reminders, enter a valid Group ID, and save first'
                        : undefined
                  }
                  className="px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    background: 'var(--bg-glass)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  {sendingGroup
                    ? isVi
                      ? 'Đang gửi vào Nhóm...'
                      : 'Sending to Group...'
                    : isVi
                      ? 'Gửi nhắc vào Nhóm ngay'
                      : 'Send Group Reminder Now'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Gắn Zalo ID cho từng thành viên' : 'Member Zalo ID Mapping'}
              </h3>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Nhập Zalo User ID (cho Zalo OA) hoặc số điện thoại / thread ID (cho Webhook bot n8n/zca-js).'
                  : 'Enter Zalo User ID (for Zalo OA) or phone/thread handle (for n8n/zca-js webhook bots).'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder={isVi ? 'Tìm thành viên...' : 'Search member...'}
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="rounded-xl border px-3 py-2 text-xs"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
              <button
                type="button"
                disabled={savingZaloIds}
                onClick={() => void handleSaveZaloIds()}
                className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {savingZaloIds
                  ? isVi
                    ? 'Đang lưu...'
                    : 'Saving...'
                  : isVi
                    ? 'Lưu Zalo ID'
                    : 'Save Zalo IDs'}
              </button>
            </div>
          </div>

          <div
            className="max-h-[460px] overflow-y-auto rounded-2xl border"
            style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                  <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Thành viên' : 'Member'}</th>
                  <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Ban / Lớp' : 'Dept / Class'}</th>
                  <th className="py-2.5 px-3 font-mono text-[10px] uppercase">Email</th>
                  <th className="py-2.5 px-3 font-mono text-[10px] uppercase">Zalo User ID / Handle</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((m) => (
                  <tr key={m.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--line)' }}>
                    <td className="py-2.5 px-3 font-bold" style={{ color: 'var(--fg)' }}>
                      {m.displayName}
                    </td>
                    <td className="py-2.5 px-3 font-mono" style={{ color: 'var(--fg-muted)' }}>
                      {m.department === 'tech' ? 'Tech' : 'Non-Tech'} · {m.className}
                    </td>
                    <td className="py-2.5 px-3 font-mono" style={{ color: 'var(--fg-muted)' }}>
                      {m.email}
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={zaloMapDraft[m.id] ?? ''}
                        onChange={(e) =>
                          setZaloMapDraft((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder={isVi ? 'VD: 8490xxxxxxx hoặc Zalo UID' : 'e.g. Zalo UID or handle'}
                        className="w-full min-w-[180px] rounded-lg border px-2.5 py-1.5 text-xs font-mono"
                        style={{
                          background: 'var(--bg-glass)',
                          borderColor: 'var(--line-strong)',
                          color: 'var(--fg)',
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-VIEW 4: DELIVERY LOGS */}
      {subView === 'logs' && (
        <section
          className="rounded-3xl border p-5 sm:p-6 space-y-4"
          style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Nhật ký gửi nhắc (Delivery Logs)' : 'Delivery Logs'}
              </h3>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Lưu tối đa 300 lượt gửi gần nhất để theo dõi kết quả và chống gửi trùng trong ngày.'
                  : 'Stores up to 300 most recent deliveries for auditing and same-day deduplication.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll(false)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              {isVi ? 'Tải lại' : 'Reload'}
            </button>
          </div>

          {logs.length === 0 ? (
            <div
              className="rounded-2xl border p-8 text-center text-xs"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
            >
              {isVi ? 'Chưa có lượt gửi nhắc nào được ghi nhận.' : 'No reminder deliveries recorded yet.'}
            </div>
          ) : (
            <div
              className="max-h-[480px] overflow-y-auto rounded-2xl border"
              style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}
              data-lenis-prevent
              data-lenis-prevent-wheel
              data-lenis-prevent-touch
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
                    <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Thời gian' : 'Time'}</th>
                    <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Thành viên' : 'Member'}</th>
                    <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Kênh' : 'Channel'}</th>
                    <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Số việc' : 'Items'}</th>
                    <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Trạng thái' : 'Status'}</th>
                    <th className="py-2.5 px-3 font-mono text-[10px] uppercase">{isVi ? 'Nguồn / Chi tiết' : 'Trigger / Detail'}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--line)' }}>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap" style={{ color: 'var(--fg-muted)' }}>
                        {formatVnDateTime(log.sentAt)}
                      </td>
                      <td className="py-2.5 px-3 font-bold" style={{ color: 'var(--fg)' }}>
                        {log.memberName}
                      </td>
                      <td className="py-2.5 px-3 font-mono uppercase" style={{ color: 'var(--accent)' }}>
                        {log.channel}
                      </td>
                      <td className="py-2.5 px-3 font-mono" style={{ color: 'var(--fg)' }}>
                        {log.itemCount}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase"
                          style={{
                            background:
                              log.status === 'sent'
                                ? 'rgba(34,197,94,0.14)'
                                : log.status === 'failed'
                                  ? 'rgba(239,68,68,0.14)'
                                  : 'var(--bg-glass)',
                            color:
                              log.status === 'sent'
                                ? 'var(--green)'
                                : log.status === 'failed'
                                  ? 'var(--danger)'
                                  : 'var(--fg-muted)',
                          }}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]" style={{ color: log.error ? 'var(--danger)' : 'var(--fg-faint)' }}>
                        {log.error ? log.error : `${log.triggeredBy}${log.provider ? ` · ${log.provider}` : ''}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
