import React, { useState } from 'react';
import { apiClient, ApiError } from '../../services/apiClient';
import type { ToastItem } from '../../types';
import {
  getParticipantDeptLabel,
  getTeamRoleLabel,
  type TeamIdentity,
  type TeamMentorItem,
  type TeamRosterItem,
} from '../../types/team';

interface MentorsAndRosterPanelProps {
  isVi: boolean;
  me: TeamIdentity;
  roster: TeamRosterItem[];
  mentors: TeamMentorItem[];
  onMentorsChanged: () => void;
  onToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export const MentorsAndRosterPanel: React.FC<MentorsAndRosterPanelProps> = ({
  isVi,
  me,
  roster,
  mentors,
  onMentorsChanged,
  onToast,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAddMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim()) return;
    setSaving(true);
    try {
      await apiClient.addTeamMentor({
        email: email.trim().toLowerCase(),
        displayName: displayName.trim(),
        specialty: specialty.trim() || undefined,
      });
      setEmail('');
      setDisplayName('');
      setSpecialty('');
      onMentorsChanged();
      onToast({
        title: isVi ? 'Đã thêm Mentor vào đội F3DN' : 'Mentor added to team',
        type: 'success',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể thêm Mentor' : 'Failed to add mentor',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMentor = async (mentor: TeamMentorItem) => {
    setBusyId(mentor.id);
    try {
      await apiClient.updateTeamMentor(mentor.id, { enabled: !mentor.enabled });
      onMentorsChanged();
      onToast({
        title: mentor.enabled
          ? isVi
            ? 'Đã tạm tắt quyền Mentor'
            : 'Mentor disabled'
          : isVi
            ? 'Đã bật lại quyền Mentor'
            : 'Mentor enabled',
        type: 'info',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể cập nhật Mentor' : 'Update failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMentor = async (mentor: TeamMentorItem) => {
    if (
      !window.confirm(
        isVi
          ? `Xóa Mentor "${mentor.displayName}" khỏi danh sách?`
          : `Remove Mentor "${mentor.displayName}"?`
      )
    ) {
      return;
    }
    setBusyId(mentor.id);
    try {
      await apiClient.deleteTeamMentor(mentor.id);
      onMentorsChanged();
      onToast({
        title: isVi ? 'Đã xóa Mentor' : 'Mentor removed',
        type: 'info',
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể xóa Mentor' : 'Delete failed',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const techMembers = roster.filter((r) => r.department === 'tech');
  const nonTechMembers = roster.filter((r) => r.department === 'non-tech');

  return (
    <div className="space-y-6">
      {/* Mentors Management Card */}
      <section
        className="rounded-3xl border p-5 sm:p-6 space-y-4"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div>
          <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
            {isVi ? 'Ban Mentor & Cố vấn đội F3DN' : 'F3DN Team Mentors'}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Mentor có toàn quyền set lịch tuần, check điểm danh, giao Task và phản hồi Feedback cho thành viên.'
              : 'Mentors can configure weekly schedules, check attendance, assign tasks, and review feedback.'}
          </p>
        </div>

        {me.canManageMentors && (
          <form
            onSubmit={handleAddMentor}
            className="rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Email Mentor *' : 'Mentor Email *'}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mentor@example.com"
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Họ và tên *' : 'Full Name *'}</span>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isVi ? 'VD: Thầy Nguyễn Văn A' : 'e.g. Coach Alex'}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <label className="space-y-1 text-xs" style={{ color: 'var(--fg-muted)' }}>
              <span>{isVi ? 'Chuyên môn (tùy chọn)' : 'Specialty (optional)'}</span>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder={isVi ? 'VD: Cơ khí / Software / Outreach' : 'e.g. Mechanical / Software'}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer h-[34px] disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {saving ? (isVi ? 'Đang thêm...' : 'Adding...') : isVi ? '+ Thêm Mentor' : '+ Add Mentor'}
            </button>
          </form>
        )}

        {mentors.length === 0 ? (
          <div className="text-xs py-5 text-center rounded-2xl border" style={{ borderColor: 'var(--line)', color: 'var(--fg-faint)' }}>
            {isVi
              ? 'Chưa có Mentor nào được thêm riêng. Hiện Owner & Admin đang trực tiếp vận hành.'
              : 'No external mentors added yet. Owners & Admins currently manage operations.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mentors.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl border p-3.5 flex items-center justify-between gap-3"
                style={{
                  background: 'var(--bg-raised)',
                  borderColor: m.enabled ? 'var(--line-strong)' : 'var(--line)',
                  opacity: m.enabled ? 1 : 0.6,
                }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate" style={{ color: 'var(--fg)' }}>
                    {m.displayName}
                  </div>
                  {m.specialty && (
                    <div className="text-xs truncate" style={{ color: 'var(--accent)' }}>
                      {m.specialty}
                    </div>
                  )}
                  {m.email && (
                    <div className="font-mono text-[11px] truncate mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                      {m.email}
                    </div>
                  )}
                </div>
                {me.canManageMentors && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleToggleMentor(m)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                      style={{
                        background: 'var(--bg-glass)',
                        borderColor: m.enabled ? 'var(--green)' : 'var(--line)',
                        color: m.enabled ? 'var(--green)' : 'var(--fg-muted)',
                      }}
                    >
                      {m.enabled ? (isVi ? 'Đang bật' : 'Active') : isVi ? 'Đã tắt' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleDeleteMentor(m)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                      style={{
                        background: 'var(--bg-glass)',
                        borderColor: 'var(--danger)',
                        color: 'var(--danger)',
                      }}
                    >
                      {isVi ? 'Xóa' : 'Remove'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Roster Overview (No emails exposed) */}
      <section
        className="rounded-3xl border p-5 sm:p-6 space-y-4"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
              {isVi ? `Danh sách thành viên đội (${roster.length})` : `Team Roster (${roster.length})`}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? `Ban Tech: ${techMembers.length} · Ban Non-Tech: ${nonTechMembers.length} (Đồng bộ từ whitelist thành viên F3DN)`
                : `Tech: ${techMembers.length} · Non-Tech: ${nonTechMembers.length} (Synced with F3DN member whitelist)`}
            </p>
          </div>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1"
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
        >
          {roster.map((r) => (
            <div
              key={r.memberKey}
              className="rounded-2xl border p-3 flex items-center justify-between gap-2"
              style={{
                background: r.memberKey === me.memberKey ? 'var(--accent-soft)' : 'var(--bg-raised)',
                borderColor: r.memberKey === me.memberKey ? 'var(--accent)' : 'var(--line)',
              }}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold truncate" style={{ color: 'var(--fg)' }}>
                  {r.displayName}
                </div>
                <div className="font-mono text-[10px] mt-0.5" style={{ color: 'var(--fg-faint)' }}>
                  {getParticipantDeptLabel(r.department, isVi)}
                  {r.className ? ` · ${r.className}` : ''}
                  {r.studentCode ? ` · ${r.studentCode}` : ''}
                </div>
              </div>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0"
                style={{
                  background: 'var(--bg-sunken)',
                  color:
                    r.teamRole === 'owner' || r.teamRole === 'admin' || r.teamRole === 'mentor'
                      ? 'var(--amber)'
                      : 'var(--fg-muted)',
                }}
              >
                {getTeamRoleLabel(r.teamRole, isVi)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
