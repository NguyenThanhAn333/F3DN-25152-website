import React, { useMemo, useState } from 'react';
import {
  getDepartmentLabel,
  type AttendanceDeadlineCategory,
  type AttendanceDeadlineItem,
  type AttendanceDeadlinesResponse,
  type AttendanceDepartment,
} from '../../types/attendance';
import { MinimalIllust, type MinimalIllustName } from '../../components/MinimalIllustrations';

interface DeadlinesPanelProps {
  isVi: boolean;
  loading: boolean;
  syncing: boolean;
  data: AttendanceDeadlinesResponse | null;
  myDisplayName?: string;
  isAdmin?: boolean;
  onSync: (force: boolean) => void;
}

function normalizeVi(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesMemberName(assignee: string, myDisplayName?: string): boolean {
  if (!myDisplayName) return false;
  const normAssignee = normalizeVi(assignee);
  const normMe = normalizeVi(myDisplayName);
  if (!normAssignee || !normMe) return false;
  if (normAssignee.includes('toan doi') || normAssignee === 'all' || normAssignee.includes('ca doi')) {
    return true;
  }
  if (normAssignee === normMe) return true;
  const parts = normAssignee
    .split(/[,;/&]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const paddedMe = ` ${normMe} `;
  return parts.some((part) => {
    if (part === normMe) return true;
    if (part.length < 2) return false;
    const paddedPart = ` ${part} `;
    return paddedMe.includes(paddedPart) || paddedPart.includes(paddedMe);
  });
}

function formatDaysLeft(item: AttendanceDeadlineItem, isVi: boolean): string {
  if (item.status === 'completed') {
    return isVi ? 'Hoàn thành ✓' : 'Completed ✓';
  }
  if (item.daysLeft === null) return item.dueDateDisplay;
  if (item.daysLeft < 0) {
    const d = Math.abs(item.daysLeft);
    return isVi ? `Quá hạn ${d} ngày` : `${d}d overdue`;
  }
  if (item.daysLeft === 0) {
    return isVi ? 'Hạn hôm nay!' : 'Due today!';
  }
  if (item.daysLeft === 1) {
    return isVi ? 'Còn 1 ngày' : '1 day left';
  }
  return isVi ? `Còn ${item.daysLeft} ngày` : `${item.daysLeft} days left`;
}

export const DeadlinesPanel: React.FC<DeadlinesPanelProps> = ({
  isVi,
  loading,
  syncing,
  data,
  myDisplayName,
  isAdmin,
  onSync,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AttendanceDeadlineCategory>('all');
  const [deptFilter, setDeptFilter] = useState<'all-depts' | AttendanceDepartment | 'team-wide'>('all-depts');
  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'due-soon' | 'open' | 'completed'>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [searchText, setSearchText] = useState('');

  const items = data?.items || [];

  const myCount = useMemo(() => {
    if (!myDisplayName) return 0;
    return items.filter((item) => item.status !== 'completed' && matchesMemberName(item.assignee, myDisplayName)).length;
  }, [items, myDisplayName]);

  const filteredItems = useMemo(() => {
    const q = normalizeVi(searchText);
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (deptFilter === 'tech' && item.department !== 'tech') return false;
      if (deptFilter === 'non-tech' && item.department !== 'non-tech') return false;
      if (deptFilter === 'team-wide' && item.department !== 'all') return false;
      if (onlyMine && !matchesMemberName(item.assignee, myDisplayName)) return false;

      if (statusFilter === 'overdue' && item.status !== 'overdue') return false;
      if (statusFilter === 'due-soon' && !(item.status !== 'completed' && item.isDueSoon)) return false;
      if (statusFilter === 'open' && item.status === 'completed') return false;
      if (statusFilter === 'completed' && item.status !== 'completed') return false;

      if (q) {
        const hay = normalizeVi(
          `${item.code || ''} ${item.title} ${item.assignee} ${item.notes || ''} ${item.sourceTab} ${item.dueDateDisplay}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, deptFilter, onlyMine, myDisplayName, statusFilter, searchText]);

  const sheetUrl =
    data?.sheetUrl ||
    'https://docs.google.com/spreadsheets/d/1Fla3kmnN6Q5BVxns6B1K5XwOTaYV-oqIEXx9AonEPB8/edit?gid=0#gid=0';

  return (
    <div className="space-y-5">
      {/* Header & Sync Bar */}
      <div
        className="rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
      >
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            {isVi ? 'ĐỒNG BỘ TRỰC TIẾP TỪ GOOGLE SHEET F3DN' : 'LIVE GOOGLE SHEET DEADLINE SYNC'}
          </div>
          <h2 className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
            <MinimalIllust name="calendar" size={18} /> {isVi ? 'Lịch Deadline & Phân công công việc' : 'Deadlines & Task Schedule'}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
            {data?.sourceTabs && data.sourceTabs.length > 0 && (
              <span>
                {data.sourceTabs.map((t) => `${t.name} (${t.count})`).join(' · ')}
              </span>
            )}
            {data?.kpiNote && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {data.kpiNote}
              </span>
            )}
            {data?.fetchedAt && (
              <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                · {isVi ? 'Cập nhật:' : 'Updated:'} {new Date(data.fetchedAt).toLocaleTimeString('vi-VN')}
                {data.cached ? (isVi ? ' (cache)' : ' (cached)') : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncing || loading}
            onClick={() => onSync(true)}
            className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            {syncing
              ? isVi
                ? '↻ Đang đồng bộ...'
                : '↻ Syncing...'
              : isVi
                ? '↻ Đồng bộ ngay'
                : '↻ Sync Now'}
          </button>
          <a
            href={sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-full text-xs font-bold border-0 no-underline transition hover:brightness-110"
            style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            <MinimalIllust name="chart" size={13} /> {isVi ? 'Mở Google Sheet gốc ↗' : 'Open Google Sheet ↗'}
          </a>
        </div>
      </div>

      {/* Error / Private Sheet Banner */}
      {data && !data.ok && (
        <div
          className="rounded-2xl border p-4 space-y-2 text-xs"
          style={{ background: 'rgba(240,207,133,0.1)', borderColor: 'var(--amber)', color: 'var(--fg)' }}
        >
          <div className="font-bold flex items-center gap-2" style={{ color: 'var(--amber)' }}>
            <MinimalIllust name="warning" size={16} />
            <span>{data.error || (isVi ? 'Không thể đồng bộ Google Sheet.' : 'Could not sync Google Sheet.')}</span>
          </div>
          {data.adminHint && (
            <p className="leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {isAdmin ? data.adminHint : isVi ? 'Vui lòng báo Admin kiểm tra quyền chia sẻ Google Sheet.' : 'Please ask an Admin to check Google Sheet sharing permissions.'}
            </p>
          )}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: isVi ? 'Quá hạn' : 'Overdue',
            value: data?.summary.overdue ?? 0,
            color: (data?.summary.overdue ?? 0) > 0 ? 'var(--danger)' : 'var(--fg-faint)',
            onClick: () => setStatusFilter('overdue'),
          },
          {
            label: isVi ? 'Sắp đến hạn (≤7 ngày)' : 'Due Soon (≤7d)',
            value: data?.summary.dueSoon ?? 0,
            color: (data?.summary.dueSoon ?? 0) > 0 ? 'var(--amber)' : 'var(--fg-faint)',
            onClick: () => setStatusFilter('due-soon'),
          },
          {
            label: isVi ? 'Tổng công việc & lịch' : 'Total Items',
            value: data?.summary.total ?? 0,
            color: 'var(--accent)',
            onClick: () => setStatusFilter('all'),
          },
          {
            label: isVi ? 'Đã hoàn thành' : 'Completed',
            value: data?.summary.completed ?? 0,
            color: 'var(--green)',
            onClick: () => setStatusFilter('completed'),
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="rounded-2xl border p-4 text-left cursor-pointer transition hover:brightness-110"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
              {kpi.label}
            </div>
            <div className="text-2xl font-bold mt-1" style={{ color: kpi.color }}>
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div
        className="rounded-2xl border p-4 space-y-3"
        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter */}
          {(
            [
              { id: 'all', icon: null, label: isVi ? `Tất cả (${items.length})` : `All (${items.length})` },
              {
                id: 'task',
                icon: 'clipboard',
                label: isVi
                  ? `Công việc (${data?.summary.taskCount ?? 0})`
                  : `Tasks (${data?.summary.taskCount ?? 0})`,
              },
              {
                id: 'photo-duty',
                icon: 'camera',
                label: isVi
                  ? `Lịch chụp ảnh (${data?.summary.photoDutyCount ?? 0})`
                  : `Photo Duty (${data?.summary.photoDutyCount ?? 0})`,
              },
            ] as Array<{ id: 'all' | AttendanceDeadlineCategory; icon: MinimalIllustName | null; label: string }>
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5"
              style={{
                background: categoryFilter === c.id ? 'var(--accent-fill)' : 'var(--bg-sunken)',
                borderColor: categoryFilter === c.id ? 'var(--accent)' : 'var(--line)',
                color: categoryFilter === c.id ? 'var(--on-accent)' : 'var(--fg)',
              }}
            >
              {c.icon && <MinimalIllust name={c.icon} size={13} />}
              <span>{c.label}</span>
            </button>
          ))}

          {/* Only Mine Toggle */}
          {myDisplayName && (
            <button
              type="button"
              onClick={() => setOnlyMine((v) => !v)}
              className="px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ml-auto"
              style={{
                background: onlyMine ? 'rgba(125,211,176,0.2)' : 'var(--bg-sunken)',
                borderColor: onlyMine ? 'var(--green)' : 'var(--line-strong)',
                color: onlyMine ? 'var(--green)' : 'var(--fg)',
              }}
            >
              <MinimalIllust name="user" size={13} /> {isVi ? `Của tôi (${myCount})` : `Assigned to me (${myCount})`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value as 'all-depts' | AttendanceDepartment | 'team-wide')}
            className="rounded-xl border px-3 py-2 text-xs"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <option value="all-depts">{isVi ? 'Tất cả phân ban' : 'All Departments'}</option>
            <option value="tech">{isVi ? 'Ban Tech' : 'Tech Dept'}</option>
            <option value="non-tech">{isVi ? 'Ban Non-Tech' : 'Non-Tech Dept'}</option>
            <option value="team-wide">{isVi ? 'Toàn đội' : 'All Team'}</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'overdue' | 'due-soon' | 'open' | 'completed')
            }
            className="rounded-xl border px-3 py-2 text-xs"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <option value="all">{isVi ? 'Mọi trạng thái' : 'All Statuses'}</option>
            <option value="overdue">{isVi ? 'Quá hạn' : 'Overdue'}</option>
            <option value="due-soon">{isVi ? 'Hôm nay & Sắp đến hạn (≤7 ngày)' : 'Due Today & Soon (≤7d)'}</option>
            <option value="open">{isVi ? 'Chưa hoàn thành' : 'Incomplete'}</option>
            <option value="completed">{isVi ? 'Đã hoàn thành' : 'Completed'}</option>
          </select>

          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={isVi ? 'Tìm theo tên việc, người phụ trách, ngày...' : 'Search task, assignee, date...'}
            className="flex-1 min-w-[200px] rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          />
        </div>
      </div>

      {/* Deadlines List */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between text-xs"
          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
        >
          <span className="font-bold">
            {isVi ? 'Danh sách Deadline' : 'Deadline Items'} ({filteredItems.length})
          </span>
          {(categoryFilter !== 'all' || deptFilter !== 'all-depts' || statusFilter !== 'all' || onlyMine || searchText) && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setDeptFilter('all-depts');
                setStatusFilter('all');
                setOnlyMine(false);
                setSearchText('');
              }}
              className="text-[11px] font-mono underline bg-transparent border-0 cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {isVi ? 'Xóa bộ lọc' : 'Clear filters'}
            </button>
          )}
        </div>

        <div
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onWheel={(e) => e.stopPropagation()}
          className="max-h-[540px] overflow-y-auto overscroll-contain touch-pan-y divide-y"
          style={{ borderColor: 'var(--line)' }}
        >
          {loading && items.length === 0 ? (
            <div className="p-10 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'Đang đồng bộ Deadline từ Google Sheet...' : 'Syncing deadlines from Google Sheet...'}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-10 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'Không có deadline nào khớp bộ lọc hiện tại.' : 'No deadlines match the current filter.'}
            </div>
          ) : (
            filteredItems.map((item) => {
              const isMine = matchesMemberName(item.assignee, myDisplayName);
              const mySubmitted = Boolean(
                myDisplayName &&
                  item.submittedMembers?.some((n) => matchesMemberName(n, myDisplayName))
              );
              const effectiveCompleted = item.status === 'completed' || mySubmitted;
              const badgeStyle = effectiveCompleted
                ? { bg: 'rgba(125,211,176,0.16)', color: 'var(--green)' }
                : item.status === 'overdue'
                  ? { bg: 'rgba(242,139,130,0.16)', color: 'var(--danger)' }
                  : item.status === 'today' || item.isDueSoon
                    ? { bg: 'rgba(240,207,133,0.18)', color: 'var(--amber)' }
                    : { bg: 'var(--accent-soft)', color: 'var(--accent)' };

              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                  style={{
                    background: isMine ? 'rgba(125,211,176,0.04)' : 'transparent',
                    borderColor: 'var(--line)',
                  }}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                        style={{
                          background: item.category === 'task' ? 'var(--accent-soft)' : 'var(--bg-sunken)',
                          color: item.category === 'task' ? 'var(--accent)' : 'var(--fg-muted)',
                        }}
                      >
                        {item.category === 'task'
                          ? item.code || (isVi ? 'CÔNG VIỆC' : 'TASK')
                          : item.code || (isVi ? 'CHỤP ẢNH' : 'PHOTO')}
                      </span>

                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                        style={{
                          background: 'var(--bg-sunken)',
                          color:
                            item.department === 'tech'
                              ? 'var(--accent)'
                              : item.department === 'non-tech'
                                ? 'var(--amber)'
                                : 'var(--fg-muted)',
                        }}
                      >
                        {item.department === 'all' ? (
                          <span className="inline-flex items-center gap-1">
                            <MinimalIllust name="globe" size={11} />
                            {isVi ? 'Toàn đội' : 'All Team'}
                          </span>
                        ) : (
                          getDepartmentLabel(item.department, isVi)
                        )}
                      </span>

                      {item.priority && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                          style={{ background: 'rgba(242,139,130,0.14)', color: 'var(--danger)' }}
                        >
                          {item.priority}
                        </span>
                      )}

                      {isMine && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                          style={{ background: 'rgba(125,211,176,0.18)', color: 'var(--green)' }}
                        >
                          {mySubmitted
                            ? isVi
                              ? '✓ BẠN ĐÃ NỘP'
                              : '✓ SUBMITTED'
                            : isVi
                              ? 'CỦA BẠN'
                              : 'YOURS'}
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-bold leading-snug" style={{ color: 'var(--fg)' }}>
                      {item.title}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
                      <span className="inline-flex items-center gap-1">
                        <MinimalIllust name="user" size={12} /> <b>{item.assignee}</b>
                      </span>
                      <span style={{ color: 'var(--fg-faint)' }}>·</span>
                      <span>
                        {isVi ? 'Trạng thái:' : 'Status:'} <b>{item.rawStatus}</b>
                      </span>
                      {typeof item.progress === 'number' && (
                        <>
                          <span style={{ color: 'var(--fg-faint)' }}>·</span>
                          <span className="font-mono">{item.progress}%</span>
                        </>
                      )}
                      {item.assignedDate && (
                        <>
                          <span style={{ color: 'var(--fg-faint)' }}>·</span>
                          <span className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Giao:' : 'Assigned:'} {item.assignedDate}
                          </span>
                        </>
                      )}
                    </div>

                    {item.notes && (
                      <div className="text-[11px] flex items-center gap-1" style={{ color: 'var(--fg-faint)' }}>
                        <MinimalIllust name="note" size={12} /> {item.notes}
                      </div>
                    )}

                    {((item.submittedMembers && item.submittedMembers.length > 0) ||
                      (item.pendingMembers && item.pendingMembers.length > 0)) && (
                      <div className="pt-1 space-y-1.5 text-[11px]">
                        {item.submittedMembers && item.submittedMembers.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold" style={{ color: 'var(--green)' }}>
                              ✓ {isVi ? `Đã nộp (${item.submittedMembers.length}):` : `Submitted (${item.submittedMembers.length}):`}
                            </span>
                            {item.submittedMembers.map((name) => (
                              <span
                                key={name}
                                className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                                style={{ background: 'rgba(125,211,176,0.14)', color: 'var(--green)' }}
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.pendingMembers && item.pendingMembers.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold" style={{ color: 'var(--danger)' }}>
                              ⏳ {isVi ? `Chưa nộp (${item.pendingMembers.length}):` : `Pending (${item.pendingMembers.length}):`}
                            </span>
                            {item.pendingMembers.map((name) => (
                              <span
                                key={name}
                                className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                                style={{ background: 'rgba(242,139,130,0.14)', color: 'var(--danger)' }}
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {item.docUrl && (
                      <div>
                        <a
                          href={item.docUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          <MinimalIllust name="clip" size={12} /> {isVi ? 'Mở tài liệu đính kèm ↗' : 'Open attachment ↗'}
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1.5 shrink-0">
                    <span
                      className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold"
                      style={{ background: badgeStyle.bg, color: badgeStyle.color }}
                    >
                      {mySubmitted ? (isVi ? '✓ Bạn đã nộp' : '✓ Submitted') : formatDaysLeft(item, isVi)}
                    </span>
                    <span className="text-xs font-mono font-semibold inline-flex items-center gap-1" style={{ color: 'var(--fg-muted)' }}>
                      <MinimalIllust name="calendar" size={12} /> {item.dueDateDisplay}
                    </span>
                    <span className="text-[10px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                      {item.sourceTab}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
