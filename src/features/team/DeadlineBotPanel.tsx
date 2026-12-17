import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ZaloDirectoryFriend,
  ZaloDirectoryGroup,
  ZaloGroupMention,
} from '../../types/team';
import { TeamBotIllust } from './TeamIllustrations';

interface DeadlineBotPanelProps {
  isVi: boolean;
  me: TeamIdentity;
  onToast: (t: { title: string; message?: string; type: 'info' | 'success' | 'warning' | 'error' }) => void;
}

type BulkChannelChoice = 'both' | 'gmail' | 'zalo';

const MAX_CUSTOM_MESSAGE_LEN = 4000;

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

function hasValidPersonalZaloId(raw?: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  return !/^group:/i.test(trimmed);
}

function getMemberInitials(displayName: string): string {
  const parts = (displayName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const prev = parts[parts.length - 2];
  const last = parts[parts.length - 1];
  return `${prev[0] || ''}${last[0] || ''}`.toUpperCase();
}

function normalizeViName(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeGroupTargetId(raw: string): string {
  const stripped = (raw || '')
    .trim()
    .replace(/^(?:group:\s*)+/i, '')
    .trim();
  return stripped ? `group:${stripped}` : '';
}

const SendIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const MailIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
    <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CopyIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path
      d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

const CheckIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const RefreshIcon: React.FC<{ size?: number; spinning?: boolean }> = ({ size = 14, spinning }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={spinning ? 'animate-spin' : undefined}
    aria-hidden="true"
  >
    <path
      d="M20 12a8 8 0 1 1-2.3-5.65M20 4v5h-5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const BubbleIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16H9.8L5.5 19.5V16H7a2.5 2.5 0 0 1-2.5-2.5v-7Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path d="M8.5 8.8h7M8.5 12h4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

const SpinnerIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="animate-spin" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" opacity="0.25" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const EditIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const EyeIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2.7" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

const ResetIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface MentionCandidate {
  displayName: string;
  zaloUserId: string;
}

const MENTION_WORD_CHAR_RE = /[\p{L}\p{N}\p{M}_]/u;

function isMentionBoundaryOk(text: string, start: number, end: number): boolean {
  const prevChar = start > 0 ? text[start - 1] : '';
  const nextChar = end < text.length ? text[end] : '';
  if (prevChar && MENTION_WORD_CHAR_RE.test(prevChar)) return false;
  if (nextChar && MENTION_WORD_CHAR_RE.test(nextChar)) return false;
  return true;
}

function computeClientZaloMentions(
  text: string,
  candidatesInput: MentionCandidate[]
): ZaloGroupMention[] {
  if (!text || candidatesInput.length === 0) return [];
  const seenTokens = new Set<string>();
  const candidates: Array<{ token: string; displayName: string; uid: string }> = [];

  for (const m of candidatesInput) {
    const displayName = (m.displayName || '').trim();
    if (!displayName) continue;
    const rawUid = (m.zaloUserId || '').trim();
    if (!hasValidPersonalZaloId(rawUid)) continue;
    const token = `@${displayName}`;
    if (seenTokens.has(token)) continue;
    seenTokens.add(token);
    candidates.push({ token, displayName, uid: rawUid });
  }

  candidates.sort((a, b) => b.token.length - a.token.length);

  const occupied: Array<[number, number]> = [];
  const mentions: ZaloGroupMention[] = [];

  for (const cand of candidates) {
    let from = 0;
    while (from < text.length) {
      const idx = text.indexOf(cand.token, from);
      if (idx === -1) break;
      const end = idx + cand.token.length;
      const overlaps = occupied.some(([s, e]) => idx < e && end > s);
      if (!overlaps && isMentionBoundaryOk(text, idx, end)) {
        occupied.push([idx, end]);
        mentions.push({
          uid: cand.uid,
          pos: idx,
          len: cand.token.length,
          displayName: cand.displayName,
        });
        from = end;
      } else {
        from = idx + 1;
      }
    }
  }

  mentions.sort((a, b) => a.pos - b.pos);
  return mentions;
}

interface HighlightRange {
  start: number;
  end: number;
  tagged: boolean;
  uid?: string;
  displayName: string;
}

function renderGroupMessageWithMentions(
  messageText: string,
  mentions: ZaloGroupMention[],
  candidates: MentionCandidate[],
  isVi: boolean
): React.ReactNode {
  if (!messageText) return null;

  const ranges: HighlightRange[] = [];
  for (const m of mentions) {
    if (m.pos >= 0 && m.len > 0 && m.pos + m.len <= messageText.length) {
      ranges.push({
        start: m.pos,
        end: m.pos + m.len,
        tagged: true,
        uid: m.uid,
        displayName: m.displayName,
      });
    }
  }

  const overlapsExisting = (start: number, end: number) =>
    ranges.some((r) => start < r.end && end > r.start);

  // Also highlight @Name for members who don't have a personal Zalo ID yet (distinct muted style)
  const untaggedCandidates = candidates
    .filter((m) => !hasValidPersonalZaloId(m.zaloUserId) && (m.displayName || '').trim().length > 0)
    .map((m) => ({
      cleanName: m.displayName.trim(),
      token: `@${m.displayName.trim()}`,
    }))
    .sort((a, b) => b.token.length - a.token.length);

  const seenUntagged = new Set<string>();
  for (const cand of untaggedCandidates) {
    if (seenUntagged.has(cand.token)) continue;
    seenUntagged.add(cand.token);
    let scanFrom = 0;
    while (scanFrom < messageText.length) {
      const found = messageText.indexOf(cand.token, scanFrom);
      if (found === -1) break;
      const start = found;
      const end = start + cand.token.length;
      if (!overlapsExisting(start, end) && isMentionBoundaryOk(messageText, start, end)) {
        ranges.push({
          start,
          end,
          tagged: false,
          displayName: cand.cleanName,
        });
        scanFrom = end;
      } else {
        scanFrom = found + 1;
      }
    }
  }

  ranges.sort((a, b) => a.start - b.start);

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (const r of ranges) {
    if (r.start < cursor) continue;
    if (r.start > cursor) {
      nodes.push(
        <React.Fragment key={`txt-${cursor}`}>
          {messageText.slice(cursor, r.start)}
        </React.Fragment>
      );
    }
    const snippet = messageText.slice(r.start, r.end);
    nodes.push(
      <span
        key={`m-${r.start}`}
        title={
          r.tagged
            ? isVi
              ? `Tag thật trên Zalo (UID: ${r.uid})`
              : `Live Zalo @mention (UID: ${r.uid})`
            : isVi
              ? 'Chưa gắn Zalo ID cá nhân — hiển thị dạng chữ thường'
              : 'No personal Zalo ID — rendered as plain text'
        }
        className="inline-flex items-center px-1.5 py-0.5 rounded-md font-bold align-baseline"
        style={
          r.tagged
            ? {
                background: 'rgba(37, 99, 235, 0.16)',
                color: 'color-mix(in srgb, #3b82f6 55%, var(--fg))',
                border: '1px solid rgba(59, 130, 246, 0.38)',
              }
            : {
                background: 'rgba(139, 163, 197, 0.14)',
                color: 'var(--fg-muted)',
                border: '1px dashed var(--line-strong)',
              }
        }
      >
        {snippet}
      </span>
    );
    cursor = r.end;
  }

  if (cursor < messageText.length) {
    nodes.push(
      <React.Fragment key={`txt-${cursor}`}>
        {messageText.slice(cursor)}
      </React.Fragment>
    );
  }

  return nodes;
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
  const [groupEditMode, setGroupEditMode] = useState(false);
  const [groupMessageDraft, setGroupMessageDraft] = useState<string | null>(null);
  const [memberDrafts, setMemberDrafts] = useState<Record<string, string>>({});
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const [subView, setSubView] = useState<'preview' | 'zalo-direct' | 'config' | 'zalo-ids' | 'logs'>('preview');

  // Direct Zalo & Directory state
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [directoryLoaded, setDirectoryLoaded] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [zaloFriends, setZaloFriends] = useState<ZaloDirectoryFriend[]>([]);
  const [zaloGroups, setZaloGroups] = useState<ZaloDirectoryGroup[]>([]);
  const [directoryTab, setDirectoryTab] = useState<'groups' | 'friends'>('groups');
  const [directorySearch, setDirectorySearch] = useState('');
  const [assigningFriendId, setAssigningFriendId] = useState<string | null>(null);
  const [savingQuickAssign, setSavingQuickAssign] = useState(false);
  const [autoMatchingIds, setAutoMatchingIds] = useState(false);
  const [directTargetId, setDirectTargetId] = useState('');
  const [directTargetName, setDirectTargetName] = useState('');
  const [directMessageText, setDirectMessageText] = useState('');
  const [sendingDirect, setSendingDirect] = useState(false);
  const directTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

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

  const defaultGroupText = preview?.groupPreview?.messageText || '';
  const effectiveGroupText = groupMessageDraft !== null ? groupMessageDraft : defaultGroupText;
  const isGroupEdited = groupMessageDraft !== null && groupMessageDraft !== defaultGroupText;

  const allMentionCandidates = useMemo<MentionCandidate[]>(() => {
    const byName = new Map<string, MentionCandidate>();
    const upsert = (rawName: string, rawUid?: string) => {
      const cleanName = (rawName || '').trim();
      if (!cleanName) return;
      const nextUid = (rawUid || '').trim();
      const existing = byName.get(cleanName);
      if (!existing || (!hasValidPersonalZaloId(existing.zaloUserId) && hasValidPersonalZaloId(nextUid))) {
        byName.set(cleanName, {
          displayName: cleanName,
          zaloUserId: hasValidPersonalZaloId(nextUid) ? nextUid : existing?.zaloUserId || nextUid,
        });
      }
    };
    for (const m of members) {
      upsert(m.displayName, m.zaloUserId);
    }
    for (const d of preview?.digests || []) {
      upsert(d.member.displayName, d.member.zaloUserId);
    }
    return Array.from(byName.values());
  }, [members, preview?.digests]);

  const liveGroupMentions = useMemo<ZaloGroupMention[]>(() => {
    if (!isGroupEdited) {
      return preview?.groupPreview?.mentions || [];
    }
    return computeClientZaloMentions(effectiveGroupText, allMentionCandidates);
  }, [isGroupEdited, effectiveGroupText, allMentionCandidates, preview?.groupPreview?.mentions]);

  const handleSendZaloGroup = async () => {
    const trimmedCustom = isGroupEdited ? effectiveGroupText.trim() : '';
    if (isGroupEdited && !trimmedCustom) {
      onToast({
        title: isVi ? 'Tin nhắn Nhóm đang trống' : 'Group message is empty',
        message: isVi
          ? 'Vui lòng nhập nội dung hoặc bấm "Khôi phục mẫu gốc".'
          : 'Enter a message or click "Restore Default".',
        type: 'warning',
      });
      return;
    }
    setSendingGroup(true);
    try {
      const res = await apiClient.sendTeamReminders({
        channels: ['zalo'],
        memberId: '__group__',
        force: true,
        ...(trimmedCustom ? { customMessageText: trimmedCustom } : {}),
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
          title: trimmedCustom
            ? isVi
              ? 'Đã gửi tin nhắn tùy chỉnh vào Nhóm Zalo'
              : 'Sent custom message to Zalo Group'
            : isVi
              ? 'Đã gửi tổng hợp deadline vào Nhóm Zalo'
              : 'Sent deadline summary to Zalo Group',
          message: trimmedCustom
            ? isVi
              ? `Đã gửi nội dung đã chỉnh sửa (${liveGroupMentions.length} @tag thật).`
              : `Sent edited content (${liveGroupMentions.length} live @mentions).`
            : isVi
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
    const rawDraft = memberDrafts[digest.member.id];
    const isMemberEdited = rawDraft !== undefined && rawDraft !== digest.messageText;
    const trimmedCustom = isMemberEdited ? rawDraft.trim() : '';
    if (channel === 'zalo' && isMemberEdited && !trimmedCustom) {
      onToast({
        title: isVi ? 'Nội dung tin nhắn đang trống' : 'Message text is empty',
        message: isVi
          ? 'Vui lòng nhập nội dung hoặc bấm "Khôi phục mẫu gốc".'
          : 'Enter a message or click "Restore Default".',
        type: 'warning',
      });
      return;
    }
    const opKey = `${digest.member.id}:${channel}`;
    setSendingMemberKey(opKey);
    try {
      const res = await apiClient.sendTeamReminders({
        memberId: digest.member.id,
        channels: [channel],
        force: true,
        ...(channel === 'zalo' && trimmedCustom ? { customMessageText: trimmedCustom } : {}),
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

  const markCopied = (key: string) => {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    setCopiedKey(key);
    copiedTimerRef.current = window.setTimeout(() => {
      copiedTimerRef.current = null;
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleCopyGroupMessage = async () => {
    const text = effectiveGroupText;
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      markCopied('__group__');
      onToast({
        title: isVi ? 'Đã copy tin nhắn Nhóm Zalo' : 'Copied Zalo Group message',
        message: isVi
          ? 'Dán trực tiếp vào nhóm Zalo đội tuyển.'
          : 'Paste directly into your team Zalo group.',
        type: 'success',
      });
    } catch {
      onToast({
        title: isVi ? 'Trình duyệt chặn copy tự động' : 'Clipboard copy blocked',
        type: 'error',
      });
    }
  };

  const handleCopyZaloMessage = async (digest: MemberReminderDigest) => {
    const text = memberDrafts[digest.member.id] ?? digest.messageText;
    if (!text.trim()) {
      onToast({
        title: isVi ? 'Nội dung tin nhắn đang trống' : 'Message text is empty',
        message: isVi
          ? 'Vui lòng nhập nội dung hoặc bấm "Khôi phục".'
          : 'Enter a message or click "Reset".',
        type: 'warning',
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      markCopied(digest.member.id);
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

  const handleLoadZaloDirectory = async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const res = await apiClient.getZaloDirectory();
      setZaloFriends(res.friends || []);
      setZaloGroups(res.groups || []);
      setDirectoryLoaded(true);
      onToast({
        title: isVi ? 'Đã tải danh bạ Zalo' : 'Loaded Zalo directory',
        message: isVi
          ? `${res.groups.length} nhóm · ${res.friends.length} bạn bè`
          : `${res.groups.length} groups · ${res.friends.length} friends`,
        type: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : isVi
            ? 'Không thể tải danh bạ Zalo.'
            : 'Failed to load Zalo directory.';
      setDirectoryError(msg);
      onToast({
        title: isVi ? 'Không thể tải danh bạ Zalo' : 'Could not load Zalo directory',
        message: msg,
        type: 'error',
      });
    } finally {
      setLoadingDirectory(false);
    }
  };

  const handleCopyRawId = async (rawId: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(rawId);
      markCopied(key);
      onToast({
        title: isVi ? `Đã copy ID: ${label}` : `Copied ID: ${label}`,
        message: rawId,
        type: 'success',
      });
    } catch {
      onToast({
        title: isVi ? 'Trình duyệt chặn copy tự động' : 'Clipboard copy blocked',
        type: 'error',
      });
    }
  };

  const handleSetAsSharedGroup = async (group: ZaloDirectoryGroup) => {
    const canonicalGroupId = normalizeGroupTargetId(group.groupId);
    if (!canonicalGroupId) return;
    setSavingQuickAssign(true);
    try {
      const res = await apiClient.updateTeamReminderConfig({
        zaloGroupEnabled: true,
        zaloGroupId: canonicalGroupId,
      });
      setConfig(res.config);
      setZaloGroupEnabled(res.config.zaloGroupEnabled ?? true);
      setZaloGroupId(res.config.zaloGroupId || canonicalGroupId);
      onToast({
        title: isVi ? 'Đã đặt làm Nhóm Zalo chung' : 'Set as shared Zalo Group',
        message: `${group.name} (${canonicalGroupId})`,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể lưu Nhóm Zalo chung' : 'Failed to save shared Zalo Group',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingQuickAssign(false);
    }
  };

  const handleAssignFriendToMember = async (friend: ZaloDirectoryFriend, memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    if (!member) return;
    setSavingQuickAssign(true);
    try {
      const nextMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(zaloMapDraft)) {
        const trimmed = v.trim();
        if (trimmed) nextMap[k] = trimmed;
      }
      nextMap[member.id] = friend.userId;
      const res = await apiClient.updateTeamReminderConfig({
        zaloUserIdByMemberId: nextMap,
      });
      setConfig(res.config);
      setZaloMapDraft({ ...(res.config.zaloUserIdByMemberId || {}) });
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, zaloUserId: friend.userId } : m))
      );
      setAssigningFriendId(null);
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);
      onToast({
        title: isVi
          ? `Đã gán Zalo ID cho ${member.displayName}`
          : `Assigned Zalo ID to ${member.displayName}`,
        message: `${friend.name} (${friend.userId})`,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Gán Zalo ID thất bại' : 'Failed to assign Zalo ID',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSavingQuickAssign(false);
    }
  };

  const handleAutoMatchFriendsToMembers = async () => {
    if (zaloFriends.length === 0) {
      onToast({
        title: isVi ? 'Chưa có danh sách bạn bè Zalo' : 'No Zalo friends loaded',
        message: isVi
          ? 'Hãy bấm "Tải danh sách Bạn bè & Nhóm Zalo" trước.'
          : 'Click "Load Zalo Friends & Groups" first.',
        type: 'warning',
      });
      return;
    }

    const normalizedFriends = zaloFriends.map((f) => ({
      ...f,
      norm: normalizeViName(f.name),
    }));

    const nextMap: Record<string, string> = {};
    const usedFriendIds = new Set<string>();
    for (const [k, v] of Object.entries(zaloMapDraft)) {
      const trimmed = v.trim();
      if (trimmed) {
        nextMap[k] = trimmed;
        if (hasValidPersonalZaloId(trimmed)) {
          usedFriendIds.add(trimmed);
        }
      }
    }

    const matchedPairs: Array<{ memberName: string; friendName: string }> = [];
    const unmappedMembers = members.filter((m) => !hasValidPersonalZaloId(nextMap[m.id]));

    // Pass 1: Unambiguous exact full-name match (excluding already-used UIDs and cross-member collisions)
    const exactClaims = new Map<string, Array<{ member: ReminderBotMemberRow; friend: (typeof normalizedFriends)[number] }>>();
    for (const member of unmappedMembers) {
      const normMember = normalizeViName(member.displayName);
      if (!normMember) continue;
      const exact = normalizedFriends.filter(
        (f) => !usedFriendIds.has(f.userId) && f.norm === normMember
      );
      if (exact.length === 1) {
        const list = exactClaims.get(exact[0].userId) || [];
        list.push({ member, friend: exact[0] });
        exactClaims.set(exact[0].userId, list);
      }
    }
    for (const [uid, claims] of exactClaims.entries()) {
      if (claims.length === 1) {
        const { member, friend } = claims[0];
        nextMap[member.id] = uid;
        usedFriendIds.add(uid);
        matchedPairs.push({ memberName: member.displayName, friendName: friend.name });
      }
    }

    // Pass 2: Unambiguous contains / suffix match among remaining unmapped members & unused friends
    const looseClaims = new Map<string, Array<{ member: ReminderBotMemberRow; friend: (typeof normalizedFriends)[number] }>>();
    for (const member of unmappedMembers) {
      if (hasValidPersonalZaloId(nextMap[member.id])) continue;
      const normMember = normalizeViName(member.displayName);
      if (!normMember) continue;
      const memberTokens = normMember.split(' ').filter(Boolean);
      const lastTwo = memberTokens.length >= 2 ? memberTokens.slice(-2).join(' ') : normMember;
      const loose = normalizedFriends.filter((f) => {
        if (usedFriendIds.has(f.userId) || !f.norm || f.norm.length < 3) return false;
        if (` ${f.norm} `.includes(` ${normMember} `)) return true;
        if (` ${normMember} `.includes(` ${f.norm} `) && f.norm.split(' ').length >= 2) return true;
        if (lastTwo.length >= 4 && f.norm === lastTwo) return true;
        return false;
      });
      if (loose.length === 1) {
        const list = looseClaims.get(loose[0].userId) || [];
        list.push({ member, friend: loose[0] });
        looseClaims.set(loose[0].userId, list);
      }
    }
    for (const [uid, claims] of looseClaims.entries()) {
      if (claims.length === 1) {
        const { member, friend } = claims[0];
        nextMap[member.id] = uid;
        usedFriendIds.add(uid);
        matchedPairs.push({ memberName: member.displayName, friendName: friend.name });
      }
    }

    if (matchedPairs.length === 0) {
      onToast({
        title: isVi
          ? 'Không tìm thấy thêm thành viên nào khớp tên'
          : 'No additional name matches found',
        message: isVi
          ? 'Các thành viên còn lại có thể đã gắn ID hoặc dùng tên Zalo khác tên thật — hãy gán thủ công từng người.'
          : 'Remaining members may already have IDs or use different Zalo display names — assign them manually.',
        type: 'info',
      });
      return;
    }

    setAutoMatchingIds(true);
    try {
      const res = await apiClient.updateTeamReminderConfig({
        zaloUserIdByMemberId: nextMap,
      });
      setConfig(res.config);
      setZaloMapDraft({ ...(res.config.zaloUserIdByMemberId || {}) });
      setMembers((prev) =>
        prev.map((m) => ({
          ...m,
          zaloUserId: res.config.zaloUserIdByMemberId[m.id] || '',
        }))
      );
      const prevRes = await apiClient.getTeamReminderPreview(false);
      setPreview(prevRes);
      const previewNames = matchedPairs
        .slice(0, 4)
        .map((p) => p.memberName)
        .join(', ');
      onToast({
        title: isVi
          ? `Đã tự khớp & lưu Zalo ID cho ${matchedPairs.length} thành viên`
          : `Auto-matched & saved ${matchedPairs.length} member Zalo IDs`,
        message:
          matchedPairs.length > 4
            ? `${previewNames} (+${matchedPairs.length - 4})`
            : previewNames,
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Lưu kết quả tự khớp thất bại' : 'Failed to save auto-matched IDs',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setAutoMatchingIds(false);
    }
  };

  const handleSelectDirectTarget = (targetId: string, targetName: string) => {
    setDirectTargetId(targetId);
    setDirectTargetName(targetName);
    window.setTimeout(() => {
      directTextareaRef.current?.focus();
    }, 30);
  };

  const directIsGroup = /^group:/i.test(directTargetId.trim());

  const directMentionCandidates = useMemo<MentionCandidate[]>(() => {
    const byName = new Map<string, MentionCandidate>();
    for (const c of allMentionCandidates) {
      if (hasValidPersonalZaloId(c.zaloUserId)) {
        byName.set(c.displayName, c);
      }
    }
    for (const f of zaloFriends) {
      const cleanName = f.name.trim();
      if (cleanName && hasValidPersonalZaloId(f.userId) && !byName.has(cleanName)) {
        byName.set(cleanName, { displayName: cleanName, zaloUserId: f.userId });
      }
    }
    return Array.from(byName.values());
  }, [allMentionCandidates, zaloFriends]);

  const liveDirectMentions = useMemo<ZaloGroupMention[]>(() => {
    if (!directIsGroup || !directMessageText) return [];
    return computeClientZaloMentions(directMessageText, directMentionCandidates);
  }, [directIsGroup, directMessageText, directMentionCandidates]);

  const membersWithPersonalZalo = useMemo(
    () => members.filter((m) => hasValidPersonalZaloId(m.zaloUserId)),
    [members]
  );

  const memberByZaloUid = useMemo(() => {
    const map = new Map<string, ReminderBotMemberRow>();
    for (const m of members) {
      if (hasValidPersonalZaloId(m.zaloUserId)) {
        map.set(m.zaloUserId.trim(), m);
      }
    }
    return map;
  }, [members]);

  const filteredZaloGroups = useMemo(() => {
    const q = normalizeViName(directorySearch);
    const rawQ = directorySearch.trim().toLowerCase();
    if (!rawQ) return zaloGroups;
    return zaloGroups.filter(
      (g) =>
        normalizeViName(g.name).includes(q) ||
        g.name.toLowerCase().includes(rawQ) ||
        g.groupId.toLowerCase().includes(rawQ)
    );
  }, [zaloGroups, directorySearch]);

  const filteredZaloFriends = useMemo(() => {
    const q = normalizeViName(directorySearch);
    const rawQ = directorySearch.trim().toLowerCase();
    if (!rawQ) return zaloFriends;
    return zaloFriends.filter(
      (f) =>
        normalizeViName(f.name).includes(q) ||
        f.name.toLowerCase().includes(rawQ) ||
        f.userId.toLowerCase().includes(rawQ)
    );
  }, [zaloFriends, directorySearch]);

  const handleInsertDirectTag = (displayName: string) => {
    const token = `@${displayName.trim()} `;
    const el = directTextareaRef.current;
    if (!el) {
      setDirectMessageText((prev) => `${prev}${prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : ''}${token}`.slice(0, MAX_CUSTOM_MESSAGE_LEN));
      return;
    }
    const start = el.selectionStart ?? directMessageText.length;
    const end = el.selectionEnd ?? directMessageText.length;
    const before = directMessageText.slice(0, start);
    const after = directMessageText.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const insertion = `${needsLeadingSpace ? ' ' : ''}${token}`;
    const nextText = `${before}${insertion}${after}`.slice(0, MAX_CUSTOM_MESSAGE_LEN);
    const nextPos = Math.min(start + insertion.length, nextText.length);
    setDirectMessageText(nextText);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    }, 0);
  };

  const handleSendDirectZalo = async () => {
    const trimmedTarget = directTargetId.trim();
    const trimmedMsg = directMessageText.trim();
    if (!trimmedTarget) {
      onToast({
        title: isVi ? 'Chưa chọn người nhận / Nhóm Zalo' : 'No recipient selected',
        message: isVi
          ? 'Chọn từ danh bạ bên trái hoặc nhập ID (dãy số hoặc group:<id>).'
          : 'Pick from the directory on the left or enter an ID (digits or group:<id>).',
        type: 'warning',
      });
      return;
    }
    if (!trimmedMsg) {
      onToast({
        title: isVi ? 'Nội dung tin nhắn đang trống' : 'Message text is empty',
        type: 'warning',
      });
      return;
    }

    setSendingDirect(true);
    try {
      const extraMentions = directIsGroup
        ? zaloFriends
            .filter((f) => f.name.trim() && trimmedMsg.includes(`@${f.name.trim()}`))
            .map((f) => ({ uid: f.userId, displayName: f.name.trim() }))
        : undefined;

      const res = await apiClient.sendZaloDirectMessage({
        targetId: trimmedTarget,
        targetName: directTargetName.trim() || undefined,
        messageText: trimmedMsg,
        ...(extraMentions && extraMentions.length > 0 ? { extraMentions } : {}),
      });

      if (Array.isArray(res.logs)) {
        setLogs(res.logs);
      }
      setDirectMessageText('');
      onToast({
        title: isVi
          ? `Đã gửi tin nhắn Zalo tới ${res.targetName}`
          : `Sent Zalo message to ${res.targetName}`,
        message: res.isGroup
          ? isVi
            ? `Đã gửi vào Nhóm (${res.mentionsCount} @tag thật).`
            : `Sent to Group (${res.mentionsCount} live @mentions).`
          : isVi
            ? 'Tin nhắn đã được ghi vào Nhật ký gửi.'
            : 'Recorded in Delivery Logs.',
        type: 'success',
      });
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.data?.logs)) {
        setLogs(err.data.logs as ReminderDeliveryLog[]);
      }
      onToast({
        title: isVi ? 'Gửi tin nhắn Zalo thất bại' : 'Failed to send Zalo message',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSendingDirect(false);
    }
  };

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
                id: 'zalo-direct',
                label: isVi ? 'Nhắn Zalo & Lấy ID' : 'Direct Zalo & IDs',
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

      {/* SUB-VIEW 1: LIVE DRY-RUN PREVIEW (GROUP STUDIO + INDIVIDUAL CARDS) */}
      {subView === 'preview' && (() => {
        const groupPreview = preview?.groupPreview;
        const totalMembers = preview?.summary.membersWithDeadlines ?? 0;
        const taggedCount = liveGroupMentions.length;
        const defaultTaggedCount = groupPreview?.mentions.length ?? 0;
        const untaggedCount = Math.max(0, totalMembers - defaultTaggedCount);
        const hasGroupMessage = Boolean(effectiveGroupText.trim());
        const showGroupBubble = Boolean(defaultGroupText) || isGroupEdited || groupEditMode;

        return (
          <div className="space-y-5">
            {/* Sheet sync warning if any */}
            {preview && preview.sheetSync.enabled && !preview.sheetSync.ok && (
              <div
                className="rounded-2xl border px-4 py-3 text-xs"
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

            {/* Compact Overview Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: isVi ? 'THÀNH VIÊN CẦN NHẮC' : 'MEMBERS TO REMIND',
                  value: totalMembers,
                  color: 'var(--accent)',
                  accentBg: 'var(--accent-soft)',
                },
                {
                  label: isVi ? 'QUÁ HẠN' : 'OVERDUE',
                  value: preview?.summary.overdue ?? 0,
                  color: (preview?.summary.overdue ?? 0) > 0 ? 'var(--danger)' : 'var(--fg-faint)',
                  accentBg: (preview?.summary.overdue ?? 0) > 0 ? 'rgba(239,68,68,0.12)' : 'transparent',
                },
                {
                  label: isVi ? 'HẠN HÔM NAY' : 'DUE TODAY',
                  value: preview?.summary.today ?? 0,
                  color: (preview?.summary.today ?? 0) > 0 ? 'var(--amber)' : 'var(--fg-faint)',
                  accentBg: (preview?.summary.today ?? 0) > 0 ? 'rgba(245,158,11,0.12)' : 'transparent',
                },
                {
                  label: isVi ? 'SẮP ĐẾN HẠN' : 'UPCOMING',
                  value: preview?.summary.upcoming ?? 0,
                  color: 'var(--fg)',
                  accentBg: 'transparent',
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-2xl border px-4 py-3 flex items-center justify-between gap-2"
                  style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
                >
                  <div>
                    <div
                      className="font-mono text-[10px] uppercase tracking-wider"
                      style={{ color: 'var(--fg-faint)' }}
                    >
                      {s.label}
                    </div>
                    <div className="text-2xl font-bold font-mono mt-0.5 leading-none" style={{ color: s.color }}>
                      {s.value}
                    </div>
                  </div>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      background: s.value > 0 ? s.color : 'var(--line-strong)',
                      boxShadow: s.value > 0 ? `0 0 0 4px ${s.accentBg}` : 'none',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* BLOCK 1: GROUP MESSAGE STUDIO */}
            <section
              className="rounded-3xl border p-5 sm:p-6 space-y-4"
              style={{
                background: 'var(--bg-glass)',
                borderColor: 'var(--line-strong)',
                boxShadow: 'var(--shadow-1)',
              }}
            >
              {/* Studio Header + Action Bar */}
              <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border"
                      style={{
                        background: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }}
                    >
                      <TeamBotIllust size={12} />
                      <span>ZALO GROUP STUDIO</span>
                    </span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                      {preview?.dateKey || ''} ·{' '}
                      {isVi
                        ? `Ngưỡng +${preview?.daysBefore ?? daysBefore} ngày`
                        : `+${preview?.daysBefore ?? daysBefore}d window`}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold tracking-tight" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Xem trước & Gửi Nhóm Zalo' : 'Zalo Group Preview & Send'}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Mỗi thành viên có Zalo ID cá nhân sẽ được @tag xanh trực tiếp trong Nhóm Zalo qua zca-js.'
                      : 'Members with a personal Zalo ID are live @mentioned in blue inside the Zalo Group via zca-js.'}
                  </p>
                </div>

                {/* Clear Action Bar */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={sendingGroup || !savedGroupReady || !hasGroupMessage}
                    title={
                      !savedGroupReady
                        ? isVi
                          ? 'Chưa bật gửi Nhóm hoặc chưa lưu Zalo Group ID ở tab "Gắn Zalo ID"'
                          : 'Enable Zalo Group & save Group ID in Member Zalo IDs tab first'
                        : !hasGroupMessage
                          ? isVi
                            ? 'Hiện không có deadline nào cần gửi vào Nhóm'
                            : 'No deadlines to send'
                          : undefined
                    }
                    onClick={() => void handleSendZaloGroup()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    {sendingGroup ? <SpinnerIcon size={14} /> : <SendIcon size={14} />}
                    <span>
                      {sendingGroup
                        ? isVi
                          ? 'Đang gửi vào Nhóm...'
                          : 'Sending to Group...'
                        : isVi
                          ? 'Gửi vào Nhóm Zalo ngay'
                          : 'Send to Zalo Group Now'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setGroupEditMode((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110"
                    style={{
                      background: groupEditMode ? 'var(--accent-soft)' : 'var(--bg-raised)',
                      borderColor: groupEditMode ? 'var(--accent)' : 'var(--line-strong)',
                      color: groupEditMode ? 'var(--accent)' : 'var(--fg)',
                    }}
                  >
                    {groupEditMode ? <EyeIcon size={14} /> : <EditIcon size={14} />}
                    <span>
                      {groupEditMode
                        ? isVi
                          ? 'Xem trước @tag'
                          : 'Preview @tags'
                        : defaultGroupText
                          ? isVi
                            ? 'Sửa tin nhắn'
                            : 'Edit Message'
                          : isVi
                            ? 'Soạn tin nhắn'
                            : 'Compose Message'}
                    </span>
                  </button>

                  {isGroupEdited && (
                    <button
                      type="button"
                      onClick={() => setGroupMessageDraft(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110"
                      style={{
                        background: 'rgba(245,158,11,0.1)',
                        borderColor: 'var(--amber)',
                        color: 'var(--amber)',
                      }}
                    >
                      <ResetIcon size={14} />
                      <span>{isVi ? 'Khôi phục mẫu gốc' : 'Restore Default'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!hasGroupMessage}
                    onClick={() => void handleCopyGroupMessage()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: copiedKey === '__group__' ? 'var(--green)' : 'var(--line-strong)',
                      color: copiedKey === '__group__' ? 'var(--green)' : 'var(--fg)',
                    }}
                  >
                    {copiedKey === '__group__' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                    <span>
                      {copiedKey === '__group__'
                        ? isVi
                          ? 'Đã copy!'
                          : 'Copied!'
                        : isVi
                          ? 'Copy tin nhắn Nhóm'
                          : 'Copy Group Text'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={refreshingPreview}
                    onClick={() => void loadAll(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                  >
                    <RefreshIcon size={14} spinning={refreshingPreview} />
                    <span>
                      {refreshingPreview
                        ? isVi
                          ? 'Đang tải...'
                          : 'Reloading...'
                        : isVi
                          ? 'Tải lại dữ liệu'
                          : 'Reload Data'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Mention Coverage Badges + Group Readiness Hint */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border"
                    style={{
                      background: taggedCount > 0 ? 'rgba(37, 99, 235, 0.14)' : 'var(--bg-raised)',
                      borderColor: taggedCount > 0 ? 'rgba(37, 99, 235, 0.35)' : 'var(--line)',
                      color:
                        taggedCount > 0
                          ? 'color-mix(in srgb, #3b82f6 55%, var(--fg))'
                          : 'var(--fg-faint)',
                    }}
                  >
                    <span>
                      {isGroupEdited
                        ? isVi
                          ? `@tag thật: ${taggedCount} (đang tùy chỉnh)`
                          : `Live @mentions: ${taggedCount} (custom)`
                        : isVi
                          ? `@tag thật: ${taggedCount}/${totalMembers} thành viên`
                          : `Live @mentions: ${taggedCount}/${totalMembers}`}
                    </span>
                  </span>

                  {untaggedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSubView('zalo-ids')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border cursor-pointer transition hover:brightness-110"
                      style={{
                        background: 'rgba(245,158,11,0.1)',
                        borderColor: 'var(--amber)',
                        color: 'var(--amber)',
                      }}
                    >
                      <span>
                        {isVi
                          ? `Chưa có Zalo ID: ${untaggedCount} (Bấm để gắn →)`
                          : `Missing Zalo ID: ${untaggedCount} (Configure →)`}
                      </span>
                    </button>
                  )}
                </div>

                {!savedGroupReady && (
                  <button
                    type="button"
                    onClick={() => setSubView('zalo-ids')}
                    className="text-[11px] font-mono underline bg-transparent border-0 p-0 cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    {isVi
                      ? 'Chưa bật Nhóm Zalo — Mở cài đặt Group ID →'
                      : 'Zalo Group not enabled — Configure Group ID →'}
                  </button>
                )}
              </div>

              {/* Simulated Zalo Chat Bubble */}
              {!showGroupBubble ? (
                <div
                  className="rounded-2xl border p-8 text-center space-y-1.5"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Không có deadline nào cần gửi vào Nhóm' : 'No deadlines queued for Group'}
                  </div>
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Toàn đội hiện không có nhiệm vụ quá hạn hay sắp đến hạn trong ngưỡng cấu hình.'
                      : 'No team members have overdue or upcoming deadlines within the configured threshold.'}
                  </p>
                </div>
              ) : (
                <div
                  className="rounded-2xl border p-4 sm:p-5"
                  style={{
                    background: 'var(--bg-sunken)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <div className="flex items-start gap-3 max-w-3xl">
                    {/* Bot Avatar */}
                    <div
                      className="w-9 h-9 rounded-2xl border flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        background: 'var(--accent-fill)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--on-accent)',
                        boxShadow: 'var(--shadow-1)',
                      }}
                    >
                      <TeamBotIllust size={18} />
                    </div>

                    {/* Chat Bubble Body */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                            F3DN #25152 Bot
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            BOT
                          </span>
                          <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                            {groupEditMode
                              ? isVi
                                ? 'Đang chỉnh sửa tin nhắn Nhóm Zalo'
                                : 'Editing Zalo Group message'
                              : isVi
                                ? 'Xem trước tin nhắn Nhóm Zalo'
                                : 'Zalo Group Preview'}
                          </span>
                          {isGroupEdited && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                              style={{
                                background: 'rgba(245,158,11,0.12)',
                                borderColor: 'var(--amber)',
                                color: 'var(--amber)',
                              }}
                            >
                              {isVi ? 'Đã chỉnh sửa' : 'Edited'}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                          {effectiveGroupText.length}/{MAX_CUSTOM_MESSAGE_LEN}
                        </span>
                      </div>

                      {groupEditMode ? (
                        <div className="space-y-2">
                          <textarea
                            value={effectiveGroupText}
                            onChange={(e) => setGroupMessageDraft(e.target.value)}
                            maxLength={MAX_CUSTOM_MESSAGE_LEN}
                            rows={14}
                            placeholder={
                              isVi
                                ? 'Nhập nội dung tin nhắn gửi vào Nhóm Zalo (gõ @Họ Tên để tự động tag xanh)...'
                                : 'Edit Zalo Group message (type @Full Name to auto-tag)...'
                            }
                            className="w-full rounded-2xl rounded-tl-sm border px-4 py-3 text-[13px] leading-relaxed font-sans resize-y focus:outline-none"
                            style={{
                              background: 'var(--bg-raised)',
                              borderColor: 'var(--accent)',
                              color: 'var(--fg)',
                              boxShadow: 'var(--shadow-1)',
                            }}
                            data-lenis-prevent
                            data-lenis-prevent-wheel
                            data-lenis-prevent-touch
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-mono">
                            <span style={{ color: 'var(--fg-muted)' }}>
                              {isVi
                                ? `Tự động phát hiện ${liveGroupMentions.length} @tag thật khi gửi (giữ đúng @Họ Tên thành viên).`
                                : `Auto-detecting ${liveGroupMentions.length} live @mentions on send (keep exact @Display Name).`}
                            </span>
                            <span
                              style={{
                                color:
                                  effectiveGroupText.length >= MAX_CUSTOM_MESSAGE_LEN
                                    ? 'var(--danger)'
                                    : 'var(--fg-faint)',
                              }}
                            >
                              {effectiveGroupText.length}/{MAX_CUSTOM_MESSAGE_LEN}{' '}
                              {isVi ? 'ký tự' : 'chars'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="rounded-2xl rounded-tl-sm border px-4 py-3.5 max-h-[380px] overflow-y-auto"
                          style={{
                            background: 'var(--bg-raised)',
                            borderColor: isGroupEdited ? 'var(--amber)' : 'var(--line-strong)',
                            boxShadow: 'var(--shadow-1)',
                          }}
                          data-lenis-prevent
                          data-lenis-prevent-wheel
                          data-lenis-prevent-touch
                        >
                          <div
                            className="text-[13px] leading-relaxed whitespace-pre-wrap break-words font-sans"
                            style={{ color: 'var(--fg)' }}
                          >
                            {renderGroupMessageWithMentions(
                              effectiveGroupText,
                              liveGroupMentions,
                              allMentionCandidates,
                              isVi
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* BLOCK 2: INDIVIDUAL MEMBER CARDS */}
            <section
              className="rounded-3xl border p-5 sm:p-6 space-y-4"
              style={{
                background: 'var(--bg-glass)',
                borderColor: 'var(--line-strong)',
                boxShadow: 'var(--shadow-1)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                    {isVi
                      ? `Gửi riêng từng thành viên (${totalMembers})`
                      : `Individual Member Reminders (${totalMembers})`}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Gửi Gmail cá nhân hóa, nhắn Zalo riêng hoặc mở xem trước bong bóng tin nhắn cho từng thành viên.'
                      : 'Send personalized Gmail, direct Zalo DMs, or inspect each member’s individual chat bubble.'}
                  </p>
                </div>
                {config?.zaloDmEnabled === false && (
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-mono border"
                    style={{
                      background: 'rgba(245,158,11,0.1)',
                      borderColor: 'var(--amber)',
                      color: 'var(--amber)',
                    }}
                  >
                    {isVi ? 'Inbox Zalo riêng đang TẮT' : 'Direct Zalo DMs OFF'}
                  </span>
                )}
              </div>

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
                  className="space-y-3 max-h-[640px] overflow-y-auto pr-1"
                  data-lenis-prevent
                  data-lenis-prevent-wheel
                  data-lenis-prevent-touch
                >
                  {preview.digests.map((digest) => {
                    const isExpanded = expandedMemberId === digest.member.id;
                    const sendingGmail = sendingMemberKey === `${digest.member.id}:gmail`;
                    const sendingZalo = sendingMemberKey === `${digest.member.id}:zalo`;
                    const hasPersonalZalo = hasValidPersonalZaloId(digest.member.zaloUserId);
                    const isCopied = copiedKey === digest.member.id;
                    const initials = getMemberInitials(digest.member.displayName);

                    return (
                      <div
                        key={digest.member.id}
                        className="rounded-2xl border overflow-hidden transition"
                        style={{
                          background: 'var(--bg-raised)',
                          borderColor: isExpanded ? 'var(--accent)' : 'var(--line-strong)',
                        }}
                      >
                        <div className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
                          {/* Left: Avatar + Identity + Pills */}
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {/* Monogram Avatar */}
                            <div
                              className="w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 font-mono text-xs font-bold tracking-tight"
                              style={{
                                background:
                                  digest.summary.overdue > 0
                                    ? 'rgba(239,68,68,0.12)'
                                    : digest.summary.today > 0
                                      ? 'rgba(245,158,11,0.12)'
                                      : 'var(--accent-soft)',
                                borderColor:
                                  digest.summary.overdue > 0
                                    ? 'var(--danger)'
                                    : digest.summary.today > 0
                                      ? 'var(--amber)'
                                      : 'var(--accent)',
                                color:
                                  digest.summary.overdue > 0
                                    ? 'var(--danger)'
                                    : digest.summary.today > 0
                                      ? 'var(--amber)'
                                      : 'var(--accent)',
                              }}
                            >
                              {initials}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              {/* Name + Dept/Class + Zalo status */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold truncate" style={{ color: 'var(--fg)' }}>
                                  {digest.member.displayName}
                                </span>

                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                                  style={{
                                    background:
                                      digest.member.department === 'tech'
                                        ? 'var(--accent-soft)'
                                        : 'var(--bg-glass)',
                                    borderColor: 'var(--line)',
                                    color:
                                      digest.member.department === 'tech'
                                        ? 'var(--accent)'
                                        : 'var(--fg-muted)',
                                  }}
                                >
                                  {digest.member.department === 'tech' ? 'Tech' : 'Non-Tech'}
                                  {digest.member.className ? ` · ${digest.member.className}` : ''}
                                </span>

                                {hasPersonalZalo ? (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                                    style={{
                                      background: 'rgba(37, 99, 235, 0.14)',
                                      borderColor: 'rgba(59, 130, 246, 0.34)',
                                      color: 'color-mix(in srgb, #3b82f6 55%, var(--fg))',
                                    }}
                                  >
                                    @Zalo ✓
                                  </span>
                                ) : (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-mono border"
                                    style={{
                                      background: 'var(--bg-glass)',
                                      borderColor: 'var(--line)',
                                      color: 'var(--fg-faint)',
                                    }}
                                  >
                                    {isVi ? 'Chưa gắn Zalo ID' : 'No Zalo ID'}
                                  </span>
                                )}
                              </div>

                              {/* Sharp Urgency Pills + Sent Today Flags */}
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                                {digest.summary.overdue > 0 && (
                                  <span
                                    className="px-2 py-0.5 rounded-full font-bold border"
                                    style={{
                                      background: 'rgba(239,68,68,0.12)',
                                      borderColor: 'rgba(239,68,68,0.32)',
                                      color: 'var(--danger)',
                                    }}
                                  >
                                    {isVi
                                      ? `Quá hạn ${digest.summary.overdue}`
                                      : `Overdue ${digest.summary.overdue}`}
                                  </span>
                                )}
                                {digest.summary.today > 0 && (
                                  <span
                                    className="px-2 py-0.5 rounded-full font-bold border"
                                    style={{
                                      background: 'rgba(245,158,11,0.12)',
                                      borderColor: 'rgba(245,158,11,0.32)',
                                      color: 'var(--amber)',
                                    }}
                                  >
                                    {isVi
                                      ? `Hôm nay ${digest.summary.today}`
                                      : `Today ${digest.summary.today}`}
                                  </span>
                                )}
                                {digest.summary.upcoming > 0 && (
                                  <span
                                    className="px-2 py-0.5 rounded-full font-bold border"
                                    style={{
                                      background: 'var(--accent-soft)',
                                      borderColor: 'var(--line-strong)',
                                      color: 'var(--accent)',
                                    }}
                                  >
                                    {isVi
                                      ? `Sắp đến hạn ${digest.summary.upcoming}`
                                      : `Upcoming ${digest.summary.upcoming}`}
                                  </span>
                                )}
                                {digest.alreadySentToday.gmail && (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                                    style={{ background: 'rgba(34,197,94,0.12)', color: 'var(--green)' }}
                                  >
                                    {isVi ? 'Gmail ✓ hôm nay' : 'Gmail ✓ today'}
                                  </span>
                                )}
                                {digest.alreadySentToday.zalo && (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                                    style={{ background: 'rgba(34,197,94,0.12)', color: 'var(--green)' }}
                                  >
                                    {isVi ? 'Zalo ✓ hôm nay' : 'Zalo ✓ today'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Compact Action Toolbar */}
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedMemberId(isExpanded ? null : digest.member.id)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110"
                              style={{
                                background: isExpanded ? 'var(--accent-soft)' : 'var(--bg-glass)',
                                borderColor: isExpanded ? 'var(--accent)' : 'var(--line-strong)',
                                color: isExpanded ? 'var(--accent)' : 'var(--fg-muted)',
                              }}
                            >
                              <BubbleIcon size={13} />
                              <span>
                                {isExpanded
                                  ? isVi
                                    ? 'Ẩn tin nhắn'
                                    : 'Hide'
                                  : isVi
                                    ? `Xem (${digest.summary.total})`
                                    : `Preview (${digest.summary.total})`}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={sendingGmail}
                              onClick={() => void handleSendSingleMember(digest, 'gmail')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                              style={{
                                background: 'var(--bg-glass)',
                                borderColor: 'var(--line-strong)',
                                color: 'var(--fg)',
                              }}
                            >
                              {sendingGmail ? <SpinnerIcon size={13} /> : <MailIcon size={13} />}
                              <span>
                                {sendingGmail
                                  ? isVi
                                    ? 'Đang gửi...'
                                    : 'Sending...'
                                  : isVi
                                    ? 'Gửi Gmail'
                                    : 'Gmail'}
                              </span>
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
                              style={{
                                background: 'var(--bg-glass)',
                                borderColor: 'var(--line-strong)',
                                color: 'var(--fg)',
                              }}
                            >
                              {sendingZalo ? <SpinnerIcon size={13} /> : <SendIcon size={13} />}
                              <span>
                                {sendingZalo
                                  ? isVi
                                    ? 'Đang gửi...'
                                    : 'Sending...'
                                  : isVi
                                    ? 'Gửi Zalo'
                                    : 'Zalo'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCopyZaloMessage(digest)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
                              style={{
                                background: isCopied ? 'var(--green)' : 'var(--accent-fill)',
                                color: isCopied ? 'var(--fg-inverse)' : 'var(--on-accent)',
                              }}
                            >
                              {isCopied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                              <span>{isCopied ? (isVi ? 'Đã copy' : 'Copied') : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        {/* Expanded: Task Breakdown + Individual Zalo Chat Bubble */}
                        {isExpanded && (
                          <div
                            className="px-4 pb-4 pt-3.5 border-t grid grid-cols-1 xl:grid-cols-2 gap-4"
                            style={{ borderColor: 'var(--line)', background: 'var(--bg-sunken)' }}
                          >
                            {/* Left column: Task List */}
                            <div className="space-y-2">
                              <div
                                className="text-[10px] font-mono uppercase tracking-wider font-bold"
                                style={{ color: 'var(--fg-faint)' }}
                              >
                                {isVi
                                  ? `Danh sách nhiệm vụ (${digest.items.length})`
                                  : `Task Breakdown (${digest.items.length})`}
                              </div>
                              <div className="space-y-2">
                                {digest.items.map((item) => (
                                  <div
                                    key={`${item.source}_${item.id}`}
                                    className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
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
                            </div>

                            {/* Right column: Individual Zalo Chat Bubble */}
                            {(() => {
                              const rawMemberDraft = memberDrafts[digest.member.id];
                              const isMemberEdited =
                                rawMemberDraft !== undefined && rawMemberDraft !== digest.messageText;
                              const effectiveMemberText =
                                rawMemberDraft !== undefined ? rawMemberDraft : digest.messageText;
                              const isEditingMember = editingMemberId === digest.member.id;

                              return (
                                <div className="space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className="text-[10px] font-mono uppercase tracking-wider font-bold"
                                        style={{ color: 'var(--fg-faint)' }}
                                      >
                                        {isVi ? 'Bong bóng tin nhắn Zalo riêng' : 'Direct Zalo Message Bubble'}
                                      </span>
                                      {isMemberEdited && (
                                        <span
                                          className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold border"
                                          style={{
                                            background: 'rgba(245,158,11,0.12)',
                                            borderColor: 'var(--amber)',
                                            color: 'var(--amber)',
                                          }}
                                        >
                                          {isVi ? 'Đã sửa' : 'Edited'}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingMemberId(isEditingMember ? null : digest.member.id)
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110"
                                        style={{
                                          background: isEditingMember
                                            ? 'var(--accent-soft)'
                                            : 'var(--bg-raised)',
                                          borderColor: isEditingMember
                                            ? 'var(--accent)'
                                            : 'var(--line-strong)',
                                          color: isEditingMember ? 'var(--accent)' : 'var(--fg)',
                                        }}
                                      >
                                        {isEditingMember ? <EyeIcon size={12} /> : <EditIcon size={12} />}
                                        <span>
                                          {isEditingMember
                                            ? isVi
                                              ? 'Xem trước'
                                              : 'Preview'
                                            : isVi
                                              ? 'Sửa tin nhắn'
                                              : 'Edit'}
                                        </span>
                                      </button>
                                      {isMemberEdited && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setMemberDrafts((prev) => {
                                              const next = { ...prev };
                                              delete next[digest.member.id];
                                              return next;
                                            })
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110"
                                          style={{
                                            background: 'rgba(245,158,11,0.1)',
                                            borderColor: 'var(--amber)',
                                            color: 'var(--amber)',
                                          }}
                                        >
                                          <ResetIcon size={12} />
                                          <span>{isVi ? 'Khôi phục' : 'Reset'}</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-start gap-2.5">
                                    <div
                                      className="w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5"
                                      style={{
                                        background: 'var(--accent-fill)',
                                        borderColor: 'var(--line-strong)',
                                        color: 'var(--on-accent)',
                                      }}
                                    >
                                      <TeamBotIllust size={14} />
                                    </div>
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <div className="flex items-center justify-between gap-1.5 px-0.5">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[11px] font-bold" style={{ color: 'var(--fg)' }}>
                                            F3DN #25152 Bot
                                          </span>
                                          <span className="text-[10px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                            → {digest.member.displayName}
                                          </span>
                                        </div>
                                        <span className="text-[10px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                                          {effectiveMemberText.length}/{MAX_CUSTOM_MESSAGE_LEN}
                                        </span>
                                      </div>
                                      {isEditingMember ? (
                                        <textarea
                                          value={effectiveMemberText}
                                          onChange={(e) =>
                                            setMemberDrafts((prev) => ({
                                              ...prev,
                                              [digest.member.id]: e.target.value,
                                            }))
                                          }
                                          maxLength={MAX_CUSTOM_MESSAGE_LEN}
                                          rows={10}
                                          className="w-full rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs leading-relaxed font-sans resize-y focus:outline-none"
                                          style={{
                                            background: 'var(--bg-raised)',
                                            borderColor: 'var(--accent)',
                                            color: 'var(--fg)',
                                          }}
                                          data-lenis-prevent
                                          data-lenis-prevent-wheel
                                          data-lenis-prevent-touch
                                        />
                                      ) : (
                                        <div
                                          className="rounded-2xl rounded-tl-sm border px-3.5 py-3 text-xs leading-relaxed whitespace-pre-wrap break-words max-h-[320px] overflow-y-auto"
                                          style={{
                                            background: 'var(--bg-raised)',
                                            borderColor: isMemberEdited
                                              ? 'var(--amber)'
                                              : 'var(--line-strong)',
                                            color: 'var(--fg)',
                                          }}
                                          data-lenis-prevent
                                          data-lenis-prevent-wheel
                                          data-lenis-prevent-touch
                                        >
                                          {effectiveMemberText}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {/* SUB-VIEW: DIRECT ZALO MESSENGER & DIRECTORY ID PICKER */}
      {subView === 'zalo-direct' && (() => {
        const webhookConfigured = Boolean(
          config?.zaloMode === 'webhook' && config?.zaloWebhookUrl?.trim()
        );
        const normalizedSavedGroupTarget = normalizeGroupTargetId(config?.zaloGroupId || '');
        const normalizedDirectGroupTarget = directIsGroup
          ? normalizeGroupTargetId(directTargetId)
          : '';
        const matchedSavedGroup = normalizedSavedGroupTarget
          ? zaloGroups.find(
              (g) => normalizeGroupTargetId(g.groupId) === normalizedSavedGroupTarget
            )
          : undefined;

        return (
          <div className="space-y-4">
            {!webhookConfigured && (
              <div
                className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{
                  background: 'rgba(245,158,11,0.1)',
                  borderColor: 'var(--amber)',
                  color: 'var(--amber)',
                }}
              >
                <span>
                  {isVi
                    ? 'Chức năng lấy danh bạ & nhắn Zalo trực tiếp yêu cầu bật chế độ Zalo Webhook và nhập Webhook URL.'
                    : 'Zalo directory & direct messaging requires Zalo Webhook mode and a configured Webhook URL.'}
                </span>
                <button
                  type="button"
                  onClick={() => setSubView('config')}
                  className="px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer"
                  style={{
                    background: 'var(--bg-raised)',
                    borderColor: 'var(--amber)',
                    color: 'var(--amber)',
                  }}
                >
                  {isVi ? 'Mở Cấu hình Bot →' : 'Open Bot Settings →'}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
              {/* COLUMN 1: ZALO DIRECTORY & ID PICKER */}
              <section
                className="rounded-3xl border p-5 sm:p-6 space-y-4"
                style={{
                  background: 'var(--bg-glass)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-1)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border"
                        style={{
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        ZALO DIRECTORY
                      </span>
                      {directoryLoaded && (
                        <span className="text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                          {zaloGroups.length} {isVi ? 'nhóm' : 'groups'} · {zaloFriends.length}{' '}
                          {isVi ? 'bạn bè' : 'friends'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Danh bạ Zalo & Lấy ID trực tiếp' : 'Zalo Directory & Live ID Lookup'}
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                      {isVi
                        ? 'Lấy danh sách Nhóm & Bạn bè từ Zalo Bridge để copy ID, chọn nhắn nhanh hoặc gán cho thành viên FTC.'
                        : 'Fetch Groups & Friends directly from Zalo Bridge to copy IDs, message, or map FTC members.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={loadingDirectory || !webhookConfigured}
                    onClick={() => void handleLoadZaloDirectory()}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    {loadingDirectory ? <SpinnerIcon size={14} /> : <RefreshIcon size={14} />}
                    <span>
                      {loadingDirectory
                        ? isVi
                          ? 'Đang tải danh bạ...'
                          : 'Loading directory...'
                        : isVi
                          ? 'Tải danh sách Bạn bè & Nhóm Zalo'
                          : 'Load Zalo Friends & Groups'}
                    </span>
                  </button>
                </div>

                {directoryError && (
                  <div
                    className="rounded-2xl border px-3.5 py-2.5 text-xs"
                    style={{
                      background: 'rgba(239,68,68,0.1)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    {directoryError}
                  </div>
                )}

                {/* Search + Segmented Groups / Friends toggle */}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    placeholder={
                      isVi ? 'Tìm nhanh theo tên hoặc ID...' : 'Search by name or ID...'
                    }
                    className="flex-1 rounded-xl border px-3 py-2 text-xs"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                  />
                  <div
                    className="inline-flex rounded-xl border p-1 shrink-0"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    {(
                      [
                        {
                          id: 'groups',
                          label: isVi
                            ? `Nhóm Zalo (${zaloGroups.length})`
                            : `Groups (${zaloGroups.length})`,
                        },
                        {
                          id: 'friends',
                          label: isVi
                            ? `Bạn bè (${zaloFriends.length})`
                            : `Friends (${zaloFriends.length})`,
                        },
                      ] as const
                    ).map((t) => {
                      const active = directoryTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setDirectoryTab(t.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer transition"
                          style={{
                            background: active ? 'var(--accent-soft)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--fg-muted)',
                          }}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto-match FTC members strip when on Friends tab */}
                {directoryTab === 'friends' && zaloFriends.length > 0 && (
                  <div
                    className="rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                  >
                    <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {isVi
                        ? `Đã gắn Zalo ID cá nhân: ${membersWithPersonalZalo.length}/${members.length} thành viên FTC`
                        : `Mapped personal Zalo IDs: ${membersWithPersonalZalo.length}/${members.length} FTC members`}
                    </div>
                    <button
                      type="button"
                      disabled={autoMatchingIds}
                      onClick={() => void handleAutoMatchFriendsToMembers()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                      style={{
                        background: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }}
                    >
                      {autoMatchingIds && <SpinnerIcon size={12} />}
                      <span>
                        {autoMatchingIds
                          ? isVi
                            ? 'Đang tự khớp...'
                            : 'Matching...'
                          : isVi
                            ? `Tự khớp ID theo tên cho ${members.length} thành viên FTC`
                            : `Auto-match IDs for ${members.length} FTC members`}
                      </span>
                    </button>
                  </div>
                )}

                {/* Directory List */}
                {!directoryLoaded && !loadingDirectory ? (
                  <div
                    className="rounded-2xl border p-8 text-center space-y-2"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                  >
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Chưa tải danh bạ Zalo' : 'Zalo directory not loaded yet'}
                    </div>
                    <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                      {isVi
                        ? 'Bấm nút "Tải danh sách Bạn bè & Nhóm Zalo" ở trên để lấy danh sách nhóm và bạn bè trực tiếp từ Zalo Bridge.'
                        : 'Click "Load Zalo Friends & Groups" above to fetch live contacts and groups from Zalo Bridge.'}
                    </p>
                  </div>
                ) : directoryTab === 'groups' ? (
                  filteredZaloGroups.length === 0 ? (
                    <div
                      className="rounded-2xl border p-6 text-center text-xs"
                      style={{
                        background: 'var(--bg-raised)',
                        borderColor: 'var(--line)',
                        color: 'var(--fg-muted)',
                      }}
                    >
                      {isVi ? 'Không tìm thấy nhóm Zalo phù hợp.' : 'No matching Zalo groups.'}
                    </div>
                  ) : (
                    <div
                      className="space-y-2 max-h-[460px] overflow-y-auto pr-1"
                      data-lenis-prevent
                      data-lenis-prevent-wheel
                      data-lenis-prevent-touch
                    >
                      {filteredZaloGroups.map((g) => {
                        const groupTarget = normalizeGroupTargetId(g.groupId);
                        const isSelected =
                          Boolean(groupTarget) &&
                          normalizedDirectGroupTarget.toLowerCase() === groupTarget.toLowerCase();
                        const isSharedGroup =
                          Boolean(normalizedSavedGroupTarget) &&
                          normalizedSavedGroupTarget === groupTarget;
                        const copyIdKey = `dir-g-${groupTarget || g.groupId}`;

                        return (
                          <div
                            key={groupTarget || g.groupId}
                            className="rounded-2xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition"
                            style={{
                              background: isSelected ? 'var(--accent-soft)' : 'var(--bg-raised)',
                              borderColor: isSelected ? 'var(--accent)' : 'var(--line)',
                            }}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold truncate" style={{ color: 'var(--fg)' }}>
                                  {g.name}
                                </span>
                                {isSharedGroup && (
                                  <span
                                    className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold border"
                                    style={{
                                      background: 'rgba(34,197,94,0.12)',
                                      borderColor: 'var(--green)',
                                      color: 'var(--green)',
                                    }}
                                  >
                                    {isVi ? 'NHÓM CHUNG' : 'SHARED GROUP'}
                                  </span>
                                )}
                              </div>
                              <div
                                className="text-[11px] font-mono truncate"
                                style={{ color: 'var(--fg-faint)' }}
                              >
                                {groupTarget}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSelectDirectTarget(groupTarget, g.name)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border-0 cursor-pointer transition hover:brightness-110"
                                style={{
                                  background: 'var(--accent-fill)',
                                  color: 'var(--on-accent)',
                                }}
                              >
                                <SendIcon size={12} />
                                <span>{isVi ? 'Chọn nhắn' : 'Message'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleCopyRawId(groupTarget, copyIdKey, g.name)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110"
                                style={{
                                  background: 'var(--bg-glass)',
                                  borderColor:
                                    copiedKey === copyIdKey ? 'var(--green)' : 'var(--line-strong)',
                                  color: copiedKey === copyIdKey ? 'var(--green)' : 'var(--fg)',
                                }}
                              >
                                {copiedKey === copyIdKey ? (
                                  <CheckIcon size={12} />
                                ) : (
                                  <CopyIcon size={12} />
                                )}
                                <span>
                                  {copiedKey === copyIdKey
                                    ? isVi
                                      ? 'Đã copy'
                                      : 'Copied'
                                    : 'Copy ID'}
                                </span>
                              </button>

                              <button
                                type="button"
                                disabled={savingQuickAssign || isSharedGroup}
                                onClick={() => void handleSetAsSharedGroup(g)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
                                style={{
                                  background: 'var(--bg-glass)',
                                  borderColor: 'var(--line-strong)',
                                  color: 'var(--fg-muted)',
                                }}
                              >
                                {isSharedGroup
                                  ? isVi
                                    ? 'Đang là Nhóm chung'
                                    : 'Active Group'
                                  : isVi
                                    ? 'Đặt làm Nhóm chung'
                                    : 'Set Shared Group'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : filteredZaloFriends.length === 0 ? (
                  <div
                    className="rounded-2xl border p-6 text-center text-xs"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: 'var(--line)',
                      color: 'var(--fg-muted)',
                    }}
                  >
                    {isVi ? 'Không tìm thấy bạn bè Zalo phù hợp.' : 'No matching Zalo friends.'}
                  </div>
                ) : (
                  <div
                    className="space-y-2 max-h-[460px] overflow-y-auto pr-1"
                    data-lenis-prevent
                    data-lenis-prevent-wheel
                    data-lenis-prevent-touch
                  >
                    {filteredZaloFriends.map((f) => {
                      const isSelected = directTargetId.trim() === f.userId;
                      const mappedMember = memberByZaloUid.get(f.userId);
                      const copyIdKey = `dir-f-${f.userId}`;
                      const isAssigning = assigningFriendId === f.userId;

                      return (
                        <div
                          key={f.userId}
                          className="rounded-2xl border p-3 space-y-2 transition"
                          style={{
                            background: isSelected ? 'var(--accent-soft)' : 'var(--bg-raised)',
                            borderColor: isSelected ? 'var(--accent)' : 'var(--line)',
                          }}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold truncate" style={{ color: 'var(--fg)' }}>
                                  {f.name}
                                </span>
                                {mappedMember && (
                                  <span
                                    className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold border"
                                    style={{
                                      background: 'rgba(34,197,94,0.12)',
                                      borderColor: 'var(--green)',
                                      color: 'var(--green)',
                                    }}
                                  >
                                    FTC: {mappedMember.displayName}
                                  </span>
                                )}
                              </div>
                              <div
                                className="text-[11px] font-mono truncate"
                                style={{ color: 'var(--fg-faint)' }}
                              >
                                {f.userId}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSelectDirectTarget(f.userId, f.name)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border-0 cursor-pointer transition hover:brightness-110"
                                style={{
                                  background: 'var(--accent-fill)',
                                  color: 'var(--on-accent)',
                                }}
                              >
                                <SendIcon size={12} />
                                <span>{isVi ? 'Chọn nhắn' : 'Message'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleCopyRawId(f.userId, copyIdKey, f.name)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110"
                                style={{
                                  background: 'var(--bg-glass)',
                                  borderColor:
                                    copiedKey === copyIdKey ? 'var(--green)' : 'var(--line-strong)',
                                  color: copiedKey === copyIdKey ? 'var(--green)' : 'var(--fg)',
                                }}
                              >
                                {copiedKey === copyIdKey ? (
                                  <CheckIcon size={12} />
                                ) : (
                                  <CopyIcon size={12} />
                                )}
                                <span>
                                  {copiedKey === copyIdKey
                                    ? isVi
                                      ? 'Đã copy'
                                      : 'Copied'
                                    : 'Copy ID'}
                                </span>
                              </button>

                              {directIsGroup && (
                                <button
                                  type="button"
                                  onClick={() => handleInsertDirectTag(f.name)}
                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110"
                                  style={{
                                    background: 'rgba(37, 99, 235, 0.14)',
                                    borderColor: 'rgba(59, 130, 246, 0.4)',
                                    color: 'color-mix(in srgb, #3b82f6 55%, var(--fg))',
                                  }}
                                  title={
                                    isVi
                                      ? `Chèn @${f.name} vào tin nhắn Nhóm`
                                      : `Insert @${f.name} into Group message`
                                  }
                                >
                                  @Tag
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setAssigningFriendId(isAssigning ? null : f.userId)
                                }
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition hover:brightness-110"
                                style={{
                                  background: isAssigning ? 'var(--accent-soft)' : 'var(--bg-glass)',
                                  borderColor: isAssigning ? 'var(--accent)' : 'var(--line-strong)',
                                  color: isAssigning ? 'var(--accent)' : 'var(--fg-muted)',
                                }}
                              >
                                {isVi ? 'Gán cho thành viên...' : 'Assign member...'}
                              </button>
                            </div>
                          </div>

                          {isAssigning && (
                            <div
                              className="pt-2 border-t flex flex-wrap items-center gap-2"
                              style={{ borderColor: 'var(--line)' }}
                            >
                              <select
                                defaultValue={mappedMember?.id || ''}
                                disabled={savingQuickAssign}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    void handleAssignFriendToMember(f, e.target.value);
                                  }
                                }}
                                className="flex-1 min-w-[200px] rounded-lg border px-2.5 py-1.5 text-xs"
                                style={{
                                  background: 'var(--bg-glass)',
                                  borderColor: 'var(--accent)',
                                  color: 'var(--fg)',
                                }}
                              >
                                <option value="">
                                  {isVi
                                    ? '-- Chọn thành viên FTC để gán ID này --'
                                    : '-- Select FTC member to assign this ID --'}
                                </option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.displayName} ({m.className || m.department})
                                    {hasValidPersonalZaloId(m.zaloUserId) ? ' ✓' : ''}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setAssigningFriendId(null)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer"
                                style={{
                                  background: 'transparent',
                                  borderColor: 'var(--line)',
                                  color: 'var(--fg-muted)',
                                }}
                              >
                                {isVi ? 'Đóng' : 'Close'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* COLUMN 2: DIRECT ZALO MESSAGE COMPOSER */}
              <section
                className="rounded-3xl border p-5 sm:p-6 space-y-4"
                style={{
                  background: 'var(--bg-glass)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-1)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border"
                        style={{
                          background: directIsGroup
                            ? 'rgba(37, 99, 235, 0.14)'
                            : 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        {directTargetId.trim()
                          ? directIsGroup
                            ? isVi
                              ? 'GỬI VÀO NHÓM ZALO'
                              : 'ZALO GROUP'
                            : isVi
                              ? 'NHẮN CÁ NHÂN (DM)'
                              : 'DIRECT MESSAGE'
                          : 'DIRECT ZALO'}
                      </span>
                      {directIsGroup && (
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                          style={{
                            background:
                              liveDirectMentions.length > 0
                                ? 'rgba(37, 99, 235, 0.14)'
                                : 'var(--bg-raised)',
                            borderColor:
                              liveDirectMentions.length > 0
                                ? 'rgba(59, 130, 246, 0.4)'
                                : 'var(--line)',
                            color:
                              liveDirectMentions.length > 0
                                ? 'color-mix(in srgb, #3b82f6 55%, var(--fg))'
                                : 'var(--fg-faint)',
                          }}
                        >
                          {isVi
                            ? `@tag thật: ${liveDirectMentions.length}`
                            : `Live @mentions: ${liveDirectMentions.length}`}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? 'Soạn & Gửi tin nhắn Zalo trực tiếp' : 'Compose & Send Direct Zalo'}
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                      {isVi
                        ? 'Chọn người nhận hoặc Nhóm ở cột bên trái (hoặc dán ID trực tiếp), soạn nội dung và gửi ngay.'
                        : 'Pick a recipient or Group on the left (or paste an ID), compose your message, and send.'}
                    </p>
                  </div>

                  {normalizedSavedGroupTarget && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectDirectTarget(
                          normalizedSavedGroupTarget,
                          matchedSavedGroup?.name || (isVi ? 'Nhóm Zalo F3DN' : 'F3DN Zalo Group')
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition hover:brightness-110 shrink-0"
                      style={{
                        background: 'var(--bg-raised)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--accent)',
                      }}
                    >
                      {isVi ? 'Chọn Nhóm chung' : 'Pick Shared Group'}
                    </button>
                  )}
                </div>

                {/* Recipient Inputs */}
                <div
                  className="rounded-2xl border p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <label className="space-y-1">
                    <span
                      className="block text-[11px] font-semibold"
                      style={{ color: 'var(--fg-muted)' }}
                    >
                      {isVi ? 'Zalo User ID hoặc group:<id>' : 'Zalo User ID or group:<id>'}
                    </span>
                    <input
                      type="text"
                      value={directTargetId}
                      onChange={(e) => setDirectTargetId(e.target.value)}
                      placeholder={
                        isVi
                          ? 'VD: 1234567890 hoặc group:6977...'
                          : 'e.g. 1234567890 or group:6977...'
                      }
                      className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                      style={{
                        background: 'var(--bg-glass)',
                        borderColor: directTargetId.trim() ? 'var(--accent)' : 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    />
                  </label>

                  <label className="space-y-1">
                    <span
                      className="block text-[11px] font-semibold"
                      style={{ color: 'var(--fg-muted)' }}
                    >
                      {isVi ? 'Tên người nhận / Nhóm (ghi Nhật ký)' : 'Recipient Name (for logs)'}
                    </span>
                    <input
                      type="text"
                      value={directTargetName}
                      onChange={(e) => setDirectTargetName(e.target.value)}
                      placeholder={isVi ? 'Tự điền khi chọn từ danh bạ...' : 'Auto-filled from directory...'}
                      className="w-full rounded-xl border px-3 py-2 text-xs"
                      style={{
                        background: 'var(--bg-glass)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg)',
                      }}
                    />
                  </label>
                </div>

                {/* Quick @Tag insertion bar */}
                <div
                  className="rounded-2xl border p-3 space-y-2"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-mono uppercase tracking-wider font-bold"
                      style={{ color: 'var(--fg-faint)' }}
                    >
                      {isVi
                        ? `Chèn nhanh @Tag (${membersWithPersonalZalo.length} thành viên có Zalo ID)`
                        : `Quick @Tag Insert (${membersWithPersonalZalo.length} mapped members)`}
                    </span>
                    {directIsGroup && (
                      <span className="text-[10px] font-mono" style={{ color: 'var(--accent)' }}>
                        {isVi
                          ? 'Tự động tag xanh thật trên Zalo khi gửi Nhóm'
                          : 'Auto-resolved to real Zalo mentions in Groups'}
                      </span>
                    )}
                  </div>

                  {membersWithPersonalZalo.length === 0 ? (
                    <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {isVi
                        ? 'Chưa có thành viên nào gắn Zalo ID cá nhân. Tải danh sách Bạn bè ở cột bên trái rồi bấm "Tự khớp ID theo tên".'
                        : 'No members have personal Zalo IDs yet. Load Friends on the left and click "Auto-match IDs".'}
                    </div>
                  ) : (
                    <div
                      className="flex flex-wrap gap-1.5 max-h-[96px] overflow-y-auto pr-1"
                      data-lenis-prevent
                      data-lenis-prevent-wheel
                      data-lenis-prevent-touch
                    >
                      {membersWithPersonalZalo.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleInsertDirectTag(m.displayName)}
                          className="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition hover:brightness-110"
                          style={{
                            background: 'var(--bg-glass)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          @{m.displayName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Message Composer Textarea */}
                <div className="space-y-1.5">
                  <textarea
                    ref={directTextareaRef}
                    value={directMessageText}
                    onChange={(e) => setDirectMessageText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !sendingDirect) {
                        e.preventDefault();
                        void handleSendDirectZalo();
                      }
                    }}
                    maxLength={MAX_CUSTOM_MESSAGE_LEN}
                    rows={9}
                    placeholder={
                      isVi
                        ? 'Nhập nội dung tin nhắn Zalo cần gửi... (nhấn Ctrl+Enter để gửi nhanh)'
                        : 'Write your Zalo message here... (press Ctrl+Enter to send)'
                    }
                    className="w-full rounded-2xl border px-4 py-3 text-[13px] leading-relaxed font-sans resize-y focus:outline-none"
                    style={{
                      background: 'var(--bg-raised)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                    data-lenis-prevent
                    data-lenis-prevent-wheel
                    data-lenis-prevent-touch
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-mono">
                    <span style={{ color: 'var(--fg-faint)' }}>
                      {isVi
                        ? 'Mẹo: Ctrl+Enter gửi nhanh · Mọi tin gửi đều lưu trong Nhật ký gửi.'
                        : 'Tip: Ctrl+Enter to send · Logged automatically in Delivery Logs.'}
                    </span>
                    <span
                      style={{
                        color:
                          directMessageText.length >= MAX_CUSTOM_MESSAGE_LEN
                            ? 'var(--danger)'
                            : 'var(--fg-faint)',
                      }}
                    >
                      {directMessageText.length}/{MAX_CUSTOM_MESSAGE_LEN}
                    </span>
                  </div>
                </div>

                {/* Send Action Bar */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {directMessageText && (
                    <button
                      type="button"
                      onClick={() => setDirectMessageText('')}
                      className="px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition"
                      style={{
                        background: 'var(--bg-raised)',
                        borderColor: 'var(--line-strong)',
                        color: 'var(--fg-muted)',
                      }}
                    >
                      {isVi ? 'Xóa nội dung' : 'Clear'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      sendingDirect ||
                      !webhookConfigured ||
                      !directTargetId.trim() ||
                      !directMessageText.trim()
                    }
                    onClick={() => void handleSendDirectZalo()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    {sendingDirect ? <SpinnerIcon size={14} /> : <SendIcon size={14} />}
                    <span>
                      {sendingDirect
                        ? isVi
                          ? 'Đang gửi tin nhắn Zalo...'
                          : 'Sending Zalo message...'
                        : isVi
                          ? 'Gửi tin nhắn Zalo ngay'
                          : 'Send Zalo Message Now'}
                    </span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        );
      })()}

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
