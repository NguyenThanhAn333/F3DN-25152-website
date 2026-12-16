import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { useAppStore } from '../store/appStore';
import { apiClient, ApiError } from '../services/apiClient';
import {
  ATTENDANCE_SUBTEAMS,
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceBootstrapResponse,
  type AttendanceDepartment,
  type AttendanceWorkMode,
} from '../types/attendance';
import { FaceScannerModal, type FaceScanResult } from '../features/attendance/FaceScannerModal';
import { KioskModeView } from '../features/attendance/KioskModeView';
import { AdminAttendancePanel } from '../features/attendance/AdminAttendancePanel';

type AttendanceTab = 'checkin' | 'biometrics' | 'kiosk' | 'admin';

function formatElapsed(checkInIso: string, nowMs: number): string {
  const start = Date.parse(checkInIso);
  if (!Number.isFinite(start)) return '00:00:00';
  const sec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export const AttendancePage: React.FC = () => {
  const { lang, user, setAuthModalOpen, pushToast, refreshUser } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [tab, setTab] = useState<AttendanceTab>('checkin');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AttendanceBootstrapResponse | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Profile form state
  const [dept, setDept] = useState<AttendanceDepartment>('tech');
  const [subteam, setSubteam] = useState<string>('programming');
  const [memberRole, setMemberRole] = useState('');
  const [personalPin, setPersonalPin] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Passkey list
  const [passkeys, setPasskeys] = useState<Array<{ id: string; deviceName: string; createdAt: string }>>([]);
  const [passkeyBusy, setPasskeyBusy] = useState(false);

  // BYOD dual-biometric state
  const [biometricToken, setBiometricToken] = useState<string | null>(null);
  const [verifiedFace, setVerifiedFace] = useState<FaceScanResult | null>(null);
  const [scannerMode, setScannerMode] = useState<'enroll' | 'verify' | null>(null);

  // Check-in / Check-out form
  const [workMode, setWorkMode] = useState<AttendanceWorkMode>('lab');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [goal, setGoal] = useState('');
  const [worklog, setWorklog] = useState('');
  const [shiftBusy, setShiftBusy] = useState(false);

  // Kiosk unlock state
  const [kioskPinInput, setKioskPinInput] = useState('');
  const [kioskToken, setKioskToken] = useState<string | null>(null);
  const [kioskBusy, setKioskBusy] = useState(false);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.getAttendanceBootstrap();
      setData(res);
      if (res.me?.profile) {
        setDept(res.me.profile.department);
        setSubteam(res.me.profile.subteam);
        setMemberRole(res.me.profile.memberRole || '');
      }
      if (res.authenticated) {
        apiClient
          .listPasskeys()
          .then((pk) => setPasskeys(pk.passkeys || []))
          .catch(() => {});
      } else {
        setPasskeys([]);
      }
    } catch (err) {
      pushToast({
        title: isVi ? 'Không thể kết nối máy chủ chấm công' : 'Could not reach attendance server',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [isVi, pushToast]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap, user?.id]);

  // Live timer while user has an active shift
  useEffect(() => {
    if (!data?.activeRecord) return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [data?.activeRecord]);

  // Keep subteam valid when switching department
  useEffect(() => {
    const options = ATTENDANCE_SUBTEAMS[dept];
    if (!options.some((o) => o.id === subteam)) {
      setSubteam(options[0].id);
    }
  }, [dept, subteam]);

  const isAdmin = Boolean(data?.isAdmin || user?.role === 'admin' || user?.isOwner);
  const me = data?.me || null;
  const activeRecord = data?.activeRecord || null;

  const availableSessions = useMemo(() => {
    const list = data?.sessions || [];
    const myDept = me?.profile?.department || dept;
    return list.filter((s) => s.departmentScope === 'all' || s.departmentScope === myDept);
  }, [data?.sessions, me?.profile?.department, dept]);

  const myTotalMinutes = useMemo(
    () => (data?.myRecords || []).reduce((acc, r) => acc + (r.durationMinutes || 0), 0),
    [data?.myRecords]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await apiClient.updateAttendanceProfile({
        department: dept,
        subteam,
        memberRole: memberRole.trim(),
        personalPin: personalPin.trim() ? personalPin.trim() : undefined,
      });
      setPersonalPin('');
      pushToast({
        title: isVi ? 'Đã lưu hồ sơ chấm công' : 'Attendance profile saved',
        message: `${getDepartmentLabel(dept, isVi)} · ${getSubteamLabel(dept, subteam, isVi)}`,
        type: 'success',
      });
      await loadBootstrap();
    } catch (err) {
      pushToast({
        title: isVi ? 'Lưu hồ sơ thất bại' : 'Failed to save profile',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRegisterPasskey = async () => {
    if (!window.PublicKeyCredential) {
      pushToast({
        title: isVi ? 'Thiết bị không hỗ trợ Passkey / Vân tay' : 'Passkey not supported on this device',
        type: 'warning',
      });
      return;
    }
    setPasskeyBusy(true);
    try {
      const { options } = await apiClient.getPasskeyRegisterOptions();
      const regResp = await startRegistration({
        optionsJSON: options as Parameters<typeof startRegistration>[0]['optionsJSON'],
      });
      const deviceName = navigator.userAgent.includes('Windows')
        ? 'Windows Hello'
        : navigator.userAgent.includes('Mac')
          ? 'Touch ID / Mac'
          : navigator.userAgent.includes('Android')
            ? 'Android Fingerprint'
            : 'F3DN Device Passkey';
      await apiClient.verifyPasskeyRegister(regResp, deviceName);
      pushToast({
        title: isVi ? 'Đã đăng ký Vân tay / Passkey thành công!' : 'Passkey registered successfully!',
        type: 'success',
      });
      await refreshUser();
      await loadBootstrap();
    } catch (err) {
      pushToast({
        title: isVi ? 'Chưa hoàn tất đăng ký Passkey' : 'Passkey registration cancelled',
        message: err instanceof Error ? err.message : undefined,
        type: 'warning',
      });
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    try {
      await apiClient.deletePasskey(id);
      pushToast({ title: isVi ? 'Đã xóa Passkey' : 'Passkey removed', type: 'info' });
      await loadBootstrap();
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Error', type: 'error' });
    }
  };

  const handleVerifyPasskeyStep1 = async () => {
    if (!window.PublicKeyCredential) {
      pushToast({
        title: isVi ? 'Trình duyệt không hỗ trợ WebAuthn Passkey' : 'WebAuthn Passkey not supported',
        type: 'warning',
      });
      return;
    }
    setPasskeyBusy(true);
    try {
      const { options } = await apiClient.getAttendancePasskeyOptions();
      const authResp = await startAuthentication({
        optionsJSON: options as Parameters<typeof startAuthentication>[0]['optionsJSON'],
      });
      const res = await apiClient.verifyAttendancePasskey(authResp);
      setBiometricToken(res.biometricToken);
      pushToast({
        title: isVi ? 'Bước 1: Đã xác thực Vân tay / Passkey ✓' : 'Step 1: Fingerprint / Passkey verified ✓',
        type: 'success',
      });
    } catch (err) {
      pushToast({
        title: isVi ? 'Xác thực Vân tay / Passkey chưa thành công' : 'Passkey verification failed',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleFaceScannerSuccess = useCallback(
    async (result: FaceScanResult) => {
      const currentMode = scannerMode;
      setScannerMode(null);
      if (currentMode === 'enroll') {
        try {
          const res = await apiClient.enrollAttendanceFace(result.descriptor, result.livenessPassed);
          pushToast({
            title: isVi ? 'Đã lưu mẫu khuôn mặt 128-d!' : '128-d Face template saved!',
            message:
              res.profile.faceStatus === 'pending'
                ? isVi
                  ? 'Mẫu khuôn mặt đang chờ Admin duyệt.'
                  : 'Waiting for Admin approval.'
                : isVi
                  ? 'Bạn đã sẵn sàng chấm công bằng khuôn mặt.'
                  : 'Ready for face attendance.',
            type: 'success',
          });
          await loadBootstrap();
        } catch (err) {
          pushToast({
            title: isVi ? 'Lưu mẫu khuôn mặt thất bại' : 'Failed to enroll face',
            message: err instanceof ApiError ? err.message : undefined,
            type: 'error',
          });
        }
      } else if (currentMode === 'verify') {
        setVerifiedFace(result);
        pushToast({
          title: isVi ? 'Bước 2: Đã xác thực khuôn mặt 1:1 + Liveness ✓' : 'Step 2: 1:1 Face + Liveness verified ✓',
          message: result.distance !== undefined ? `Δ = ${result.distance.toFixed(2)}` : undefined,
          type: 'success',
        });
      }
    },
    [scannerMode, isVi, pushToast, loadBootstrap]
  );

  const handleResetOwnFace = async () => {
    try {
      await apiClient.deleteAttendanceFace();
      setVerifiedFace(null);
      pushToast({ title: isVi ? 'Đã xóa mẫu khuôn mặt của bạn' : 'Face template cleared', type: 'info' });
      await loadBootstrap();
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Error', type: 'error' });
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goal.trim().length < 3) {
      pushToast({
        title: isVi ? 'Vui lòng nhập mục tiêu công việc' : 'Please enter your session goal',
        type: 'warning',
      });
      return;
    }
    setShiftBusy(true);
    try {
      await apiClient.attendanceCheckIn({
        verificationMode: 'byod',
        department: dept,
        subteam,
        workMode,
        sessionId: selectedSessionId || undefined,
        goal: goal.trim(),
        biometricToken: biometricToken || undefined,
        faceDescriptor: verifiedFace?.descriptor,
        livenessPassed: verifiedFace?.livenessPassed,
      });
      setGoal('');
      setBiometricToken(null);
      setVerifiedFace(null);
      pushToast({
        title: isVi ? 'Check-in thành công! Chúc bạn làm việc hiệu quả.' : 'Checked in successfully!',
        type: 'success',
      });
      await loadBootstrap();
    } catch (err) {
      pushToast({
        title: isVi ? 'Check-in thất bại' : 'Check-in failed',
        message: err instanceof ApiError ? err.message : err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (worklog.trim().length < 3) {
      pushToast({
        title: isVi ? 'Vui lòng ghi nhanh kết quả công việc (Worklog)' : 'Please enter your completed worklog',
        type: 'warning',
      });
      return;
    }
    setShiftBusy(true);
    try {
      const res = await apiClient.attendanceCheckOut({
        verificationMode: 'byod',
        worklog: worklog.trim(),
        biometricToken: biometricToken || undefined,
        faceDescriptor: verifiedFace?.descriptor,
        livenessPassed: verifiedFace?.livenessPassed,
      });
      setWorklog('');
      setBiometricToken(null);
      setVerifiedFace(null);
      pushToast({
        title: isVi ? 'Check-out thành công!' : 'Checked out successfully!',
        message: isVi
          ? `Tổng thời gian ca này: ${formatDuration(res.record.durationMinutes)}`
          : `Shift duration: ${formatDuration(res.record.durationMinutes)}`,
        type: 'success',
      });
      await loadBootstrap();
    } catch (err) {
      pushToast({
        title: isVi ? 'Check-out thất bại' : 'Check-out failed',
        message: err instanceof ApiError ? err.message : err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleUnlockKiosk = async (e: React.FormEvent) => {
    e.preventDefault();
    setKioskBusy(true);
    try {
      const res = await apiClient.unlockAttendanceKiosk(kioskPinInput.trim());
      setKioskToken(res.kioskToken);
      setKioskPinInput('');
      pushToast({
        title: isVi ? 'Đã kích hoạt chế độ Kiosk Phòng Lab' : 'Lab Kiosk Mode Activated',
        type: 'success',
      });
    } catch (err) {
      pushToast({
        title: isVi ? 'Không thể mở Kiosk' : 'Could not unlock Kiosk',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setKioskBusy(false);
    }
  };

  // Full-screen Kiosk Mode overlay
  if (kioskToken) {
    return (
      <KioskModeView
        kioskToken={kioskToken}
        isVi={isVi}
        onExit={() => {
          setKioskToken(null);
          void loadBootstrap();
        }}
        onToast={pushToast}
      />
    );
  }

  return (
    <div className="f3-container pt-24 pb-20 space-y-8">
      {/* Page Hero */}
      <section
        className="rounded-3xl border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-widest border"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--accent)' }}
          >
            <span>F3DN #25152</span>
            <span>·</span>
            <span>{isVi ? 'CHẤM CÔNG & WORKLOG' : 'ATTENDANCE & WORKLOG'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: 'var(--fg)' }}>
            {isVi
              ? 'Hệ thống Chấm công Sinh trắc học (Tech & Non-Tech)'
              : 'Biometric Attendance & Worklog (Tech & Non-Tech)'}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Xác thực kép Vân tay (Passkey) + Khuôn mặt AI 100% trên trình duyệt (kèm chống giơ ảnh Liveness), hỗ trợ chế độ Cá nhân (BYOD) và Kiosk dùng chung tại phòng Lab.'
              : 'Dual-biometric Fingerprint (Passkey) + 100% on-device Face AI with liveness detection. Supports Personal (BYOD) and shared Lab Kiosk modes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            className="rounded-2xl border px-4 py-3 text-xs"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'ĐANG LÀM VIỆC' : 'ACTIVE NOW'}
            </div>
            <div className="text-xl font-bold mt-0.5 flex items-center gap-2" style={{ color: 'var(--green)' }}>
              <span className="h-2.5 w-2.5 rounded-full inline-block" style={{ background: 'var(--green)' }} />
              {data?.activeCount ?? data?.activeNow.length ?? 0}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTab('kiosk')}
            className="px-4 py-3 rounded-2xl text-xs font-bold border cursor-pointer transition hover:brightness-110"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
          >
            🖥️ {isVi ? 'Mở Kiosk Phòng Lab' : 'Open Lab Kiosk'}
          </button>
        </div>
      </section>

      {/* Main Tabs */}
      <nav className="flex flex-wrap gap-2" aria-label="Attendance sections">
        {(
          [
            { id: 'checkin', label: isVi ? '⏱️ Chấm công & Ca làm việc' : '⏱️ Check-in / Out' },
            { id: 'biometrics', label: isVi ? '🧬 Hồ sơ Ban & Sinh trắc học' : '🧬 Profile & Biometrics' },
            { id: 'kiosk', label: isVi ? '🖥️ Chế độ Kiosk Lab' : '🖥️ Lab Kiosk Mode' },
            ...(isAdmin ? [{ id: 'admin' as const, label: isVi ? '🛡️ Quản trị (Admin)' : '🛡️ Admin Dashboard' }] : []),
          ] as Array<{ id: AttendanceTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer transition"
            style={{
              background: tab === t.id ? 'var(--accent-fill)' : 'var(--bg-raised)',
              borderColor: tab === t.id ? 'var(--accent)' : 'var(--line)',
              color: tab === t.id ? 'var(--on-accent)' : 'var(--fg)',
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: CHECK-IN / CHECK-OUT */}
      {tab === 'checkin' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
          {/* Left Column: Auth / Dual Biometric / Check-in Form */}
          <div className="space-y-5">
            {!loading && !data?.authenticated ? (
              <div
                className="rounded-2xl border p-6 space-y-4 text-center"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
              >
                <h2 className="text-lg font-bold">
                  {isVi ? 'Đăng nhập tài khoản F3DN để chấm công cá nhân' : 'Sign in to your F3DN account'}
                </h2>
                <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Đăng nhập để thiết lập ban Tech / Non-Tech, đăng ký Vân tay & Khuôn mặt và ghi nhận Worklog. Nếu đang đứng tại máy Lab dùng chung, bạn có thể chuyển sang tab Kiosk.'
                    : 'Sign in to configure your Tech/Non-Tech department, enroll biometrics, and log shifts. For shared lab computers, switch to Lab Kiosk Mode.'}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    {isVi ? 'Đăng nhập / Đăng ký' : 'Sign In / Sign Up'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('kiosk')}
                    className="px-5 py-2.5 rounded-full text-xs font-semibold border cursor-pointer"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  >
                    {isVi ? 'Chuyển sang Kiosk Phòng Lab' : 'Go to Lab Kiosk'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* First-time Profile Setup Banner */}
                {me && !me.profile && (
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-2xl border p-5 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)' }}
                  >
                    <div>
                      <div className="text-xs font-mono uppercase" style={{ color: 'var(--amber)' }}>
                        {isVi ? 'BƯỚC KHỞI TẠO HỒ SƠ' : 'FIRST-TIME SETUP'}
                      </div>
                      <h2 className="text-base font-bold mt-0.5">
                        {isVi ? 'Chọn Ban (Tech / Non-Tech) & Tiểu ban của bạn' : 'Select your Department & Subteam'}
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(['tech', 'non-tech'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDept(d)}
                          className="py-2.5 rounded-xl text-xs font-bold border cursor-pointer"
                          style={{
                            background: dept === d ? 'var(--accent-fill)' : 'var(--bg-sunken)',
                            borderColor: dept === d ? 'var(--accent)' : 'var(--line)',
                            color: dept === d ? 'var(--on-accent)' : 'var(--fg)',
                          }}
                        >
                          {d === 'tech' ? (isVi ? '⚙️ Ban Tech' : '⚙️ Tech') : isVi ? '🎨 Ban Non-Tech' : '🎨 Non-Tech'}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {ATTENDANCE_SUBTEAMS[dept].map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setSubteam(st.id)}
                          className="py-2 px-3 rounded-xl text-xs font-medium border cursor-pointer text-left"
                          style={{
                            background: subteam === st.id ? 'var(--accent-soft)' : 'var(--bg-sunken)',
                            borderColor: subteam === st.id ? 'var(--accent)' : 'var(--line)',
                            color: 'var(--fg)',
                          }}
                        >
                          {isVi ? st.labelVi : st.labelEn}
                        </button>
                      ))}
                    </div>

                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer"
                      style={{ background: 'var(--green)', color: '#02122f' }}
                    >
                      {profileSaving ? '...' : isVi ? 'Lưu phân ban của tôi' : 'Save My Department'}
                    </button>
                  </form>
                )}

                {/* Dual-Biometric BYOD Verification Card */}
                {me && (
                  <div
                    className="rounded-2xl border p-5 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
                          {isVi ? 'XÁC THỰC SINH TRẮC HỌC KÉP (BYOD)' : 'DUAL-BIOMETRIC VERIFICATION (BYOD)'}
                        </div>
                        <h2 className="text-base font-bold mt-0.5">
                          {isVi ? 'Bước 1: Vân tay / Passkey → Bước 2: Khuôn mặt 1:1' : 'Step 1: Passkey → Step 2: 1:1 Face'}
                        </h2>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full text-[11px] font-mono"
                        style={{
                          background:
                            biometricToken && verifiedFace
                              ? 'rgba(125,211,176,0.2)'
                              : 'var(--bg-sunken)',
                          color: biometricToken && verifiedFace ? 'var(--green)' : 'var(--fg-faint)',
                        }}
                      >
                        {biometricToken && verifiedFace
                          ? '2/2 ✓'
                          : biometricToken || verifiedFace
                            ? '1/2'
                            : '0/2'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Step 1: Passkey / Fingerprint */}
                      <div
                        className="rounded-xl border p-3.5 space-y-2.5"
                        style={{
                          background: 'var(--bg-sunken)',
                          borderColor: biometricToken ? 'var(--green)' : 'var(--line)',
                        }}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>1. {isVi ? 'Vân tay / Passkey' : 'Fingerprint / Passkey'}</span>
                          {biometricToken && <span style={{ color: 'var(--green)' }}>✓ OK</span>}
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                          {me.passkeysCount > 0
                            ? isVi
                              ? `Đã có ${me.passkeysCount} Passkey. Quét vân tay / Windows Hello để định danh.`
                              : `${me.passkeysCount} Passkey registered. Scan fingerprint / Face ID.`
                            : isVi
                              ? 'Chưa có Passkey trên tài khoản này.'
                              : 'No Passkey enrolled yet.'}
                        </p>
                        {me.passkeysCount > 0 ? (
                          <button
                            type="button"
                            disabled={passkeyBusy}
                            onClick={handleVerifyPasskeyStep1}
                            className="w-full py-2 rounded-lg text-xs font-bold border-0 cursor-pointer"
                            style={{
                              background: biometricToken ? 'rgba(125,211,176,0.2)' : 'var(--accent-fill)',
                              color: biometricToken ? 'var(--green)' : 'var(--on-accent)',
                            }}
                          >
                            {passkeyBusy
                              ? '...'
                              : biometricToken
                                ? isVi
                                  ? 'Đã xác thực ✓ (Quét lại)'
                                  : 'Verified ✓ (Rescan)'
                                : isVi
                                  ? '👆 Quét Vân tay / Passkey'
                                  : '👆 Verify Passkey'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={passkeyBusy}
                            onClick={handleRegisterPasskey}
                            className="w-full py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                          >
                            {passkeyBusy ? '...' : isVi ? '+ Đăng ký Passkey ngay' : '+ Register Passkey'}
                          </button>
                        )}
                      </div>

                      {/* Step 2: Face AI 1:1 + Liveness */}
                      <div
                        className="rounded-xl border p-3.5 space-y-2.5"
                        style={{
                          background: 'var(--bg-sunken)',
                          borderColor: verifiedFace ? 'var(--green)' : 'var(--line)',
                        }}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>2. {isVi ? 'Khuôn mặt 1:1 + Liveness' : '1:1 Face + Liveness'}</span>
                          {verifiedFace && <span style={{ color: 'var(--green)' }}>✓ OK</span>}
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                          {me.profile?.hasFace
                            ? isVi
                              ? `Trạng thái mẫu: ${me.profile.faceStatus}. Quét camera kèm chớp mắt / quay đầu.`
                              : `Template: ${me.profile.faceStatus}. Scan with blink/head-turn liveness.`
                            : isVi
                              ? 'Chưa có mẫu khuôn mặt 128-d.'
                              : 'No 128-d face template enrolled yet.'}
                        </p>
                        {me.profile?.hasFace ? (
                          <button
                            type="button"
                            onClick={() => setScannerMode('verify')}
                            className="w-full py-2 rounded-lg text-xs font-bold border-0 cursor-pointer"
                            style={{
                              background: verifiedFace ? 'rgba(125,211,176,0.2)' : 'var(--accent-fill)',
                              color: verifiedFace ? 'var(--green)' : 'var(--on-accent)',
                            }}
                          >
                            {verifiedFace
                              ? isVi
                                ? `Đã khớp ✓ (Δ${verifiedFace.distance?.toFixed(2)})`
                                : `Matched ✓ (Δ${verifiedFace.distance?.toFixed(2)})`
                              : isVi
                                ? '📷 Quét khuôn mặt 1:1'
                                : '📷 Verify Face 1:1'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setScannerMode('enroll')}
                            className="w-full py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                          >
                            {isVi ? '+ Đăng ký khuôn mặt ngay' : '+ Enroll Face Now'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Check-in OR Active Shift Check-out Form */}
                {me && activeRecord ? (
                  <form
                    onSubmit={handleCheckOut}
                    className="rounded-2xl border p-5 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--green)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono uppercase" style={{ color: 'var(--green)' }}>
                          ● {isVi ? 'CA LÀM VIỆC ĐANG MỞ' : 'ACTIVE SHIFT IN PROGRESS'}
                        </div>
                        <h3 className="text-lg font-bold mt-0.5">
                          {activeRecord.sessionTitle || (isVi ? 'Ca làm việc tự do' : 'Flexible Shift')} ·{' '}
                          {activeRecord.workMode === 'lab' ? (isVi ? 'Tại Lab' : 'At Lab') : 'Online'}
                        </h3>
                      </div>
                      <div
                        className="font-mono text-2xl font-bold px-4 py-1.5 rounded-xl border"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--green)' }}
                      >
                        {formatElapsed(activeRecord.checkInAt, nowMs)}
                      </div>
                    </div>

                    <div
                      className="rounded-xl border p-3 text-xs space-y-1"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                    >
                      <div>
                        <b>{isVi ? 'Mục tiêu đã đặt:' : 'Session goal:'}</b> {activeRecord.goal}
                      </div>
                      <div style={{ color: 'var(--fg-faint)' }}>
                        Check-in: {new Date(activeRecord.checkInAt).toLocaleString('vi-VN')} ·{' '}
                        {activeRecord.authMethods.join(' + ')}
                      </div>
                    </div>

                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>{isVi ? 'Kết quả công việc đã hoàn thành (Worklog)' : 'Completed Worklog'}</span>
                      <textarea
                        required
                        rows={3}
                        value={worklog}
                        onChange={(e) => setWorklog(e.target.value)}
                        placeholder={
                          isVi
                            ? 'VD: Đã hoàn thành lập trình PID cho cánh tay, push code lên GitHub và test 5 lượt...'
                            : 'e.g. Completed arm PID tuning, pushed code to GitHub, ran 5 test cycles...'
                        }
                        className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={shiftBusy || worklog.trim().length < 3}
                      className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--amber)', color: '#02122f' }}
                    >
                      {shiftBusy
                        ? isVi
                          ? 'Đang Check-out...'
                          : 'Checking out...'
                        : isVi
                          ? '🏁 Check-out & Lưu Nhật ký công việc'
                          : '🏁 Check-out & Save Worklog'}
                    </button>
                  </form>
                ) : me ? (
                  <form
                    onSubmit={handleCheckIn}
                    className="rounded-2xl border p-5 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold">{isVi ? 'Bắt đầu ca làm việc (Check-in)' : 'Start Shift (Check-in)'}</h3>
                      {me.profile && (
                        <span className="text-xs font-mono" style={{ color: 'var(--accent)' }}>
                          {getDepartmentLabel(me.profile.department, isVi)} ·{' '}
                          {getSubteamLabel(me.profile.department, me.profile.subteam, isVi)}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {(['lab', 'online'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setWorkMode(m)}
                          className="py-2.5 rounded-xl text-xs font-bold border cursor-pointer"
                          style={{
                            background: workMode === m ? 'var(--accent-fill)' : 'var(--bg-sunken)',
                            borderColor: workMode === m ? 'var(--accent)' : 'var(--line)',
                            color: workMode === m ? 'var(--on-accent)' : 'var(--fg)',
                          }}
                        >
                          {m === 'lab' ? (isVi ? '🏫 Làm việc Tại Lab' : '🏫 At Lab') : isVi ? '💻 Làm việc Online' : '💻 Online'}
                        </button>
                      ))}
                    </div>

                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>{isVi ? 'Buổi họp / Buổi Lab chuẩn (hoặc Ca tự do)' : 'Standard Session (or Free Shift)'}</span>
                      <select
                        value={selectedSessionId}
                        onChange={(e) => setSelectedSessionId(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2.5 text-sm"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        <option value="">{isVi ? '— Chấm công ca tự do (linh hoạt) —' : '— Flexible / Free Shift —'}</option>
                        {availableSessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({new Date(s.startTime).toLocaleDateString('vi-VN')}{' '}
                            {new Date(s.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>{isVi ? 'Mục tiêu công việc trong buổi này' : 'Goal for this shift'}</span>
                      <textarea
                        required
                        rows={3}
                        value={goal}
                        onChange={(e) => setGoal(e.target.value)}
                        placeholder={
                          isVi
                            ? 'VD: Thiết kế poster truyền thông tuần mới / Hoàn thiện bản vẽ CAD cụm Intake...'
                            : 'e.g. Design outreach poster / Finalize CAD assembly for intake...'
                        }
                        className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={shiftBusy || goal.trim().length < 3}
                      className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--green)', color: '#02122f' }}
                    >
                      {shiftBusy
                        ? isVi
                          ? 'Đang Check-in...'
                          : 'Checking in...'
                        : isVi
                          ? '✓ Xác nhận Check-in ngay'
                          : '✓ Confirm Check-in'}
                    </button>
                  </form>
                ) : null}
              </>
            )}
          </div>

          {/* Right Column: Live Active Now + Personal History */}
          <div className="space-y-5">
            {/* Live Active Board */}
            <div
              className="rounded-2xl border p-5 space-y-3"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  {isVi ? 'Đang trong ca trực tiếp' : 'Live Active Members'} ({data?.activeCount ?? data?.activeNow.length ?? 0})
                </h3>
                <button
                  type="button"
                  onClick={() => void loadBootstrap()}
                  className="text-[11px] font-mono underline bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  {isVi ? 'Làm mới' : 'Refresh'}
                </button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {(data?.activeNow || []).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border p-3 text-xs space-y-1"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{a.displayName}</span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                        style={{ background: 'rgba(125,211,176,0.16)', color: 'var(--green)' }}
                      >
                        {a.workMode === 'lab' ? 'LAB' : 'ONLINE'}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                      {getDepartmentLabel(a.department, isVi)} · {getSubteamLabel(a.department, a.subteam, isVi)}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {a.goal}
                    </div>
                  </div>
                ))}
                {(!data?.activeNow || data.activeNow.length === 0) && (
                  <div className="text-xs py-6 text-center" style={{ color: 'var(--fg-faint)' }}>
                    {!data?.authenticated && (data?.activeCount ?? 0) > 0
                      ? isVi
                        ? 'Đăng nhập tài khoản F3DN để xem danh sách thành viên đang trong ca.'
                        : 'Sign in with your F3DN account to view active members.'
                      : isVi
                        ? 'Hiện chưa có ai đang Check-in.'
                        : 'No one is currently checked in.'}
                  </div>
                )}
              </div>
            </div>

            {/* Personal History */}
            {me && (
              <div
                className="rounded-2xl border p-5 space-y-3"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">{isVi ? 'Lịch sử ca của bạn' : 'Your Recent Shifts'}</h3>
                  <span className="text-xs font-mono font-bold" style={{ color: 'var(--accent)' }}>
                    {isVi ? 'Tổng:' : 'Total:'} {formatDuration(myTotalMinutes)}
                  </span>
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(data?.myRecords || []).slice(0, 12).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border p-3 text-xs space-y-1"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {new Date(r.checkInAt).toLocaleDateString('vi-VN')} ·{' '}
                          {new Date(r.checkInAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                          {r.status === 'active' ? 'LIVE' : formatDuration(r.durationMinutes)}
                        </span>
                      </div>
                      <div style={{ color: 'var(--fg-muted)' }}>{r.goal}</div>
                      {r.worklog && (
                        <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                          ✓ {r.worklog}
                        </div>
                      )}
                    </div>
                  ))}
                  {(!data?.myRecords || data.myRecords.length === 0) && (
                    <div className="text-xs py-6 text-center" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Chưa có ca chấm công nào.' : 'No shifts logged yet.'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PROFILE & BIOMETRICS */}
      {tab === 'biometrics' && (
        !data?.authenticated ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <p className="text-sm">{isVi ? 'Vui lòng đăng nhập để quản lý hồ sơ & sinh trắc học.' : 'Please sign in to manage biometrics.'}</p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {isVi ? 'Đăng nhập' : 'Sign In'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Department & Personal PIN */}
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border p-5 space-y-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <h2 className="text-base font-bold">
                {isVi ? 'Hồ sơ Phân ban (Tech / Non-Tech) & PIN Kiosk cá nhân' : 'Department Profile & Personal Kiosk PIN'}
              </h2>

              <div className="grid grid-cols-2 gap-2">
                {(['tech', 'non-tech'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDept(d)}
                    className="py-2.5 rounded-xl text-xs font-bold border cursor-pointer"
                    style={{
                      background: dept === d ? 'var(--accent-fill)' : 'var(--bg-sunken)',
                      borderColor: dept === d ? 'var(--accent)' : 'var(--line)',
                      color: dept === d ? 'var(--on-accent)' : 'var(--fg)',
                    }}
                  >
                    {d === 'tech' ? (isVi ? '⚙️ Ban Tech' : '⚙️ Tech') : isVi ? '🎨 Ban Non-Tech' : '🎨 Non-Tech'}
                  </button>
                ))}
              </div>

              <label className="block space-y-1 text-xs font-semibold">
                <span>{isVi ? 'Tiểu ban cụ thể' : 'Subteam'}</span>
                <select
                  value={subteam}
                  onChange={(e) => setSubteam(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                >
                  {ATTENDANCE_SUBTEAMS[dept].map((st) => (
                    <option key={st.id} value={st.id}>
                      {isVi ? st.labelVi : st.labelEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>{isVi ? 'Vai trò trong tiểu ban (tuỳ chọn)' : 'Role (optional)'}</span>
                <input
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value)}
                  placeholder={isVi ? 'VD: Subteam Lead / Thành viên' : 'e.g. Subteam Lead / Member'}
                  className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>
                  {isVi
                    ? `Mã PIN cá nhân dự phòng Kiosk (4–6 số · ${me?.profile?.hasPersonalPin ? 'Đã cài' : 'Chưa cài'})`
                    : `Personal Kiosk Fallback PIN (4–6 digits · ${me?.profile?.hasPersonalPin ? 'Set' : 'Not set'})`}
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={personalPin}
                  onChange={(e) => setPersonalPin(e.target.value.replace(/\D/g, ''))}
                  placeholder={isVi ? 'Để trống nếu giữ nguyên...' : 'Leave blank to keep...'}
                  className="w-full rounded-xl border px-3 py-2 text-sm font-mono tracking-widest outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
              </label>

              <button
                type="submit"
                disabled={profileSaving}
                className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {profileSaving ? '...' : isVi ? 'Lưu hồ sơ' : 'Save Profile'}
              </button>
            </form>

            {/* Face Template & Passkeys */}
            <div className="space-y-5">
              {/* Face 128-d Card */}
              <div
                className="rounded-2xl border p-5 space-y-3"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold">{isVi ? 'Mẫu Khuôn mặt AI (128-d)' : 'On-Device Face Template (128-d)'}</h3>
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold"
                    style={{
                      background:
                        me?.profile?.faceStatus === 'approved'
                          ? 'rgba(125,211,176,0.18)'
                          : me?.profile?.faceStatus === 'pending'
                            ? 'rgba(240,207,133,0.18)'
                            : 'var(--bg-sunken)',
                      color:
                        me?.profile?.faceStatus === 'approved'
                          ? 'var(--green)'
                          : me?.profile?.faceStatus === 'pending'
                            ? 'var(--amber)'
                            : 'var(--fg-faint)',
                    }}
                  >
                    {me?.profile?.faceStatus || 'none'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Ảnh khuôn mặt không bao giờ rời khỏi thiết bị của bạn. Trình duyệt chỉ trích xuất vector 128 chiều để so khớp 1:1 (BYOD) và 1:N (Kiosk Lab).'
                    : 'Raw photos never leave your device. Only a 128-dimensional mathematical descriptor is stored for 1:1 and 1:N matching.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setScannerMode('enroll')}
                    className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    📷 {me?.profile?.hasFace ? (isVi ? 'Cập nhật mẫu khuôn mặt' : 'Re-enroll Face') : isVi ? 'Đăng ký khuôn mặt ngay' : 'Enroll Face'}
                  </button>
                  {me?.profile?.hasFace && (
                    <button
                      type="button"
                      onClick={handleResetOwnFace}
                      className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                      style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                    >
                      {isVi ? 'Xóa mẫu khuôn mặt' : 'Reset Face'}
                    </button>
                  )}
                </div>
              </div>

              {/* Passkeys Card */}
              <div
                className="rounded-2xl border p-5 space-y-3"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold">{isVi ? 'Vân tay / Passkey (WebAuthn)' : 'Fingerprint / Passkeys'}</h3>
                  <button
                    type="button"
                    disabled={passkeyBusy}
                    onClick={handleRegisterPasskey}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold border-0 cursor-pointer"
                    style={{ background: 'var(--green)', color: '#02122f' }}
                  >
                    {passkeyBusy ? '...' : isVi ? '+ Thêm Passkey' : '+ Add Passkey'}
                  </button>
                </div>

                <div className="space-y-2">
                  {passkeys.map((pk) => (
                    <div
                      key={pk.id}
                      className="rounded-xl border px-3 py-2 flex items-center justify-between text-xs"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                    >
                      <div>
                        <div className="font-semibold">🔑 {pk.deviceName}</div>
                        <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                          {new Date(pk.createdAt).toLocaleDateString('vi-VN')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePasskey(pk.id)}
                        className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer"
                        style={{ background: 'transparent', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                      >
                        {isVi ? 'Xóa' : 'Delete'}
                      </button>
                    </div>
                  ))}
                  {passkeys.length === 0 && (
                    <div className="text-xs py-3" style={{ color: 'var(--fg-faint)' }}>
                      {isVi
                        ? 'Chưa có Passkey nào. Hãy thêm Touch ID, vân tay Android hoặc Windows Hello để chấm công nhanh.'
                        : 'No Passkeys registered yet. Add Touch ID, Android fingerprint, or Windows Hello.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* TAB 3: KIOSK UNLOCK */}
      {tab === 'kiosk' && (
        <form
          onSubmit={handleUnlockKiosk}
          className="rounded-2xl border p-6 max-w-lg mx-auto space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          <div className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            LAB KIOSK · 1:N AUTO FACE AI
          </div>
          <h2 className="text-xl font-bold">
            {isVi ? 'Kích hoạt Chế độ Kiosk tại Phòng Lab' : 'Launch Shared Lab Kiosk Mode'}
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Biến máy tính / tablet tại phòng Lab thành trạm chấm công dùng chung. Camera AI sẽ tự động nhận diện khuôn mặt 1:N kèm kiểm tra người thật (Liveness) và khóa thoát bằng mã PIN quản trị.'
              : 'Turn a shared Lab computer or tablet into a self-service attendance kiosk with automatic 1:N face recognition, liveness check, and PIN-locked exit.'}
          </p>

          <label className="block space-y-1.5 text-xs font-semibold">
            <span>
              {isVi
                ? `Nhập mã PIN Kiosk (${data?.config.hasCustomKioskPin ? 'PIN do Admin đặt' : 'Mặc định: 25152'})`
                : `Enter Kiosk Admin PIN (${data?.config.hasCustomKioskPin ? 'Admin custom PIN' : 'Default: 25152'})`}
            </span>
            <input
              type="password"
              inputMode="numeric"
              required
              value={kioskPinInput}
              onChange={(e) => setKioskPinInput(e.target.value)}
              placeholder="•••••"
              className="w-full rounded-xl border px-4 py-3 text-base font-mono tracking-widest outline-none"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            />
          </label>

          <button
            type="submit"
            disabled={kioskBusy || !kioskPinInput.trim()}
            className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            {kioskBusy ? '...' : isVi ? '🖥️ Mở khóa & Vào Chế độ Kiosk' : '🖥️ Unlock & Enter Kiosk Mode'}
          </button>
        </form>
      )}

      {/* TAB 4: ADMIN DASHBOARD */}
      {tab === 'admin' && isAdmin && (
        <AdminAttendancePanel
          isVi={isVi}
          onToast={pushToast}
          onDataChanged={() => {
            void loadBootstrap();
          }}
        />
      )}

      {/* Face Scanner Modal (Enroll / Verify 1:1) */}
      <FaceScannerModal
        open={scannerMode !== null}
        mode={scannerMode || 'enroll'}
        isVi={isVi}
        referenceDescriptor={me?.faceDescriptor}
        threshold={data?.config.faceMatchThreshold ?? 0.52}
        onSuccess={handleFaceScannerSuccess}
        onClose={() => setScannerMode(null)}
      />
    </div>
  );
};

export default AttendancePage;
