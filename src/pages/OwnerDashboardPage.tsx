import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, type OwnerOverviewResponse } from '../services/apiClient';
import { useAppStore } from '../store/appStore';

const OWNER_EMAILS = ['vunguyen4490@gmail.com', 'lebathiennhan2010@gmail.com'];

export function isWebsiteOwner(user?: { email?: string; isOwner?: boolean } | null): boolean {
  if (!user) return false;
  if (user.isOwner) return true;
  const email = (user.email || '').trim().toLowerCase();
  return OWNER_EMAILS.includes(email);
}

type OwnerTab = 'users' | 'posts' | 'contacts' | 'chat' | 'activity';

function formatTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OwnerDashboardPage: React.FC = () => {
  const { user, lang, navigate, pushToast, setAuthModalOpen } = useAppStore();
  const isVi = lang === 'Vietnamese';
  const allowed = isWebsiteOwner(user);

  const [tab, setTab] = useState<OwnerTab>('users');
  const [data, setData] = useState<OwnerOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [visitorsInput, setVisitorsInput] = useState('');
  const [savingVisitors, setSavingVisitors] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.ownerGetOverview();
      setData(res);
      setVisitorsInput(String(res.stats.visitors));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị.');
    } finally {
      setLoading(false);
    }
  }, [allowed]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        (u.uid || '').toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [data?.users, search]);

  const filteredPosts = useMemo(() => {
    const list = data?.posts || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.authorHandle.toLowerCase().includes(q)
    );
  }, [data?.posts, search]);

  const handleSetRole = async (uid: string, nextRole: 'admin' | 'member') => {
    setBusyId(uid);
    try {
      await apiClient.adminSetUserRole(uid, nextRole);
      pushToast({
        type: 'success',
        title: nextRole === 'admin' ? 'Đã cấp quyền Admin Cộng đồng' : 'Đã chuyển về User thường',
      });
      await loadOverview();
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể cập nhật quyền.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (id: string, username: string) => {
    if (!window.confirm(`Xóa vĩnh viễn tài khoản @${username}?`)) return;
    setBusyId(id);
    try {
      await apiClient.ownerDeleteUser(id);
      pushToast({ type: 'success', title: `Đã xóa tài khoản @${username}` });
      await loadOverview();
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể xóa tài khoản.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePost = async (id: string) => {
    if (!window.confirm('Xóa vĩnh viễn bài viết này?')) return;
    setBusyId(id);
    try {
      await apiClient.deletePost(id);
      pushToast({ type: 'success', title: 'Đã xóa bài viết.' });
      await loadOverview();
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể xóa bài viết.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteContact = async (id: string) => {
    setBusyId(id);
    try {
      await apiClient.ownerDeleteContact(id);
      pushToast({ type: 'success', title: 'Đã xóa tin nhắn liên hệ.' });
      await loadOverview();
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể xóa liên hệ.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteChat = async (id: string) => {
    setBusyId(id);
    try {
      await apiClient.ownerDeleteChat(id);
      pushToast({ type: 'success', title: 'Đã xóa tin nhắn phòng chat.' });
      await loadOverview();
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể xóa tin nhắn.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveVisitors = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(visitorsInput);
    if (!Number.isFinite(num) || num < 0) return;
    setSavingVisitors(true);
    try {
      await apiClient.ownerSetVisitors(Math.floor(num));
      pushToast({ type: 'success', title: 'Đã cập nhật bộ đếm lượt truy cập.' });
      await loadOverview();
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể cập nhật lượt truy cập.',
      });
    } finally {
      setSavingVisitors(false);
    }
  };

  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const payload = await apiClient.ownerExportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `f3dn-25152-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast({ type: 'success', title: 'Đã tải bản sao lưu toàn bộ dữ liệu (.json).' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Không thể xuất sao lưu.',
      });
    } finally {
      setExporting(false);
    }
  };

  if (!allowed) {
    return (
      <section className="min-h-[82vh] pt-28 pb-16 px-4 flex items-center justify-center">
        <div
          className="max-w-lg w-full rounded-3xl border p-8 text-center space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          <div
            className="w-12 h-12 mx-auto rounded-2xl border grid place-items-center"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--fg)' }}>
            {isVi ? 'Khu vực Quản trị Toàn Web (Chỉ Owner)' : 'Website Owner Panel (Restricted)'}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Mục này chỉ dành riêng cho 2 tài khoản Owner quản lý toàn bộ trang web & dữ liệu hệ thống. Tài khoản FTC Cộng đồng chỉ có quyền quản lý trong Cộng đồng.'
              : 'This panel is strictly restricted to the 2 Website Owner accounts. Community Admin accounts only manage the Community section.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {!user && (
              <>
                <button
                  type="button"
                  className="f3-btn f3-btn-primary"
                  onClick={() => {
                    window.location.href = '/api/auth/google';
                  }}
                >
                  {isVi ? 'Đăng nhập bằng Google' : 'Continue with Google'}
                </button>
                <button
                  type="button"
                  className="f3-btn"
                  onClick={() => setAuthModalOpen(true)}
                >
                  {isVi ? 'Đăng nhập bằng Email' : 'Sign in with Email'}
                </button>
              </>
            )}
            <button
              type="button"
              className="f3-btn"
              onClick={() => navigate('home', 'home')}
            >
              {isVi ? 'Quay lại Trang chủ' : 'Back to Home'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen pt-24 pb-24">
      <div className="f3-container max-w-6xl space-y-6">
        {/* Header */}
        <div
          className="rounded-3xl border p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase"
                style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              >
                OWNER · FULL ACCESS
              </span>
              <span className="text-xs font-mono" style={{ color: 'var(--fg-faint)' }}>
                {user?.email}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold mt-2" style={{ color: 'var(--fg)' }}>
              {isVi ? 'Quản trị Toàn bộ Website & Dữ liệu' : 'Website & Full Data Control Panel'}
            </h1>
            <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Quyền truy cập độc quyền dành cho vunguyen4490@gmail.com và lebathiennhan2010@gmail.com.'
                : 'Exclusive full-site management for vunguyen4490@gmail.com and lebathiennhan2010@gmail.com.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="f3-btn"
              disabled={loading}
              onClick={() => void loadOverview()}
            >
              {loading ? '...' : isVi ? 'Làm mới' : 'Refresh'}
            </button>
            <button
              type="button"
              className="f3-btn f3-btn-primary"
              disabled={exporting}
              onClick={() => void handleExportBackup()}
            >
              {exporting ? '...' : isVi ? 'Sao lưu toàn bộ DB (.json)' : 'Export Full DB (.json)'}
            </button>
          </div>
        </div>

        {error && (
          <div
            className="rounded-2xl border p-4 text-sm"
            style={{ background: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.35)', color: '#fca5a5' }}
          >
            {error}
          </div>
        )}

        {/* Stats Grid + Visitor Counter Editor */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: isVi ? 'Lượt truy cập' : 'Visitors', value: data.stats.visitors },
              { label: isVi ? 'Tài khoản' : 'Users', value: data.stats.usersCount },
              { label: isVi ? 'Bài viết' : 'Posts', value: data.stats.postsCount },
              { label: isVi ? 'Liên hệ' : 'Contacts', value: data.stats.contactsCount },
              { label: isVi ? 'Tin nhắn DM' : 'DMs', value: data.stats.dmCount },
              { label: isVi ? 'Chat trực tiếp' : 'Live Chat', value: data.stats.chatCount },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl border p-4"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <div className="text-[11px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                  {s.label}
                </div>
                <div className="text-2xl font-bold mt-1 font-mono" style={{ color: 'var(--fg)' }}>
                  {s.value.toLocaleString('en-US')}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick System Controls */}
        {data && (
          <form
            onSubmit={(e) => void handleSaveVisitors(e)}
            className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono" style={{ color: 'var(--fg-muted)' }}>
              <span>
                Storage: <strong style={{ color: 'var(--fg)' }}>{data.storageMode.toUpperCase()}</strong>
              </span>
              <span>·</span>
              <span>
                Owner Accounts: <strong style={{ color: 'var(--fg)' }}>2</strong>
              </span>
              <span>·</span>
              <span>
                Admins: <strong style={{ color: 'var(--fg)' }}>{data.stats.adminsCount}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
                {isVi ? 'Chỉnh lượt truy cập:' : 'Set visitors:'}
              </label>
              <input
                type="number"
                min={0}
                value={visitorsInput}
                onChange={(e) => setVisitorsInput(e.target.value)}
                className="w-28 px-2.5 py-1.5 rounded-xl border text-xs font-mono"
                style={{ background: 'var(--bg)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
              <button
                type="submit"
                disabled={savingVisitors}
                className="px-3 py-1.5 rounded-xl border-0 text-xs font-bold cursor-pointer"
                style={{ background: 'var(--fg)', color: 'var(--bg)' }}
              >
                {savingVisitors ? '...' : isVi ? 'Lưu' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {/* Tabs & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['users', isVi ? `Người dùng (${data?.users.length ?? 0})` : `Users (${data?.users.length ?? 0})`],
                ['posts', isVi ? `Bài viết (${data?.posts.length ?? 0})` : `Posts (${data?.posts.length ?? 0})`],
                ['contacts', isVi ? `Liên hệ (${data?.contacts.length ?? 0})` : `Contacts (${data?.contacts.length ?? 0})`],
                ['chat', isVi ? `Chat (${data?.chat.length ?? 0})` : `Chat (${data?.chat.length ?? 0})`],
                ['activity', isVi ? 'Nhật ký' : 'Activity Log'],
              ] as Array<[OwnerTab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors"
                style={
                  tab === k
                    ? { background: 'var(--fg)', color: 'var(--bg)', borderColor: 'var(--fg)' }
                    : { background: 'var(--bg-raised)', color: 'var(--fg-muted)', borderColor: 'var(--line)' }
                }
              >
                {label}
              </button>
            ))}
          </div>

          {(tab === 'users' || tab === 'posts') && (
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isVi ? 'Tìm UID, email, tên, nội dung...' : 'Search UID, email, name...'}
              className="w-full sm:w-72 px-3 py-2 rounded-xl border text-xs"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            />
          )}
        </div>

        {/* Tab Content */}
        <div
          className="rounded-3xl border overflow-hidden divide-y"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          {tab === 'users' &&
            (filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Không có người dùng nào.' : 'No users found.'}
              </div>
            ) : (
              filteredUsers.map((u) => {
                const targetIsOwner = isWebsiteOwner(u);
                const isCommunityRoot =
                  (u.email || '').toLowerCase() === 'f3dn43.25152@gmail.com' ||
                  u.uid === 'F3DN43#25152';
                const isAdmin = u.role === 'admin' || targetIsOwner || isCommunityRoot;
                return (
                  <div
                    key={u.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {u.displayName}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border"
                          style={
                            targetIsOwner
                              ? { background: 'var(--fg)', borderColor: 'var(--fg)', color: 'var(--bg)' }
                              : isAdmin
                                ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                                : { background: 'transparent', borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }
                          }
                        >
                          {targetIsOwner ? 'Owner' : isCommunityRoot ? 'Admin Cộng đồng' : isAdmin ? 'Admin' : 'User'}
                        </span>
                      </div>
                      <div className="text-xs font-mono mt-0.5 flex flex-wrap gap-2" style={{ color: 'var(--fg-faint)' }}>
                        <span>@{u.username}</span>
                        {u.uid && <span>· UID {u.uid}</span>}
                        {u.email && <span>· {u.email}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {targetIsOwner ? (
                        <span className="text-xs font-mono px-2.5 py-1 rounded-xl border" style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}>
                          {isVi ? 'Owner · Toàn quyền' : 'Owner · Protected'}
                        </span>
                      ) : isCommunityRoot ? (
                        <span className="text-xs font-mono px-2.5 py-1 rounded-xl border" style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-muted)' }}>
                          {isVi ? 'Admin Cộng đồng F3DN' : 'F3DN Community Admin'}
                        </span>
                      ) : (
                        <>
                          {u.uid && (
                            <button
                              type="button"
                              disabled={busyId === u.uid}
                              onClick={() => void handleSetRole(u.uid!, isAdmin ? 'member' : 'admin')}
                              className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                              style={{ borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                            >
                              {isAdmin
                                ? isVi ? 'Hạ về User' : 'Revoke Admin'
                                : isVi ? 'Cấp Admin CĐ' : 'Grant Admin'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => void handleDeleteUser(u.id, u.username)}
                            className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                            style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171' }}
                          >
                            {isVi ? 'Xóa' : 'Delete'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            ))}

          {tab === 'posts' &&
            (filteredPosts.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Không có bài viết nào.' : 'No posts found.'}
              </div>
            ) : (
              filteredPosts.map((p) => (
                <div
                  key={p.id}
                  className="p-4 flex flex-wrap items-start justify-between gap-3"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono" style={{ color: 'var(--fg-faint)' }}>
                      <span className="uppercase px-2 py-0.5 rounded border" style={{ borderColor: 'var(--line-strong)' }}>
                        {p.section}
                      </span>
                      <span>@{p.authorHandle}</span>
                      <span>· {formatTime(p.createdAt)}</span>
                      <span>· {p.votes} thích · {p.commentsCount} bình luận</span>
                    </div>
                    <div className="text-sm font-bold mt-1" style={{ color: 'var(--fg)' }}>
                      {p.title || '(Không tiêu đề)'}
                    </div>
                    <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                      {p.body}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void handleDeletePost(p.id)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer shrink-0"
                    style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171' }}
                  >
                    {isVi ? 'Xóa bài' : 'Delete'}
                  </button>
                </div>
              ))
            ))}

          {tab === 'contacts' &&
            ((data?.contacts.length ?? 0) === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chưa có tin nhắn nào từ biểu mẫu Liên hệ.' : 'No contact submissions yet.'}
              </div>
            ) : (
              data!.contacts.map((c) => (
                <div
                  key={c.id}
                  className="p-4 flex flex-wrap items-start justify-between gap-3"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {c.name}{' '}
                      <span className="font-mono text-xs font-normal" style={{ color: 'var(--fg-faint)' }}>
                        ({c.email})
                      </span>
                    </div>
                    <p className="text-xs mt-1 whitespace-pre-wrap" style={{ color: 'var(--fg-muted)' }}>
                      {c.message}
                    </p>
                    <div className="text-[11px] font-mono mt-1.5" style={{ color: 'var(--fg-faint)' }}>
                      {formatTime(c.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => void handleDeleteContact(c.id)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer shrink-0"
                    style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171' }}
                  >
                    {isVi ? 'Xóa' : 'Delete'}
                  </button>
                </div>
              ))
            ))}

          {tab === 'chat' &&
            ((data?.chat.length ?? 0) === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chưa có tin nhắn chat nào.' : 'No live chat messages.'}
              </div>
            ) : (
              data!.chat.map((m) => (
                <div
                  key={m.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                      {m.author}{' '}
                      <span className="font-mono font-normal" style={{ color: 'var(--fg-faint)' }}>
                        · {formatTime(m.createdAt)}
                      </span>
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                      {m.body}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => void handleDeleteChat(m.id)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer shrink-0"
                    style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171' }}
                  >
                    {isVi ? 'Xóa' : 'Delete'}
                  </button>
                </div>
              ))
            ))}

          {tab === 'activity' &&
            ((data?.activityLog.length ?? 0) === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Chưa có nhật ký hoạt động.' : 'No activity events yet.'}
              </div>
            ) : (
              data!.activityLog.map((a) => (
                <div
                  key={a.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono uppercase text-[10px] px-2 py-0.5 rounded border" style={{ borderColor: 'var(--line-strong)', color: 'var(--fg-faint)' }}>
                      {a.type}
                    </span>
                    <span className="truncate" style={{ color: 'var(--fg)' }}>
                      {a.summary}
                    </span>
                  </div>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                    {formatTime(a.createdAt)}
                  </span>
                </div>
              ))
            ))}
        </div>
      </div>
    </section>
  );
};
