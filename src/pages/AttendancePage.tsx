import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MinimalIllust } from '../components/MinimalIllustrations';
import { useAppStore } from '../store/appStore';
import { apiClient, ApiError } from '../services/apiClient';
import {
  ATTENDANCE_SUBTEAMS,
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceBootstrapResponse,
  type AttendanceDeadlinesResponse,
  type AttendanceDepartment,
  type AttendancePasskeyItem,
  type AttendanceSetupStatus,
  type AttendanceWorkMode,
  type RecognizedIdentityResult,
} from '../types/attendance';
import { FaceScannerModal, type FaceScanResult } from '../features/attendance/FaceScannerModal';
import { KioskModeView } from '../features/attendance/KioskModeView';
import { AdminAttendancePanel } from '../features/attendance/AdminAttendancePanel';
import { IdentityRecognitionCard } from '../features/attendance/IdentityRecognitionCard';
import { DeadlinesPanel } from '../features/attendance/DeadlinesPanel';
import { BiometricManagerModal } from '../features/attendance/BiometricManagerModal';
import {
  AttendancePasskeySheet,
  type AttendancePasskeyMode,
  type AttendancePasskeyResult,
} from '../features/attendance/AttendancePasskeySheet';
import {
  AttendanceSetupU063,
  type SetupStepIndex,
} from '../features/attendance/AttendanceSetupU063';
import {
  AttendanceCalendarU431,
  formatLocalDateIso,
} from '../features/attendance/AttendanceCalendarU431';
import {
  AttendanceSessionPickerU279,
  type AttendanceTimeSlotSelection,
} from '../features/attendance/AttendanceSessionPickerU279';
import {
  AdminShieldIllust,
  BiometricVaultIllust,
  CheckinScanIllust,
  DeadlineCalendarIllust,
  KioskStandIllust,
  LockMiniIllust,
  SetupIdentityIllust,
} from '../features/attendance/AttendanceIllustrations';
import { distanceToMatchPercent } from '../features/attendance/faceEngine';

type AttendanceTab = 'checkin' | 'deadlines' | 'biometrics' | 'kiosk' | 'admin';

const MAX_SHIFT_SECONDS = 6 * 3600;

function formatElapsed(checkInIso: string, nowMs: number): string {
  const start = Date.parse(checkInIso);
  if (!Number.isFinite(start)) return '00:00:00';
  const sec = Math.min(MAX_SHIFT_SECONDS, Math.max(0, Math.floor((nowMs - start) / 1000)));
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
  const { lang, user, setAuthModalOpen, pushToast, refreshUser, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [tab, setTab] = useState<AttendanceTab>('checkin');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AttendanceBootstrapResponse | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Profile & Identity form state
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [classNameInput, setClassNameInput] = useState('');
  const [studentCodeInput, setStudentCodeInput] = useState('');
  const [dept, setDept] = useState<AttendanceDepartment>('tech');
  const [subteam, setSubteam] = useState<string>('programming');
  const [memberRole, setMemberRole] = useState('');
  const [personalPin, setPersonalPin] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Passkey list & Lucian #232 sheet state
  const [passkeys, setPasskeys] = useState<AttendancePasskeyItem[]>([]);
  const [passkeyDeviceLabel, setPasskeyDeviceLabel] = useState('');
  const [passkeySheetMode, setPasskeySheetMode] = useState<AttendancePasskeyMode | null>(null);
  const [biometricMenuOpen, setBiometricMenuOpen] = useState(false);
  const [requestedSetupStep, setRequestedSetupStep] = useState<{ step: SetupStepIndex; nonce: number } | null>(null);
  const passkeyBusy = passkeySheetMode !== null;

  const jumpToSetupStep = useCallback((step: SetupStepIndex) => {
    setTab('biometrics');
    setRequestedSetupStep((prev) => ({ step, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const consumeRequestedSetupStep = useCallback(() => {
    setRequestedSetupStep(null);
  }, []);

  // Deadlines state (Google Sheet sync)
  const [deadlinesData, setDeadlinesData] = useState<AttendanceDeadlinesResponse | null>(null);
  const [deadlinesLoading, setDeadlinesLoading] = useState(false);
  const [deadlinesSyncing, setDeadlinesSyncing] = useState(false);
  const autoRedirectedSetupRef = useRef<string | null>(null);

  // BYOD dual-biometric & live recognition result state
  const [biometricToken, setBiometricToken] = useState<string | null>(null);
  const [verifiedFace, setVerifiedFace] = useState<FaceScanResult | null>(null);
  const [recognizedIdentity, setRecognizedIdentity] = useState<RecognizedIdentityResult | null>(null);
  const [scannerMode, setScannerMode] = useState<'enroll' | 'verify' | null>(null);

  // Check-in / Check-out form
  const [entryMode, setEntryMode] = useState<'live' | 'makeup'>('live');
  const [workMode, setWorkMode] = useState<AttendanceWorkMode>('lab');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedWorkSlot, setSelectedWorkSlot] = useState<AttendanceTimeSlotSelection | null>(null);
  const [livePickerNonce, setLivePickerNonce] = useState(0);
  const [makeupPickerNonce, setMakeupPickerNonce] = useState(0);
  const [goal, setGoal] = useState('');
  const [worklog, setWorklog] = useState('');
  const [shiftBusy, setShiftBusy] = useState(false);

  // Makeup attendance form (past or today only — never future)
  const [makeupDate, setMakeupDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatLocalDateIso(d);
  });
  const [makeupStartTime, setMakeupStartTime] = useState('14:00');
  const [makeupEndTime, setMakeupEndTime] = useState('17:00');
  const [makeupGoal, setMakeupGoal] = useState('');
  const [makeupWorklog, setMakeupWorklog] = useState('');

  // Kiosk unlock state
  const [kioskPinInput, setKioskPinInput] = useState('');
  const [kioskToken, setKioskToken] = useState<string | null>(null);
  const [kioskBusy, setKioskBusy] = useState(false);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.getAttendanceBootstrap();
      setData(res);
      if (res.me) {
        if (res.me.suggestedProfile) {
          setDisplayNameInput(res.me.suggestedProfile.displayName);
          setClassNameInput(res.me.suggestedProfile.className);
          setStudentCodeInput(res.me.suggestedProfile.studentCode);
          setDept(res.me.suggestedProfile.department);
          if (res.me.profile) {
            setSubteam(res.me.profile.subteam);
            setMemberRole(res.me.profile.memberRole || '');
          } else {
            setMemberRole('');
          }
        } else if (res.me.profile) {
          setDisplayNameInput(res.me.displayName || res.me.username || '');
          setDept(res.me.profile.department);
          setSubteam(res.me.profile.subteam);
          setClassNameInput(res.me.profile.className || '');
          setStudentCodeInput(res.me.profile.studentCode || '');
          setMemberRole(res.me.profile.memberRole || '');
        } else {
          setDisplayNameInput(res.me.displayName || res.me.username || '');
          setClassNameInput('');
          setStudentCodeInput('');
          setMemberRole('');
        }
      }
      if (res.authenticated) {
        if (Array.isArray(res.me?.passkeys)) {
          setPasskeys(res.me.passkeys);
        } else {
          apiClient
            .listPasskeys()
            .then((pk) => setPasskeys(pk.passkeys || []))
            .catch(() => {});
        }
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

  const loadDeadlines = useCallback(
    async (force = false) => {
      if (force) setDeadlinesSyncing(true);
      else setDeadlinesLoading(true);
      try {
        const res = await apiClient.getAttendanceDeadlines({ force });
        setDeadlinesData(res);
        if (force) {
          pushToast({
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
        }
      } catch (err) {
        if (force) {
          pushToast({
            title: isVi ? 'Đồng bộ Deadline thất bại' : 'Failed to sync deadlines',
            message: err instanceof ApiError ? err.message : undefined,
            type: 'error',
          });
        }
      } finally {
        setDeadlinesLoading(false);
        setDeadlinesSyncing(false);
      }
    },
    [isVi, pushToast]
  );

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap, user?.id]);

  // Load deadlines once authenticated & allowed
  useEffect(() => {
    if (data?.authenticated && (data.isAllowedMember || data.isAdmin)) {
      void loadDeadlines(false);
    } else if (!data?.authenticated) {
      setDeadlinesData(null);
    }
  }, [data?.authenticated, data?.isAllowedMember, data?.isAdmin, loadDeadlines]);

  // Clear stale biometric/recognition state on logout or account switch
  useEffect(() => {
    if (!user?.id) {
      setBiometricToken(null);
      setVerifiedFace(null);
      setRecognizedIdentity(null);
      return;
    }
    setRecognizedIdentity((prev) => {
      if (prev && prev.userId !== user.id) {
        setBiometricToken(null);
        setVerifiedFace(null);
        return null;
      }
      return prev;
    });
  }, [user?.id]);

  // Keep recognized identity card synced after Display Name / Dept / Subteam updates
  useEffect(() => {
    const currentMe = data?.me;
    if (!currentMe) return;
    setRecognizedIdentity((prev) => {
      if (!prev || prev.userId !== currentMe.userId) return prev;
      return {
        ...prev,
        displayName: currentMe.displayName,
        username: currentMe.username,
        avatarUrl: currentMe.avatarUrl,
        department: currentMe.profile?.department || prev.department,
        subteam: currentMe.profile?.subteam || prev.subteam,
        className: currentMe.profile?.className ?? prev.className,
        studentCode: currentMe.profile?.studentCode ?? prev.studentCode,
        memberRole: currentMe.profile?.memberRole ?? prev.memberRole,
        hasActiveShift: Boolean(data?.activeRecord),
        activeShiftGoal: data?.activeRecord?.goal,
      };
    });
  }, [
    data?.me?.userId,
    data?.me?.displayName,
    data?.me?.username,
    data?.me?.avatarUrl,
    data?.me?.profile?.department,
    data?.me?.profile?.subteam,
    data?.me?.profile?.className,
    data?.me?.profile?.studentCode,
    data?.me?.profile?.memberRole,
    data?.activeRecord?.id,
    data?.activeRecord?.goal,
  ]);

  // Live timer while user has an active shift (auto-reloads once shift exceeds 6h cap)
  useEffect(() => {
    if (data?.activeRecord) {
      const startMs = Date.parse(data.activeRecord.checkInAt);
      let reloadedForCap = false;
      setNowMs(Date.now());
      const id = window.setInterval(() => {
        const cur = Date.now();
        setNowMs(cur);
        if (!reloadedForCap && Number.isFinite(startMs) && cur - startMs >= MAX_SHIFT_SECONDS * 1000) {
          reloadedForCap = true;
          void loadBootstrap();
        }
      }, 1000);
      return () => window.clearInterval(id);
    }
    if (entryMode === 'makeup') {
      setNowMs(Date.now());
      const id = window.setInterval(() => setNowMs(Date.now()), 15000);
      return () => window.clearInterval(id);
    }
    return undefined;
  }, [data?.activeRecord, entryMode, loadBootstrap]);

  // Keep subteam valid when switching department
  useEffect(() => {
    const options = ATTENDANCE_SUBTEAMS[dept];
    if (!options.some((o) => o.id === subteam)) {
      setSubteam(options[0].id);
    }
  }, [dept, subteam]);

  const isAdmin = Boolean(data?.isAdmin || user?.role === 'admin' || user?.isOwner);
  const isAllowedMember = Boolean(data?.isAllowedMember || isAdmin);
  const me = data?.me || null;
  const isOfficialEmailLocked = Boolean(me?.suggestedProfile);
  const activeRecord = data?.activeRecord || null;

  const setupStatus: AttendanceSetupStatus | null = useMemo(() => {
    if (!me || !isAllowedMember) return null;
    if (data?.setupStatus) return data.setupStatus;
    const hasProfile = Boolean(me.profile);
    const faceRejected = me.profile?.faceStatus === 'rejected';
    const facePendingApproval =
      Boolean(me.profile?.hasFace) &&
      !faceRejected &&
      Boolean(data?.config.requireFaceApproval) &&
      me.profile?.faceStatus !== 'approved';
    const hasFace = Boolean(me.profile?.hasFace) && !faceRejected && !facePendingApproval;
    const hasPasskey = (me.passkeysCount || passkeys.length) > 0;
    const missing: AttendanceSetupStatus['missing'] = [];
    if (!hasProfile) missing.push('profile');
    if (!hasFace) missing.push('face');
    if (!hasPasskey) missing.push('passkey');
    return {
      isComplete: missing.length === 0,
      hasProfile,
      hasFace,
      facePendingApproval,
      faceRejected,
      hasPasskey,
      missing,
    };
  }, [me, isAllowedMember, data?.setupStatus, data?.config.requireFaceApproval, passkeys.length]);

  const mustCompleteSetup = Boolean(
    data?.authenticated && isAllowedMember && setupStatus && !setupStatus.isComplete
  );

  // Auto-open Setup tab once per login when mandatory Setup is incomplete
  useEffect(() => {
    if (!data?.authenticated || !me) {
      autoRedirectedSetupRef.current = null;
      return;
    }
    if (mustCompleteSetup && !activeRecord && autoRedirectedSetupRef.current !== me.userId) {
      autoRedirectedSetupRef.current = me.userId;
      setTab('biometrics');
    }
  }, [data?.authenticated, me, mustCompleteSetup, activeRecord]);

  const urgentDeadlinesCount = (deadlinesData?.summary.overdue ?? 0) + (deadlinesData?.summary.dueSoon ?? 0);

  const availableSessions = useMemo(() => {
    const list = data?.sessions || [];
    const myDept = me?.profile?.department || dept;
    return list.filter((s) => s.departmentScope === 'all' || s.departmentScope === myDept);
  }, [data?.sessions, me?.profile?.department, dept]);

  const myTotalMinutes = useMemo(
    () => (data?.myRecords || []).reduce((acc, r) => acc + (r.durationMinutes || 0), 0),
    [data?.myRecords]
  );

  const handleSaveProfile = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    const cleanName = displayNameInput.trim() || me?.displayName || '';
    setProfileSaving(true);
    try {
      const res = await apiClient.updateAttendanceProfile({
        displayName: cleanName || undefined,
        department: dept,
        subteam,
        className: classNameInput.trim(),
        studentCode: studentCodeInput.trim(),
        memberRole: memberRole.trim(),
        personalPin: personalPin.trim() ? personalPin.trim() : undefined,
      });
      const savedDept = res.profile?.department || dept;
      const savedSubteam = res.profile?.subteam || subteam;
      setPersonalPin('');
      pushToast({
        title: isVi ? 'Đã lưu danh tính & hồ sơ chấm công' : 'Identity & attendance profile saved',
        message: `${res.displayName || cleanName || me?.displayName || ''} · ${getDepartmentLabel(savedDept, isVi)} · ${getSubteamLabel(savedDept, savedSubteam, isVi)}`,
        type: 'success',
      });
      await refreshUser();
      await loadBootstrap();
      return true;
    } catch (err) {
      pushToast({
        title: isVi ? 'Lưu hồ sơ thất bại' : 'Failed to save profile',
        message: err instanceof ApiError ? err.message : undefined,
        type: 'error',
      });
      return false;
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRegisterPasskey = () => {
    setPasskeySheetMode('register');
  };

  const handleDeletePasskey = async (id: string) => {
    try {
      await apiClient.deleteAttendancePasskey(id);
      pushToast({ title: isVi ? 'Đã xóa Passkey' : 'Passkey removed', type: 'info' });
      await refreshUser();
      await loadBootstrap();
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Error', type: 'error' });
    }
  };

  const handleOneTouchPasskeyIdentify = () => {
    setPasskeySheetMode('identify');
  };

  const handleVerifyPasskeyStep1 = () => {
    setPasskeySheetMode('verify');
  };

  const handlePasskeySheetComplete = useCallback(
    async (result: AttendancePasskeyResult) => {
      setPasskeySheetMode(null);

      if (result.kind === 'register') {
        setPasskeyDeviceLabel('');
        const memberName = (me?.displayName || user?.displayName || '').trim();
        const toastMsg =
          memberName && !result.deviceName.toLowerCase().startsWith(memberName.toLowerCase())
            ? `${memberName} · ${result.deviceName}`
            : result.deviceName;
        pushToast({
          title: isVi ? 'Đã đăng ký Vân tay / Passkey thành công!' : 'Passkey registered successfully!',
          message: toastMsg,
          type: 'success',
        });
        await refreshUser();
        await loadBootstrap();
        return;
      }

      const vu = result.verifiedUser;
      setBiometricToken(result.biometricToken);
      setRecognizedIdentity({
        userId: vu.id,
        username: vu.username,
        displayName: vu.displayName,
        avatarUrl: vu.avatarUrl,
        department: vu.department,
        subteam: vu.subteam,
        className: vu.className,
        studentCode: vu.studentCode,
        memberRole: vu.memberRole,
        method: 'passkey',
        deviceName: vu.deviceName,
        hasActiveShift: vu.hasActiveShift ?? Boolean(activeRecord),
        activeShiftGoal: vu.activeShift?.goal || activeRecord?.goal,
        recognizedAt: new Date().toISOString(),
      });
      pushToast({
        title:
          result.mode === 'identify'
            ? isVi
              ? `Xin chào, ${vu.displayName}!`
              : `Welcome, ${vu.displayName}!`
            : isVi
              ? `Đã nhận diện: ${vu.displayName} (Passkey ✓)`
              : `Verified: ${vu.displayName} (Passkey ✓)`,
        message: `${getDepartmentLabel(vu.department, isVi)} · ${getSubteamLabel(vu.department, vu.subteam, isVi)} · Passkey ✓`,
        type: 'success',
      });
      if (result.mode === 'identify') {
        await refreshUser();
        await loadBootstrap();
      }
    },
    [isVi, pushToast, me?.displayName, user?.displayName, refreshUser, loadBootstrap, activeRecord]
  );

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
                  ? `${me?.displayName || ''} đã sẵn sàng quét khuôn mặt ra tên.`
                  : `${me?.displayName || ''} is ready for face recognition.`,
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
        const pct =
          result.matchPercent ??
          (result.distance !== undefined ? distanceToMatchPercent(result.distance) : 95);
        if (me) {
          setRecognizedIdentity({
            userId: me.userId,
            username: me.username,
            displayName: me.displayName,
            avatarUrl: me.avatarUrl,
            department: me.profile?.department || dept,
            subteam: me.profile?.subteam || subteam,
            className: me.profile?.className || me.suggestedProfile?.className,
            studentCode: me.profile?.studentCode || me.suggestedProfile?.studentCode,
            memberRole: me.profile?.memberRole,
            method: 'face-1to1',
            matchPercent: pct,
            faceDistance: result.distance,
            livenessPassed: result.livenessPassed,
            hasActiveShift: Boolean(activeRecord),
            activeShiftGoal: activeRecord?.goal,
            recognizedAt: new Date().toISOString(),
          });
        }
        pushToast({
          title: isVi
            ? `Đã nhận diện: ${me?.displayName || 'Thành viên F3DN'} (${pct}%) ✓`
            : `Recognized: ${me?.displayName || 'F3DN Member'} (${pct}%) ✓`,
          message:
            result.distance !== undefined
              ? `${getDepartmentLabel(me?.profile?.department || dept, isVi)} · Δ${result.distance.toFixed(2)} · Liveness ✓`
              : undefined,
          type: 'success',
        });
      }
    },
    [scannerMode, isVi, pushToast, loadBootstrap, me, dept, subteam, activeRecord]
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
      const trimmedGoal = goal.trim();
      const slotPrefix =
        !selectedSessionId && selectedWorkSlot?.startTime && selectedWorkSlot?.endTime
          ? `[${selectedWorkSlot.startTime}–${selectedWorkSlot.endTime}] `
          : '';
      const hasTimePrefix = /^\[\d{2}:\d{2}\s*[–-]\s*\d{2}:\d{2}\]/.test(trimmedGoal);
      const finalGoal = slotPrefix && !hasTimePrefix ? `${slotPrefix}${trimmedGoal}` : trimmedGoal;

      await apiClient.attendanceCheckIn({
        verificationMode: 'byod',
        department: dept,
        subteam,
        workMode,
        sessionId: selectedSessionId || undefined,
        goal: finalGoal,
        biometricToken: biometricToken || undefined,
        faceDescriptor: verifiedFace?.descriptor,
        livenessPassed: verifiedFace?.livenessPassed,
      });
      setGoal('');
      setSelectedSessionId('');
      setSelectedWorkSlot(null);
      setLivePickerNonce((n) => n + 1);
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

  const makeupPreview = useMemo(() => {
    const startDate = new Date(`${makeupDate}T${makeupStartTime}:00`);
    const endDate = new Date(`${makeupDate}T${makeupEndTime}:00`);
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      return {
        isValid: false,
        isFuture: false,
        isInvalidOrder: false,
        isInvalidDuration: false,
        durationMinutes: 0,
        canSubmit: false,
        checkInIso: '',
        checkOutIso: '',
      };
    }
    const toleranceMs = 2 * 60 * 1000;
    const isFuture = startMs > nowMs + toleranceMs || endMs > nowMs + toleranceMs;
    const isInvalidOrder = endMs <= startMs;
    const diffMs = endMs - startMs;
    const durationMinutes = isInvalidOrder ? 0 : Math.round(diffMs / 60000);
    const isInvalidDuration = !isInvalidOrder && (diffMs < 5 * 60 * 1000 || diffMs > 16 * 60 * 60 * 1000);
    return {
      isValid: true,
      isFuture,
      isInvalidOrder,
      isInvalidDuration,
      durationMinutes,
      canSubmit: !isFuture && !isInvalidOrder && !isInvalidDuration,
      checkInIso: startDate.toISOString(),
      checkOutIso: endDate.toISOString(),
    };
  }, [makeupDate, makeupStartTime, makeupEndTime, nowMs]);

  const hasMakeupBiometric = Boolean(biometricToken || (verifiedFace && verifiedFace.livenessPassed));

  const handleMakeupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasMakeupBiometric) {
      pushToast({
        title: isVi ? 'Cần xác thực sinh trắc học trước khi chấm bù' : 'Biometric verification required',
        message: isVi
          ? 'Vui lòng xác thực Vân tay / Passkey hoặc Quét khuôn mặt 1:1 + Liveness ở khung phía trên.'
          : 'Please verify with Passkey or 1:1 Face + Liveness above first.',
        type: 'warning',
      });
      return;
    }
    if (!makeupPreview.canSubmit) {
      pushToast({
        title: makeupPreview.isFuture
          ? isVi
            ? 'Không thể chấm công trước ngày (tương lai)'
            : 'Cannot log future date/time'
          : makeupPreview.isInvalidOrder
            ? isVi
              ? 'Giờ kết thúc phải lớn hơn giờ bắt đầu'
              : 'End time must be after start time'
            : isVi
              ? 'Thời lượng chấm bù phải từ 5 phút đến 16 giờ'
              : 'Duration must be between 5 minutes and 16 hours',
        type: 'warning',
      });
      return;
    }
    if (makeupGoal.trim().length < 3 || makeupWorklog.trim().length < 3) {
      pushToast({
        title: isVi ? 'Vui lòng nhập đầy đủ Mục tiêu & Kết quả công việc' : 'Please fill in both Goal and Worklog',
        type: 'warning',
      });
      return;
    }

    setShiftBusy(true);
    try {
      const res = await apiClient.attendanceMakeup({
        department: dept,
        subteam,
        workMode,
        sessionId: selectedSessionId || undefined,
        checkInAt: makeupPreview.checkInIso,
        checkOutAt: makeupPreview.checkOutIso,
        goal: makeupGoal.trim(),
        worklog: makeupWorklog.trim(),
        biometricToken: biometricToken || undefined,
        faceDescriptor: verifiedFace?.descriptor,
        livenessPassed: verifiedFace?.livenessPassed,
      });
      setMakeupGoal('');
      setMakeupWorklog('');
      setSelectedSessionId('');
      setMakeupPickerNonce((n) => n + 1);
      setBiometricToken(null);
      setVerifiedFace(null);
      pushToast({
        title: isVi ? 'Chấm công bù thành công!' : 'Makeup shift logged!',
        message: isVi
          ? `Đã ghi nhận ${formatDuration(res.record.durationMinutes)} cho ngày ${new Date(res.record.checkInAt).toLocaleDateString('vi-VN')}.`
          : `Logged ${formatDuration(res.record.durationMinutes)} for ${new Date(res.record.checkInAt).toLocaleDateString('en-US')}.`,
        type: 'success',
      });
      await loadBootstrap();
    } catch (err) {
      pushToast({
        title: isVi ? 'Chấm công bù thất bại' : 'Makeup submission failed',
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
        className="rounded-3xl border p-6 sm:p-8 flex flex-col gap-5"
        style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-2 min-w-0 flex-1 max-w-3xl">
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

          <div
            className="rounded-2xl border px-4 py-3 text-xs shrink-0 self-start"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
          >
            <div className="font-mono text-[10px] uppercase whitespace-nowrap" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'ĐANG LÀM VIỆC' : 'ACTIVE NOW'}
            </div>
            <div className="text-xl font-bold mt-0.5 flex items-center gap-2" style={{ color: 'var(--green)' }}>
              <span className="h-2.5 w-2.5 rounded-full inline-block" style={{ background: 'var(--green)' }} />
              {data?.activeCount ?? data?.activeNow.length ?? 0}
            </div>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2.5 pt-4 border-t"
          style={{ borderColor: 'var(--line)' }}
        >
          {me && isAllowedMember && (
            <button
              type="button"
              onClick={() => setBiometricMenuOpen(true)}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold border cursor-pointer transition hover:brightness-110 inline-flex items-center gap-2"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            >
              <BiometricVaultIllust size={18} />
              <span>{isVi ? 'Quản lý Passkey & Khuôn mặt' : 'Manage Passkeys & Face'}</span>
            </button>
          )}

          {(!data?.authenticated || isAllowedMember) && (
            <button
              type="button"
              onClick={() => setTab('biometrics')}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 inline-flex items-center gap-2"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              <SetupIdentityIllust size={18} />
              <span>{isVi ? 'Setup Khuôn mặt & Passkey' : 'Setup Face & Passkey'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('team')}
            className="px-4 py-2.5 rounded-2xl text-xs font-bold border cursor-pointer transition hover:brightness-110 inline-flex items-center gap-2"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            <span>{isVi ? 'Quản lý đội & Lịch tuần →' : 'Team Hub & Schedule →'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('kiosk')}
            className="px-4 py-2.5 rounded-2xl text-xs font-bold border cursor-pointer transition hover:brightness-110 inline-flex items-center gap-2"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
          >
            <KioskStandIllust size={18} />
            <span>{isVi ? 'Mở Kiosk Phòng Lab' : 'Open Lab Kiosk'}</span>
          </button>
        </div>
      </section>

      {/* Setup Readiness Strip (Lucian #063 3-segment progress + chips) */}
      {me && isAllowedMember && setupStatus && (
        <div className="u063-strip">
          <div className="u063-strip-top">
            <div className="flex flex-wrap items-center gap-3">
              <div className="u063-strip-bars" aria-hidden="true">
                {[
                  setupStatus.hasProfile
                    ? { bg: 'var(--green)', scale: 1 }
                    : { bg: 'var(--amber)', scale: 0 },
                  setupStatus.faceRejected
                    ? { bg: 'var(--danger)', scale: 0.75 }
                    : setupStatus.facePendingApproval
                      ? { bg: 'var(--amber)', scale: 0.75 }
                      : setupStatus.hasFace
                        ? { bg: 'var(--green)', scale: 1 }
                        : { bg: 'transparent', scale: 0 },
                  setupStatus.hasPasskey
                    ? { bg: 'var(--green)', scale: 1 }
                    : { bg: 'transparent', scale: 0 },
                ].map((seg, i) => (
                  <div key={i} className="u063-strip-seg">
                    <span
                      style={{
                        background: seg.bg,
                        transform: `scaleX(${seg.scale})`,
                      }}
                    />
                  </div>
                ))}
              </div>
              <span
                className="text-[11px] font-mono uppercase tracking-wider font-bold"
                style={{ color: setupStatus.isComplete ? 'var(--green)' : 'var(--amber)' }}
              >
                {setupStatus.isComplete
                  ? isVi
                    ? 'SETUP 3/3 · SẴN SÀNG CHẤM CÔNG'
                    : 'SETUP 3/3 · READY TO CHECK IN'
                  : isVi
                    ? `SETUP ${3 - setupStatus.missing.length}/3 · CẦN HOÀN TẤT`
                    : `SETUP ${3 - setupStatus.missing.length}/3 · ACTION NEEDED`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setBiometricMenuOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                <BiometricVaultIllust size={15} />
                <span>{isVi ? 'Quản lý / Xóa' : 'Manage / Delete'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('biometrics')}
                className="text-xs font-mono font-semibold underline bg-transparent border-0 cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {isVi ? 'Mở thẻ Setup 3 bước →' : 'Open 3-step Setup →'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => jumpToSetupStep(0)}
              className={`u063-chip ${setupStatus.hasProfile ? 'is-done' : ''}`}
            >
              <span className="u063-chip-badge" aria-hidden="true">
                {setupStatus.hasProfile ? (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path d="M2.2 6.3L4.7 8.8L9.8 3.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  '1'
                )}
              </span>
              <span>{me.displayName}</span>
              {(me.profile?.className || me.profile?.studentCode) && (
                <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                  {[me.profile.className, me.profile.studentCode].filter(Boolean).join(' · ')}
                </span>
              )}
              <span className="u063-chip-sub">
                · {me.profile ? getDepartmentLabel(me.profile.department, isVi) : isVi ? 'Chưa chọn ban' : 'No dept'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => jumpToSetupStep(1)}
              className={`u063-chip ${
                setupStatus.faceRejected
                  ? 'is-rejected'
                  : setupStatus.facePendingApproval
                    ? 'is-pending'
                    : setupStatus.hasFace
                      ? 'is-done'
                      : ''
              }`}
            >
              <span className="u063-chip-badge" aria-hidden="true">
                {setupStatus.hasFace ? (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path d="M2.2 6.3L4.7 8.8L9.8 3.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : setupStatus.faceRejected ? (
                  '!'
                ) : (
                  '2'
                )}
              </span>
              <span>{isVi ? 'Khuôn mặt AI' : 'Face AI'}</span>
              <span className="u063-chip-sub">
                ·{' '}
                {me.profile?.hasFace
                  ? me.profile.faceStatus === 'rejected'
                    ? isVi
                      ? 'Quét lại'
                      : 'Re-enroll'
                    : me.profile.faceStatus === 'pending'
                      ? isVi
                        ? 'Chờ duyệt'
                        : 'Pending'
                      : isVi
                        ? 'Sẵn sàng'
                        : 'Ready'
                  : isVi
                    ? 'Chưa quét'
                    : 'Enroll'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => jumpToSetupStep(2)}
              className={`u063-chip ${setupStatus.hasPasskey ? 'is-done' : ''}`}
            >
              <span className="u063-chip-badge" aria-hidden="true">
                {setupStatus.hasPasskey ? (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path d="M2.2 6.3L4.7 8.8L9.8 3.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  '3'
                )}
              </span>
              <span>{isVi ? 'Vân tay Passkey' : 'Passkey'}</span>
              <span className="u063-chip-sub">
                · {me.passkeysCount > 0 ? `${me.passkeysCount} ${isVi ? 'thiết bị' : 'keys'}` : isVi ? 'Chưa thêm' : 'Add'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Main Tabs — Minimal Duotone SVG Illustrations */}
      <nav className="flex flex-wrap gap-2" aria-label="Attendance sections">
        {(
          [
            {
              id: 'checkin',
              label: isVi ? 'Chấm công & Quét tên' : 'Check-in & Scan',
              illust: <CheckinScanIllust size={20} className="shrink-0" />,
              badge:
                mustCompleteSetup && !activeRecord ? (
                  <LockMiniIllust size={12} />
                ) : undefined,
            },
            {
              id: 'deadlines',
              label: isVi ? 'Deadline' : 'Deadlines',
              illust: <DeadlineCalendarIllust size={20} className="shrink-0" />,
              badge: urgentDeadlinesCount > 0 ? String(urgentDeadlinesCount) : undefined,
            },
            {
              id: 'biometrics',
              label: isVi ? 'Setup Khuôn mặt, Passkey & Hồ sơ' : 'Face, Passkey & Profile Setup',
              illust: <SetupIdentityIllust size={20} className="shrink-0" />,
              badge: mustCompleteSetup ? `${3 - (setupStatus?.missing.length ?? 0)}/3` : undefined,
            },
            {
              id: 'kiosk',
              label: isVi ? 'Chế độ Kiosk Lab (1:N)' : 'Lab Kiosk Mode (1:N)',
              illust: <KioskStandIllust size={20} className="shrink-0" />,
            },
            ...(isAdmin
              ? [
                  {
                    id: 'admin' as const,
                    label: isVi ? 'Quản trị (Admin)' : 'Admin Dashboard',
                    illust: <AdminShieldIllust size={20} className="shrink-0" />,
                  },
                ]
              : []),
          ] as Array<{ id: AttendanceTab; label: string; illust: React.ReactNode; badge?: React.ReactNode }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer transition inline-flex items-center gap-2"
            style={{
              background: tab === t.id ? 'var(--accent-fill)' : 'var(--bg-raised)',
              borderColor: tab === t.id ? 'var(--accent)' : 'var(--line)',
              color: tab === t.id ? 'var(--on-accent)' : 'var(--fg)',
            }}
          >
            {t.illust}
            <span>{t.label}</span>
            {t.badge && (
              <span
                className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                style={{
                  background:
                    tab === t.id
                      ? 'rgba(0,0,0,0.22)'
                      : t.id === 'deadlines'
                        ? 'rgba(242,139,130,0.22)'
                        : 'rgba(240,207,133,0.22)',
                  color:
                    tab === t.id
                      ? 'var(--on-accent)'
                      : t.id === 'deadlines'
                        ? 'var(--danger)'
                        : 'var(--amber)',
                }}
              >
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* TAB 1: CHECK-IN / CHECK-OUT */}
      {tab === 'checkin' && (
        data?.authenticated && !isAllowedMember ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-4 max-w-xl mx-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)' }}
          >
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider border"
              style={{ background: 'rgba(240,207,133,0.14)', borderColor: 'var(--amber)', color: 'var(--amber)' }}
            >
              <LockMiniIllust size={13} />
              <span>{isVi ? 'CHƯA ĐƯỢC CẤP QUYỀN CHẤM CÔNG' : 'ATTENDANCE ACCESS REQUIRED'}</span>
            </div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
              {isVi
                ? 'Tài khoản của bạn chưa có trong danh sách chấm công'
                : 'Your account is not in the attendance roster yet'}
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Tài khoản của bạn chưa được Admin thêm vào danh sách chấm công F3DN. Vui lòng liên hệ Leader/Admin để được thêm vào danh sách.'
                : 'Your account has not been added to the F3DN attendance roster by an Admin. Please contact a Leader/Admin to be added to the list.'}
            </p>
            {me && (
              <div
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-mono"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
              >
                <span>{me.displayName}</span>
                <span style={{ color: 'var(--fg-faint)' }}>·</span>
                <span>@{me.username}</span>
              </div>
            )}
            <div className="pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadBootstrap()}
                className="px-5 py-2.5 rounded-full text-xs font-semibold border cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                ↻ {loading ? (isVi ? 'Đang kiểm tra...' : 'Checking...') : isVi ? 'Kiểm tra lại quyền' : 'Re-check access'}
              </button>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
          {/* Left Column: Auth / Dual Biometric / Check-in Form */}
          <div className="space-y-5">
            {!loading && !data?.authenticated ? (
              <div
                className="rounded-2xl border p-6 space-y-4 text-center"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
              >
                <h2 className="text-lg font-bold">
                  {isVi ? 'Chạm Vân tay 1 chạm ra tên hoặc đăng nhập F3DN' : '1-Touch Passkey Identify or Sign In'}
                </h2>
                <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Nếu bạn đã cài Passkey / Vân tay trên thiết bị này, bấm nút bên dưới để tự nhận diện ra đúng Tên + Ban và vào thẳng màn hình Check-in. Hoặc đăng nhập để vào khu vực Setup Khuôn mặt & Passkey.'
                    : 'Already enrolled a Passkey on this device? Tap below to identify yourself instantly and jump straight into Check-in. Or sign in to set up your Name, Face AI, and Passkey.'}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    disabled={passkeyBusy}
                    onClick={() => void handleOneTouchPasskeyIdentify()}
                    className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
                    style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                  >
                    {passkeyBusy
                      ? isVi
                        ? 'Đang quét Vân tay...'
                        : 'Scanning Passkey...'
                      : isVi
                        ? 'Quét Vân tay / Passkey 1 chạm ra tên'
                        : '1-Touch Passkey Identify'}
                  </button>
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
                    {isVi ? 'Kiosk Phòng Lab (1:N)' : 'Lab Kiosk (1:N)'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Prominent Live Recognition Card whenever Face or Passkey is scanned */}
                {recognizedIdentity && (
                  <IdentityRecognitionCard
                    identity={{
                      ...recognizedIdentity,
                      hasActiveShift: Boolean(activeRecord),
                    }}
                    isVi={isVi}
                    dismissLabel={isVi ? 'Ẩn thẻ' : 'Dismiss'}
                    onDismiss={() => setRecognizedIdentity(null)}
                  />
                )}

                {/* First-time Profile Setup Banner */}
                {me && !me.profile && (
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-2xl border p-5 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)' }}
                  >
                    <div>
                      <div className="text-xs font-mono uppercase" style={{ color: 'var(--amber)' }}>
                        {isVi ? 'BƯỚC KHỞI TẠO DANH TÍNH' : 'FIRST-TIME IDENTITY SETUP'}
                      </div>
                      <h2 className="text-base font-bold mt-0.5">
                        {isVi
                          ? 'Xác nhận Họ tên, Lớp, Mã HS & Ban (Tech / Non-Tech)'
                          : 'Confirm your Name, Class, Student ID & Department'}
                      </h2>
                    </div>

                    {me.suggestedProfile && (
                      <div
                        className="rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                        style={{
                          background: 'rgba(125,211,176,0.12)',
                          borderColor: 'var(--green)',
                          color: 'var(--fg)',
                        }}
                      >
                        <div>
                          <span className="font-bold" style={{ color: 'var(--green)' }}>
                            <MinimalIllust name="lock" size={14} /> {isVi ? 'Đã khóa danh tính FTC chính thức theo email:' : 'Locked to official FTC member by email:'}
                          </span>{' '}
                          <span className="font-semibold">{me.suggestedProfile.displayName}</span> ·{' '}
                          <span className="font-mono">{me.suggestedProfile.className} · {me.suggestedProfile.studentCode}</span> ·{' '}
                          <span>{getDepartmentLabel(me.suggestedProfile.department, isVi)}</span>
                        </div>
                      </div>
                    )}

                    {/* Locked Read-Only Identity Summary */}
                    <div
                      className="rounded-xl border p-3.5 space-y-2.5"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span style={{ color: 'var(--fg-faint)' }}>
                          <MinimalIllust name="lock" size={14} /> {isVi ? 'DANH TÍNH NHẬN DIỆN (CHỈ ĐỌC · KHÔNG SỬA TAY)' : 'RECOGNITION IDENTITY (READ-ONLY)'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="col-span-2 rounded-lg border px-3 py-2" style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}>
                          <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Họ và tên' : 'Full Name'}
                          </div>
                          <div className="font-semibold mt-0.5">{displayNameInput.trim() || me.displayName || me.username || '—'}</div>
                        </div>
                        <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}>
                          <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Lớp' : 'Class'}
                          </div>
                          <div className="font-mono font-semibold mt-0.5">{classNameInput.trim() || '—'}</div>
                        </div>
                        <div className="rounded-lg border px-3 py-2" style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}>
                          <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Mã học sinh' : 'Student ID'}
                          </div>
                          <div className="font-mono font-semibold mt-0.5">{studentCodeInput.trim() || '—'}</div>
                        </div>
                        <div className="col-span-2 rounded-lg border px-3 py-2 flex items-center justify-between" style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}>
                          <span className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                            {isVi ? 'Ban chính thức' : 'Department'}
                          </span>
                          <span className="font-bold" style={{ color: 'var(--accent)' }}>
                            {isOfficialEmailLocked || studentCodeInput.trim() || me.profile
                              ? dept === 'tech'
                                ? isVi
                                  ? 'Ban Tech'
                                  : 'Tech'
                                : isVi
                                  ? 'Ban Non-Tech'
                                  : 'Non-Tech'
                              : '—'}
                          </span>
                        </div>
                      </div>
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
                      style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                    >
                      {profileSaving ? '...' : isVi ? 'Xác nhận danh tính & lưu tiểu ban' : 'Confirm Identity & Save Subteam'}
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
                                  ? 'Quét Vân tay / Passkey'
                                  : 'Verify Passkey'}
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
                        {me.profile?.hasFace && me.profile.faceStatus !== 'rejected' ? (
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
                                ? `Đã khớp ${verifiedFace.matchPercent ?? distanceToMatchPercent(verifiedFace.distance ?? 0)}% ✓ (${me.displayName})`
                                : `Matched ${verifiedFace.matchPercent ?? distanceToMatchPercent(verifiedFace.distance ?? 0)}% ✓`
                              : isVi
                                ? 'Quét khuôn mặt 1:1 ra tên'
                                : 'Scan Face 1:1'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setScannerMode('enroll')}
                            className="w-full py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                            style={{
                              background: 'var(--bg-raised)',
                              borderColor: me.profile?.faceStatus === 'rejected' ? 'var(--danger)' : 'var(--accent)',
                              color: me.profile?.faceStatus === 'rejected' ? 'var(--danger)' : 'var(--fg)',
                            }}
                          >
                            {me.profile?.faceStatus === 'rejected'
                              ? isVi
                                ? '↻ Mẫu bị từ chối — Đăng ký lại'
                                : '↻ Rejected — Re-enroll Face'
                              : isVi
                                ? '+ Đăng ký khuôn mặt ngay'
                                : '+ Enroll Face Now'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Mode Switcher: Live Shift vs Past-Only Makeup */}
                {me && !mustCompleteSetup && (
                  <div
                    className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl border"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                    role="tablist"
                    aria-label={isVi ? 'Chế độ chấm công' : 'Attendance entry mode'}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={entryMode === 'live'}
                      onClick={() => {
                        if (entryMode !== 'live') {
                          setEntryMode('live');
                          setSelectedSessionId('');
                          setSelectedWorkSlot(null);
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5"
                      style={{
                        background: entryMode === 'live' ? 'var(--accent-fill)' : 'transparent',
                        borderColor: entryMode === 'live' ? 'var(--accent)' : 'transparent',
                        color: entryMode === 'live' ? 'var(--on-accent)' : 'var(--fg-muted)',
                      }}
                    >
                      <span>●</span>
                      <span>{isVi ? 'Chấm công trực tiếp (Hôm nay)' : 'Live Check-in (Today)'}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={entryMode === 'makeup'}
                      onClick={() => {
                        if (entryMode !== 'makeup') {
                          setEntryMode('makeup');
                          setSelectedSessionId('');
                          setSelectedWorkSlot(null);
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5"
                      style={{
                        background: entryMode === 'makeup' ? 'var(--accent-fill)' : 'transparent',
                        borderColor: entryMode === 'makeup' ? 'var(--accent)' : 'transparent',
                        color: entryMode === 'makeup' ? 'var(--on-accent)' : 'var(--fg-muted)',
                      }}
                    >
                      <span><MinimalIllust name="calendar" size={14} /></span>
                      <span>{isVi ? 'Chấm bù ngày trước' : 'Makeup Past Shift'}</span>
                    </button>
                  </div>
                )}

                {/* Check-in OR Active Shift Check-out OR Makeup Shift Form */}
                {me && entryMode === 'live' && activeRecord ? (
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
                      style={{ background: 'var(--amber)', color: 'var(--fg-inverse)' }}
                    >
                      {shiftBusy
                        ? isVi
                          ? 'Đang Check-out...'
                          : 'Checking out...'
                        : isVi
                          ? 'Check-out & Lưu Nhật ký công việc'
                          : 'Check-out & Save Worklog'}
                    </button>
                  </form>
                ) : me && mustCompleteSetup ? (
                  <div
                    className="rounded-2xl border p-6 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)' }}
                  >
                    <div
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider border"
                      style={{ background: 'rgba(240,207,133,0.14)', borderColor: 'var(--amber)', color: 'var(--amber)' }}
                    >
                      <LockMiniIllust size={13} />
                      <span>{isVi ? 'BẮT BUỘC HOÀN TẤT SETUP TRƯỚC KHI CHẤM CÔNG' : 'MANDATORY SETUP REQUIRED BEFORE CHECK-IN'}</span>
                    </div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi
                        ? 'Bạn cần hoàn thành đủ 3 bước Setup trước khi bắt đầu ca làm việc'
                        : 'Complete all 3 Setup steps before starting a shift'}
                    </h3>
                    <div className="space-y-2 text-xs">
                      {[
                        {
                          step: 0 as SetupStepIndex,
                          ok: Boolean(setupStatus?.hasProfile),
                          label: isVi ? '1. Lưu Hồ sơ Ban & Tiểu ban' : '1. Save Department & Subteam Profile',
                        },
                        {
                          step: 1 as SetupStepIndex,
                          ok: Boolean(setupStatus?.hasFace),
                          label: setupStatus?.faceRejected
                            ? isVi
                              ? '2. Đăng ký lại Khuôn mặt AI (mẫu cũ bị từ chối)'
                              : '2. Re-enroll Face AI (previous template rejected)'
                            : setupStatus?.facePendingApproval
                              ? isVi
                                ? '2. Khuôn mặt AI đang chờ Admin duyệt'
                                : '2. Face AI pending Admin approval'
                              : isVi
                                ? '2. Đăng ký Khuôn mặt AI (128-d + Liveness)'
                                : '2. Enroll Face AI (128-d + Liveness)',
                        },
                        {
                          step: 2 as SetupStepIndex,
                          ok: Boolean(setupStatus?.hasPasskey),
                          label: isVi ? '3. Đăng ký Vân tay / Passkey (WebAuthn)' : '3. Register Fingerprint / Passkey (WebAuthn)',
                        },
                      ].map((step) => (
                        <button
                          key={step.label}
                          type="button"
                          onClick={() => jumpToSetupStep(step.step)}
                          className="w-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-left transition hover:brightness-110"
                          style={{
                            background: 'var(--bg-sunken)',
                            borderColor: step.ok ? 'var(--green)' : 'var(--line-strong)',
                          }}
                        >
                          <span className="font-semibold" style={{ color: step.ok ? 'var(--green)' : 'var(--fg)' }}>
                            {step.ok ? '✓' : '○'} {step.label}
                          </span>
                          <span
                            className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full"
                            style={{
                              background: step.ok ? 'rgba(125,211,176,0.16)' : 'rgba(240,207,133,0.16)',
                              color: step.ok ? 'var(--green)' : 'var(--amber)',
                            }}
                          >
                            {step.ok ? (isVi ? 'XONG' : 'DONE') : isVi ? 'CHƯA XONG' : 'REQUIRED'}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('biometrics')}
                      className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer transition hover:brightness-110 inline-flex items-center justify-center gap-2"
                      style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                    >
                      <SetupIdentityIllust size={18} />
                      <span>{isVi ? 'Đi tới khu vực Setup bắt buộc ngay →' : 'Go to Mandatory Setup Now →'}</span>
                    </button>
                  </div>
                ) : me && entryMode === 'makeup' ? (
                  <form
                    onSubmit={handleMakeupSubmit}
                    className="rounded-2xl border p-5 space-y-4"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold">
                        {isVi ? 'Chấm công bù (Ngày đã qua / Hôm nay)' : 'Makeup Attendance (Past / Today)'}
                      </h3>
                      {me.profile && (
                        <span className="text-xs font-mono" style={{ color: 'var(--accent)' }}>
                          {getDepartmentLabel(me.profile.department, isVi)} ·{' '}
                          {getSubteamLabel(me.profile.department, me.profile.subteam, isVi)}
                        </span>
                      )}
                    </div>

                    {/* Strict no-future policy notice */}
                    <div
                      className="rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2"
                      style={{
                        background: 'rgba(240,207,133,0.1)',
                        borderColor: 'rgba(240,207,133,0.38)',
                        color: 'var(--amber)',
                      }}
                    >
                      <span className="shrink-0"></span>
                      <span>
                        {isVi
                          ? 'Chỉ hỗ trợ chấm bù cho hôm nay hoặc ngày đã qua — không thể chấm trước ngày tương lai.'
                          : 'Only today or past dates are allowed — future dates cannot be logged in advance.'}
                      </span>
                    </div>

                    {/* Lucian #431 Spring-Sliding Calendar */}
                    <div className="flex justify-center">
                      <AttendanceCalendarU431 value={makeupDate} onChange={setMakeupDate} isVi={isVi} />
                    </div>

                    {/* Time range + Live duration preview */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      <label className="block space-y-1 text-xs font-semibold">
                        <span>{isVi ? 'Giờ bắt đầu' : 'Start time'}</span>
                        <input
                          type="time"
                          required
                          value={makeupStartTime}
                          onChange={(e) => setMakeupStartTime(e.target.value)}
                          className="w-full rounded-xl border px-3 py-2 text-sm font-mono"
                          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-semibold">
                        <span>{isVi ? 'Giờ kết thúc' : 'End time'}</span>
                        <input
                          type="time"
                          required
                          value={makeupEndTime}
                          onChange={(e) => setMakeupEndTime(e.target.value)}
                          className="w-full rounded-xl border px-3 py-2 text-sm font-mono"
                          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                        />
                      </label>
                      <div
                        className="rounded-xl border px-3 py-2 text-center"
                        style={{
                          background: 'var(--bg-sunken)',
                          borderColor: makeupPreview.canSubmit ? 'var(--green)' : 'var(--danger)',
                        }}
                      >
                        <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-faint)' }}>
                          {isVi ? 'Thời lượng' : 'Duration'}
                        </div>
                        <div
                          className="text-sm font-mono font-bold"
                          style={{ color: makeupPreview.canSubmit ? 'var(--green)' : 'var(--danger)' }}
                        >
                          {makeupPreview.canSubmit
                            ? formatDuration(makeupPreview.durationMinutes)
                            : '--'}
                        </div>
                      </div>
                    </div>

                    {/* Client-side time validation feedback */}
                    {!makeupPreview.canSubmit && (
                      <div
                        className="rounded-xl border px-3 py-2 text-xs font-semibold"
                        style={{
                          background: 'rgba(242,139,130,0.12)',
                          borderColor: 'var(--danger)',
                          color: 'var(--danger)',
                        }}
                      >
                        {!makeupPreview.isValid
                          ? isVi
                            ? 'Vui lòng nhập đầy đủ giờ bắt đầu và giờ kết thúc.'
                            : 'Please enter both start time and end time.'
                          : makeupPreview.isFuture
                            ? isVi
                              ? 'Giờ chọn đang nằm ở tương lai — chỉ hỗ trợ chấm bù tới thời điểm hiện tại.'
                              : 'Selected time is in the future — only past or current times are allowed.'
                            : makeupPreview.isInvalidOrder
                              ? isVi
                                ? 'Giờ kết thúc phải lớn hơn giờ bắt đầu.'
                                : 'End time must be later than start time.'
                              : isVi
                                ? 'Thời lượng chấm bù phải từ 5 phút đến 16 giờ.'
                                : 'Makeup shift duration must be between 5 minutes and 16 hours.'}
                      </div>
                    )}

                    {/* Lab / Online toggle */}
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
                          {m === 'lab' ? (isVi ? 'Làm việc Tại Lab' : 'At Lab') : isVi ? 'Làm việc Online' : 'Online'}
                        </button>
                      ))}
                    </div>

                    {/* Lucian #279 Interactive Date & Time-Slot Session Picker (Makeup) */}
                    <AttendanceSessionPickerU279
                      key={`makeup-session-picker-${makeupPickerNonce}`}
                      sessions={availableSessions}
                      value={selectedSessionId}
                      onChange={setSelectedSessionId}
                      onSelectTimeSlot={(slot) => {
                        setSelectedSessionId(slot.sessionId);
                        if (slot.startTime && slot.endTime) {
                          setMakeupStartTime(slot.startTime);
                          setMakeupEndTime(slot.endTime);
                        }
                      }}
                      isVi={isVi}
                      mode="makeup"
                      focusDate={makeupDate}
                    />

                    {/* Goal & Worklog */}
                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>{isVi ? 'Mục tiêu công việc trong buổi đó' : 'Goal for that shift'}</span>
                      <textarea
                        required
                        rows={2}
                        value={makeupGoal}
                        onChange={(e) => setMakeupGoal(e.target.value)}
                        placeholder={
                          isVi
                            ? 'VD: Lắp ráp khung gầm drivetrain và kiểm tra độ cân bằng...'
                            : 'e.g. Assemble drivetrain chassis and test balance...'
                        }
                        className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      />
                    </label>

                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>{isVi ? 'Kết quả công việc đã hoàn thành (Worklog)' : 'Completed Worklog'}</span>
                      <textarea
                        required
                        rows={3}
                        value={makeupWorklog}
                        onChange={(e) => setMakeupWorklog(e.target.value)}
                        placeholder={
                          isVi
                            ? 'VD: Đã hoàn thiện khung chính, test chạy thử 10 phút không lệch trục...'
                            : 'e.g. Finished main chassis, ran 10-min drive test with zero alignment drift...'
                        }
                        className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      />
                    </label>

                    {/* Biometric Verification Status */}
                    <div
                      className="rounded-xl border p-3 text-xs space-y-2"
                      style={{
                        background: 'var(--bg-sunken)',
                        borderColor: hasMakeupBiometric ? 'var(--green)' : 'var(--amber)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span style={{ color: hasMakeupBiometric ? 'var(--green)' : 'var(--amber)' }}>
                          {hasMakeupBiometric
                            ? isVi
                              ? '✓ Đã xác thực sinh trắc học (sẵn sàng gửi chấm bù)'
                              : '✓ Biometric verified (ready to submit)'
                            : isVi
                              ? 'Bắt buộc xác thực sinh trắc học (Passkey hoặc Khuôn mặt 1:1)'
                              : 'Biometric verification required (Passkey or 1:1 Face)'}
                        </span>
                      </div>
                      {!hasMakeupBiometric && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={passkeyBusy}
                            onClick={handleVerifyPasskeyStep1}
                            className="py-2 px-2.5 rounded-lg text-[11px] font-bold border-0 cursor-pointer"
                            style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                          >
                            {isVi ? 'Xác thực Passkey' : 'Verify Passkey'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setScannerMode('verify')}
                            className="py-2 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer"
                            style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
                          >
                            {isVi ? 'Quét khuôn mặt 1:1' : 'Scan Face 1:1'}
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={
                        shiftBusy ||
                        !hasMakeupBiometric ||
                        !makeupPreview.canSubmit ||
                        makeupGoal.trim().length < 3 ||
                        makeupWorklog.trim().length < 3
                      }
                      className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                    >
                      {shiftBusy
                        ? isVi
                          ? 'Đang gửi chấm bù...'
                          : 'Submitting makeup...'
                        : isVi
                          ? '✓ Gửi bản ghi chấm công bù'
                          : '✓ Submit Makeup Shift'}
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
                          {m === 'lab' ? (isVi ? 'Làm việc Tại Lab' : 'At Lab') : isVi ? 'Làm việc Online' : 'Online'}
                        </button>
                      ))}
                    </div>

                    {/* Lucian #279 Interactive Date & Time-Slot Session Picker (Live) */}
                    <AttendanceSessionPickerU279
                      key={`live-session-picker-${livePickerNonce}`}
                      sessions={availableSessions}
                      value={selectedSessionId}
                      onChange={setSelectedSessionId}
                      onSelectTimeSlot={(slot) => {
                        setSelectedSessionId(slot.sessionId);
                        setSelectedWorkSlot(slot);
                      }}
                      isVi={isVi}
                      mode="live"
                    />

                    {selectedWorkSlot && (
                      <div
                        className="rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2"
                        style={{
                          background: 'color-mix(in srgb, var(--green) 10%, transparent)',
                          borderColor: 'color-mix(in srgb, var(--green) 38%, transparent)',
                          color: 'var(--fg)',
                        }}
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold" style={{ color: 'var(--green)' }}>
                            {isVi ? 'Khung giờ đã chọn:' : 'Selected shift:'}
                          </span>{' '}
                          <span className="font-semibold">{selectedWorkSlot.label}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWorkSlot(null);
                            setSelectedSessionId('');
                            setLivePickerNonce((n) => n + 1);
                          }}
                          className="shrink-0 text-[11px] font-mono underline bg-transparent border-0 cursor-pointer"
                          style={{ color: 'var(--fg-muted)' }}
                        >
                          {isVi ? 'Bỏ chọn' : 'Clear'}
                        </button>
                      </div>
                    )}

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
                      style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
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

              <div
                data-lenis-prevent
                data-lenis-prevent-wheel
                data-lenis-prevent-touch
                onWheel={(e) => e.stopPropagation()}
                className="space-y-2 max-h-72 overflow-y-auto overscroll-contain touch-pan-y pr-1"
              >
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

                <div
                  data-lenis-prevent
                  data-lenis-prevent-wheel
                  data-lenis-prevent-touch
                  onWheel={(e) => e.stopPropagation()}
                  className="space-y-2 max-h-80 overflow-y-auto overscroll-contain touch-pan-y pr-1"
                >
                  {(data?.myRecords || []).slice(0, 12).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border p-3 text-xs space-y-1"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="font-semibold">
                            {new Date(r.checkInAt).toLocaleDateString('vi-VN')} ·{' '}
                            {new Date(r.checkInAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {r.isMakeup && (
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold"
                              style={{
                                background: 'rgba(240,207,133,0.18)',
                                color: 'var(--amber)',
                              }}
                            >
                              {isVi ? 'Chấm bù' : 'Makeup'}
                            </span>
                          )}
                        </div>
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
        )
      )}

      {/* TAB 1B: GOOGLE SHEET DEADLINES */}
      {tab === 'deadlines' && (
        !data?.authenticated ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-4 max-w-xl mx-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <div className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              {isVi ? 'BẢNG DEADLINE ĐỘI F3DN #25152' : 'F3DN #25152 TEAM DEADLINES'}
            </div>
            <h2 className="text-lg font-bold">
              {isVi ? 'Đăng nhập để xem lịch Deadline & Phân công' : 'Sign in to view Deadlines & Assignments'}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Lịch công việc và lịch chụp ảnh luân phiên được đồng bộ trực tiếp từ Google Sheet nội bộ của đội.'
                : 'Tasks and photo duty schedules are synced directly from the internal F3DN Google Sheet.'}
            </p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {isVi ? 'Đăng nhập / Đăng ký' : 'Sign In / Sign Up'}
            </button>
          </div>
        ) : !isAllowedMember ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-4 max-w-xl mx-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)' }}
          >
            <h2 className="text-lg font-bold">
              {isVi
                ? 'Tài khoản của bạn chưa có trong danh sách thành viên F3DN'
                : 'Your account is not in the F3DN member roster yet'}
            </h2>
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Vui lòng liên hệ Leader/Admin để được cấp quyền truy cập bảng Deadline và Chấm công.'
                : 'Please contact a Leader/Admin to be added to the roster.'}
            </p>
          </div>
        ) : (
          <DeadlinesPanel
            isVi={isVi}
            loading={deadlinesLoading}
            syncing={deadlinesSyncing}
            data={deadlinesData}
            myDisplayName={me?.displayName}
            isAdmin={isAdmin}
            onSync={(force) => void loadDeadlines(force)}
          />
        )
      )}

      {/* TAB 2: UNIFIED IDENTITY, FACE & PASSKEY SETUP HUB */}
      {tab === 'biometrics' && (
        !data?.authenticated ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-4 max-w-xl mx-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <div className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              {isVi ? 'KHU VỰC SETUP SINH TRẮC HỌC & DANH TÍNH' : 'BIOMETRIC & IDENTITY SETUP HUB'}
            </div>
            <h2 className="text-lg font-bold">
              {isVi ? 'Đăng nhập để thiết lập Tên, Khuôn mặt & Vân tay Passkey' : 'Sign in to set up your Name, Face AI & Passkey'}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Bạn có thể đăng nhập bằng tài khoản F3DN hoặc chạm Vân tay Passkey 1 chạm nếu đã từng đăng ký trên thiết bị này.'
                : 'Sign in with your F3DN account or use 1-Touch Passkey if already registered on this device.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                disabled={passkeyBusy}
                onClick={() => void handleOneTouchPasskeyIdentify()}
                className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
              >
                {passkeyBusy ? '...' : isVi ? 'Quét Vân tay / Passkey 1 chạm' : '1-Touch Passkey'}
              </button>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-full text-xs font-bold border-0 cursor-pointer"
                style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {isVi ? 'Đăng nhập / Đăng ký' : 'Sign In / Sign Up'}
              </button>
            </div>
          </div>
        ) : !isAllowedMember ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-4 max-w-xl mx-auto"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--amber)' }}
          >
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider border"
              style={{ background: 'rgba(240,207,133,0.14)', borderColor: 'var(--amber)', color: 'var(--amber)' }}
            >
              <LockMiniIllust size={13} />
              <span>{isVi ? 'CHƯA ĐƯỢC CẤP QUYỀN CHẤM CÔNG' : 'ATTENDANCE ACCESS REQUIRED'}</span>
            </div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
              {isVi
                ? 'Tài khoản của bạn chưa có trong danh sách chấm công'
                : 'Your account is not in the attendance roster yet'}
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Tài khoản của bạn chưa được Admin thêm vào danh sách chấm công F3DN. Vui lòng liên hệ Leader/Admin để được thêm vào danh sách.'
                : 'Your account has not been added to the F3DN attendance roster by an Admin. Please contact a Leader/Admin to be added to the list.'}
            </p>
            {me && (
              <div
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-mono"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
              >
                <span>{me.displayName}</span>
                <span style={{ color: 'var(--fg-faint)' }}>·</span>
                <span>@{me.username}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Live Recognition Result Banner when testing Face or Passkey right inside Setup */}
            {recognizedIdentity && (
              <div className="max-w-[780px] mx-auto">
                <IdentityRecognitionCard
                  identity={{
                    ...recognizedIdentity,
                    hasActiveShift: Boolean(activeRecord),
                  }}
                  isVi={isVi}
                  actionLabel={
                    activeRecord
                      ? isVi
                        ? 'Đi tới Check-out →'
                        : 'Go to Check-out →'
                      : isVi
                        ? 'Đi tới Check-in ngay →'
                        : 'Go to Check-in →'
                  }
                  onAction={() => setTab('checkin')}
                  dismissLabel={isVi ? 'Ẩn' : 'Hide'}
                  onDismiss={() => setRecognizedIdentity(null)}
                />
              </div>
            )}

            {/* Lucian #063 Progressive 3-Step Setup Card */}
            {me && setupStatus && (
              <AttendanceSetupU063
                isVi={isVi}
                me={me}
                setupStatus={setupStatus}
                displayNameInput={displayNameInput}
                classNameInput={classNameInput}
                studentCodeInput={studentCodeInput}
                dept={dept}
                subteam={subteam}
                memberRole={memberRole}
                personalPin={personalPin}
                isOfficialEmailLocked={isOfficialEmailLocked}
                profileSaving={profileSaving}
                passkeys={passkeys}
                passkeyDeviceLabel={passkeyDeviceLabel}
                passkeyBusy={passkeyBusy}
                requestedStep={requestedSetupStep}
                onConsumeRequestedStep={consumeRequestedSetupStep}
                onSubteamChange={setSubteam}
                onMemberRoleChange={setMemberRole}
                onPersonalPinChange={setPersonalPin}
                onSaveProfile={handleSaveProfile}
                onEnrollFace={() => setScannerMode('enroll')}
                onVerifyFace={() => setScannerMode('verify')}
                onResetFace={handleResetOwnFace}
                onPasskeyLabelChange={setPasskeyDeviceLabel}
                onRegisterPasskey={handleRegisterPasskey}
                onVerifyPasskey={handleVerifyPasskeyStep1}
                onDeletePasskey={handleDeletePasskey}
                onOpenBiometricManager={() => setBiometricMenuOpen(true)}
                onGoToCheckin={() => setTab('checkin')}
              />
            )}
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
            {kioskBusy ? '...' : isVi ? 'Mở khóa & Vào Chế độ Kiosk' : 'Unlock & Enter Kiosk Mode'}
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
            void loadDeadlines(false);
          }}
        />
      )}

      {/* Biometric Management Menu Modal (Delete / Re-enroll Passkey & Face AI) */}
      <BiometricManagerModal
        open={biometricMenuOpen}
        isVi={isVi}
        displayName={me?.displayName || user?.displayName || ''}
        profile={me?.profile || null}
        passkeys={passkeys}
        setupStatus={setupStatus}
        busy={passkeyBusy}
        onClose={() => setBiometricMenuOpen(false)}
        onEnrollFace={() => setScannerMode('enroll')}
        onDeleteFace={handleResetOwnFace}
        onAddPasskey={handleRegisterPasskey}
        onDeletePasskey={handleDeletePasskey}
      />

      {/* Face Scanner Modal (Enroll / Verify 1:1) */}
      <FaceScannerModal
        open={scannerMode !== null}
        mode={scannerMode || 'enroll'}
        isVi={isVi}
        referenceDescriptor={me?.faceDescriptor}
        memberInfo={
          me
            ? {
                displayName: me.displayName,
                username: me.username,
                department: me.profile?.department || dept,
                subteam: me.profile?.subteam || subteam,
                className: me.profile?.className || me.suggestedProfile?.className,
                studentCode: me.profile?.studentCode || me.suggestedProfile?.studentCode,
              }
            : null
        }
        threshold={data?.config.faceMatchThreshold ?? 0.52}
        onSuccess={handleFaceScannerSuccess}
        onClose={() => setScannerMode(null)}
      />

      {/* Lucian #232 Passkey Fingerprint Sheet (1-Touch Identify / BYOD Verify / Enroll) */}
      <AttendancePasskeySheet
        open={passkeySheetMode !== null}
        mode={passkeySheetMode || 'verify'}
        isVi={isVi}
        deviceLabel={passkeyDeviceLabel}
        memberPreview={
          me
            ? {
                displayName: me.displayName,
                username: me.username,
                avatarUrl: me.avatarUrl,
                className: me.profile?.className || me.suggestedProfile?.className,
                studentCode: me.profile?.studentCode || me.suggestedProfile?.studentCode,
                department: me.profile?.department || dept,
                subteam: me.profile?.subteam || subteam,
              }
            : user
              ? {
                  displayName: user.displayName,
                  username: user.username,
                  avatarUrl: user.avatarUrl,
                  department: dept,
                  subteam,
                }
              : null
        }
        onClose={() => setPasskeySheetMode(null)}
        onComplete={(result) => {
          void handlePasskeySheetComplete(result);
        }}
      />
    </div>
  );
};

export default AttendancePage;
