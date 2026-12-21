import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MinimalIllust } from '../../components/MinimalIllustrations';
import { apiClient, ApiError } from '../../services/apiClient';
import {
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceDepartment,
  type AttendanceRecordItem,
  type AttendanceSessionItem,
  type AttendanceSetupStatus,
  type AttendanceWorkMode,
  type KioskMemberItem,
} from '../../types/attendance';
import {
  analyzeVideoFrame,
  createLivenessTracker,
  distanceToMatchPercent,
  findBestKioskMatch,
  loadFaceModels,
} from './faceEngine';
import {
  getSavedCameraId,
  listVideoInputDevices,
  openAttendanceCameraStream,
  saveCameraId,
  stopMediaStream,
  type CameraDeviceOption,
} from './cameraUtils';
import { IdentityRecognitionCard } from './IdentityRecognitionCard';
import { AttendancePasskeySheet, type AttendancePasskeyResult } from './AttendancePasskeySheet';

interface KioskModeViewProps {
  kioskToken: string;
  isVi: boolean;
  onExit: () => void;
  onToast: (t: { title: string; message?: string; type: 'info' | 'success' | 'warning' | 'error' }) => void;
}

interface VerifiedProof {
  mode: 'face' | 'passkey' | 'pin';
  faceDescriptor?: number[];
  biometricToken?: string;
  personalPin?: string;
  distance?: number;
  matchPercent?: number;
  deviceName?: string;
  recognizedAt: string;
}

type AutoResultState =
  | {
      kind: 'processing';
      member: KioskMemberItem;
      action: 'check-in' | 'check-out';
    }
  | {
      kind: 'checked-in';
      member: KioskMemberItem;
      record: AttendanceRecordItem;
      sessionTitle?: string;
    }
  | {
      kind: 'checked-out';
      member: KioskMemberItem;
      record: AttendanceRecordItem;
    }
  | {
      kind: 'cooldown';
      member: KioskMemberItem;
      checkInAt: string;
      remainingSeconds: number;
    }
  | {
      kind: 'setup-required';
      member: KioskMemberItem;
    }
  | {
      kind: 'error';
      member: KioskMemberItem;
      message: string;
    };

const ANTI_BOUNCE_COOLDOWN_MS = 15_000;
const AUTO_NEXT_SUCCESS_MS = 3500;
const AUTO_NEXT_COOLDOWN_MS = 3000;
const AUTO_NEXT_SETUP_MS = 4500;
const AUTO_NEXT_ERROR_MS = 4000;

function formatTimeShort(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '--:--:--';
  return new Date(ms).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatElapsedTimer(checkInAt: string, nowMs: number): string {
  const startMs = Date.parse(checkInAt);
  const diffSec = Number.isFinite(startMs) ? Math.max(0, Math.floor((nowMs - startMs) / 1000)) : 0;
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDurationHm(durationMinutes?: number, checkInAt?: string, checkOutAt?: string): string {
  let mins = typeof durationMinutes === 'number' && Number.isFinite(durationMinutes) ? durationMinutes : -1;
  if (mins < 0 && checkInAt && checkOutAt) {
    const startMs = Date.parse(checkInAt);
    const endMs = Date.parse(checkOutAt);
    if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
      mins = Math.max(1, Math.round((endMs - startMs) / 60000));
    }
  }
  const safeMins = Math.max(0, Math.round(mins < 0 ? 0 : mins));
  const h = Math.floor(safeMins / 60);
  const m = safeMins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function findOpenSessionForMember(
  sessions: AttendanceSessionItem[],
  department: AttendanceDepartment,
  nowMs: number
): AttendanceSessionItem | undefined {
  const matching = sessions.filter((s) => {
    if (s.archived) return false;
    if (s.departmentScope !== 'all' && s.departmentScope !== department) return false;
    const startMs = Date.parse(s.startTime);
    const endMs = Date.parse(s.endTime);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
    return nowMs >= startMs - 30 * 60 * 1000 && nowMs <= endMs;
  });
  if (matching.length === 0) return undefined;
  matching.sort((a, b) => {
    const aSpecific = a.departmentScope === department ? 0 : 1;
    const bSpecific = b.departmentScope === department ? 0 : 1;
    if (aSpecific !== bSpecific) return aSpecific - bSpecific;
    return Date.parse(a.startTime) - Date.parse(b.startTime);
  });
  return matching[0];
}

export const KioskModeView: React.FC<KioskModeViewProps> = ({
  kioskToken,
  isVi,
  onExit,
  onToast,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runningRef = useRef(true);
  const switchingRef = useRef(false);
  const switchSeqRef = useRef(0);

  const [members, setMembers] = useState<KioskMemberItem[]>([]);
  const [sessions, setSessions] = useState<AttendanceSessionItem[]>([]);
  const [threshold, setThreshold] = useState(0.52);
  const [cameraState, setCameraState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraMsg, setCameraMsg] = useState('');
  const [cameras, setCameras] = useState<CameraDeviceOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(() => getSavedCameraId());
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const selectedCameraIdRef = useRef(selectedCameraId);
  useEffect(() => {
    selectedCameraIdRef.current = selectedCameraId;
  }, [selectedCameraId]);
  const [livenessProgress, setLivenessProgress] = useState(0);
  const [liveCandidate, setLiveCandidate] = useState<{
    member: KioskMemberItem;
    distance: number;
    matchPercent: number;
  } | null>(null);
  const [passkeySheetMode, setPasskeySheetMode] = useState<'kiosk-discoverable' | 'kiosk-user' | null>(null);
  const quickPasskeyBusy = passkeySheetMode === 'kiosk-discoverable';

  // Auto touchless attendance mode (default ON) vs Manual mode with Worklog form
  const [autoMode, setAutoMode] = useState(true);
  const autoModeRef = useRef(true);
  useEffect(() => {
    autoModeRef.current = autoMode;
  }, [autoMode]);

  const autoProcessingRef = useRef(false);
  const scanSeqRef = useRef(0);
  const localCheckInAtRef = useRef<Map<string, number>>(new Map());
  const [autoProcessing, setAutoProcessing] = useState(false);
  const [autoResult, setAutoResult] = useState<AutoResultState | null>(null);
  const [autoNextTotalMs, setAutoNextTotalMs] = useState(0);
  const [autoNextRemainingMs, setAutoNextRemainingMs] = useState(0);
  const [autoNextPaused, setAutoNextPaused] = useState(false);
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [quickNoteText, setQuickNoteText] = useState('');
  const [quickNoteSaving, setQuickNoteSaving] = useState(false);
  const trackerResetPendingRef = useRef(false);

  // Identified member (either by 1:N Face AI, 1-touch Passkey, or Fallback)
  const [selectedMember, setSelectedMember] = useState<KioskMemberItem | null>(null);
  const [verifiedProof, setVerifiedProof] = useState<VerifiedProof | null>(null);

  // Fallback state
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [fallbackMember, setFallbackMember] = useState<KioskMemberItem | null>(null);
  const [fallbackPin, setFallbackPin] = useState('');
  const [fallbackBusy, setFallbackBusy] = useState(false);

  // Check-in / Check-out form
  const [workMode, setWorkMode] = useState<AttendanceWorkMode>('lab');
  const [sessionId, setSessionId] = useState('');
  const [goal, setGoal] = useState('');
  const [worklog, setWorklog] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Exit Kiosk PIN modal
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitPin, setExitPin] = useState('');
  const [exitError, setExitError] = useState('');
  const [exitBusy, setExitBusy] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setClockText(
        new Date(now).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshRoster = useCallback(async () => {
    try {
      const data = await apiClient.getAttendanceKioskRoster(kioskToken);
      setMembers(data.members);
      setSessions(data.sessions);
      setThreshold(data.faceMatchThreshold);
      const activeIds = new Set(data.members.filter((m) => m.activeRecord).map((m) => m.userId));
      for (const uid of Array.from(localCheckInAtRef.current.keys())) {
        if (!activeIds.has(uid)) {
          localCheckInAtRef.current.delete(uid);
        }
      }
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể tải danh sách Kiosk' : 'Failed to load Kiosk roster',
        message: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  }, [kioskToken, isVi, onToast]);

  useEffect(() => {
    void refreshRoster();
  }, [refreshRoster]);

  // Keep roster & Currently Active list synchronized when Kiosk is idle (e.g. BYOD check-in/out or new sessions)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!pausedRef.current && !autoProcessingRef.current) {
        void refreshRoster();
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [refreshRoster]);

  // Camera + 1:N auto face recognition loop
  const membersRef = useRef<KioskMemberItem[]>([]);
  const sessionsRef = useRef<AttendanceSessionItem[]>([]);
  const thresholdRef = useRef(0.52);
  const pausedRef = useRef(false);
  useEffect(() => {
    membersRef.current = members;
  }, [members]);
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);
  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);
  useEffect(() => {
    pausedRef.current =
      Boolean(selectedMember) ||
      Boolean(autoResult) ||
      autoProcessing ||
      fallbackOpen ||
      exitModalOpen ||
      passkeySheetMode !== null;
    if (pausedRef.current && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  }, [selectedMember, autoResult, autoProcessing, fallbackOpen, exitModalOpen, passkeySheetMode]);

  const startAutoCountdown = useCallback((durationMs: number) => {
    setAutoNextPaused(false);
    setAutoNextRemainingMs(durationMs);
    setAutoNextTotalMs(durationMs);
  }, []);

  const resetToNextPerson = useCallback(() => {
    scanSeqRef.current += 1;
    autoProcessingRef.current = false;
    setAutoProcessing(false);
    setSelectedMember(null);
    setVerifiedProof(null);
    setAutoResult(null);
    setAutoNextTotalMs(0);
    setAutoNextRemainingMs(0);
    setAutoNextPaused(false);
    setQuickNoteOpen(false);
    setQuickNoteText('');
    setQuickNoteSaving(false);
    setGoal('');
    setWorklog('');
    setSessionId('');
    setLiveCandidate(null);
    trackerResetPendingRef.current = true;
    setLivenessProgress(0);
    pausedRef.current = false;
    void refreshRoster();
  }, [refreshRoster]);

  useEffect(() => {
    if (autoNextTotalMs <= 0 || autoNextPaused) return;
    const intervalId = window.setInterval(() => {
      setAutoNextRemainingMs((prev) => (prev <= 100 ? 0 : prev - 100));
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [autoNextTotalMs, autoNextPaused]);

  useEffect(() => {
    if (autoNextTotalMs > 0 && autoNextRemainingMs <= 0 && !autoNextPaused) {
      resetToNextPerson();
    }
  }, [autoNextTotalMs, autoNextRemainingMs, autoNextPaused, resetToNextPerson]);

  const handleIdentifiedMember = useCallback(
    async (member: KioskMemberItem, proof: VerifiedProof) => {
      if (autoProcessingRef.current) return;
      const mySeq = ++scanSeqRef.current;
      pausedRef.current = true;

      const fromRoster = membersRef.current.find((m) => m.userId === member.userId);
      const freshMember: KioskMemberItem = fromRoster
        ? {
            ...fromRoster,
            ...member,
            setupStatus: member.setupStatus ?? fromRoster.setupStatus,
            activeRecord: member.activeRecord !== undefined ? member.activeRecord : fromRoster.activeRecord,
          }
        : member;

      setSelectedMember(freshMember);
      setVerifiedProof(proof);
      setLiveCandidate(null);
      setGoal('');
      setWorklog('');
      setSessionId('');
      setQuickNoteOpen(false);
      setQuickNoteText('');

      if (!autoModeRef.current) {
        setAutoResult(null);
        setAutoNextTotalMs(0);
        setAutoNextRemainingMs(0);
        return;
      }

      // Auto Touchless Mode:
      // 1) If member already has an active shift -> Check anti-bounce cooldown (15s), then Auto Check-out
      if (freshMember.activeRecord) {
        const now = Date.now();
        const serverCheckInMs = Date.parse(freshMember.activeRecord.checkInAt);
        const serverElapsedMs = Number.isFinite(serverCheckInMs) ? now - serverCheckInMs : ANTI_BOUNCE_COOLDOWN_MS;
        const localCheckInMs = localCheckInAtRef.current.get(freshMember.userId);
        const localElapsedMs = typeof localCheckInMs === 'number' ? now - localCheckInMs : Number.POSITIVE_INFINITY;
        const elapsedMs = Math.min(serverElapsedMs, localElapsedMs);
        if (elapsedMs < ANTI_BOUNCE_COOLDOWN_MS) {
          const clampedElapsed = Math.max(0, elapsedMs);
          const remainingSeconds = Math.max(
            1,
            Math.min(15, Math.ceil((ANTI_BOUNCE_COOLDOWN_MS - clampedElapsed) / 1000))
          );
          setAutoResult({
            kind: 'cooldown',
            member: freshMember,
            checkInAt: freshMember.activeRecord.checkInAt,
            remainingSeconds,
          });
          startAutoCountdown(AUTO_NEXT_COOLDOWN_MS);
          return;
        }

        autoProcessingRef.current = true;
        setAutoProcessing(true);
        setAutoResult({ kind: 'processing', member: freshMember, action: 'check-out' });
        try {
          const res = await apiClient.attendanceCheckOut(
            {
              verificationMode: 'kiosk',
              userId: freshMember.userId,
              worklog: isVi ? 'Hoàn tất ca làm việc tại Lab (Auto Kiosk)' : 'Completed Lab shift (Auto Kiosk)',
              biometricToken: proof.biometricToken,
              faceDescriptor: proof.faceDescriptor,
              livenessPassed: proof.mode === 'face',
              personalPin: proof.personalPin,
            },
            kioskToken
          );
          localCheckInAtRef.current.delete(freshMember.userId);
          setMembers((prev) =>
            prev.map((m) => (m.userId === freshMember.userId ? { ...m, activeRecord: null } : m))
          );
          if (scanSeqRef.current !== mySeq) return;
          const updatedMember: KioskMemberItem = { ...freshMember, activeRecord: null };
          setSelectedMember(updatedMember);
          setAutoResult({ kind: 'checked-out', member: updatedMember, record: res.record });
          onToast({
            title: isVi
              ? `✓ Đã kết thúc ca: ${freshMember.displayName}`
              : `✓ Shift ended: ${freshMember.displayName}`,
            message: `${isVi ? 'Tổng thời gian' : 'Total time'}: ${formatDurationHm(
              res.record.durationMinutes,
              res.record.checkInAt,
              res.record.checkOutAt
            )}`,
            type: 'success',
          });
          startAutoCountdown(AUTO_NEXT_SUCCESS_MS);
          void refreshRoster();
        } catch (err) {
          if (scanSeqRef.current !== mySeq) return;
          const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : isVi ? 'Check-out thất bại.' : 'Check-out failed.';
          setAutoResult({ kind: 'error', member: freshMember, message: msg });
          onToast({
            title: isVi ? 'Tự động Check-out thất bại' : 'Auto Check-out failed',
            message: msg,
            type: 'error',
          });
          startAutoCountdown(AUTO_NEXT_ERROR_MS);
          void refreshRoster();
        } finally {
          if (scanSeqRef.current === mySeq) {
            autoProcessingRef.current = false;
            setAutoProcessing(false);
          }
        }
        return;
      }

      // 2) If member has NOT completed mandatory setup -> Show setup warning + 4.5s countdown
      if (freshMember.setupStatus && !freshMember.setupStatus.isComplete) {
        setAutoResult({ kind: 'setup-required', member: freshMember });
        startAutoCountdown(AUTO_NEXT_SETUP_MS);
        return;
      }

      // 3) No active shift & setup complete -> Auto Check-in (mode 'lab' + open matching session)
      autoProcessingRef.current = true;
      setAutoProcessing(true);
      setAutoResult({ kind: 'processing', member: freshMember, action: 'check-in' });
      const matchedSession = findOpenSessionForMember(sessionsRef.current, freshMember.department, Date.now());
      try {
        const res = await apiClient.attendanceCheckIn(
          {
            verificationMode: 'kiosk',
            userId: freshMember.userId,
            workMode: 'lab',
            sessionId: matchedSession?.id,
            goal: isVi ? 'Chấm công tự động tại Lab (Kiosk)' : 'Auto Lab Kiosk Check-in',
            biometricToken: proof.biometricToken,
            faceDescriptor: proof.faceDescriptor,
            livenessPassed: proof.mode === 'face',
            personalPin: proof.personalPin,
          },
          kioskToken
        );
        localCheckInAtRef.current.set(freshMember.userId, Date.now());
        const newActiveRecord = {
          id: res.record.id,
          checkInAt: res.record.checkInAt,
          workMode: res.record.workMode,
          goal: res.record.goal,
          sessionTitle: res.record.sessionTitle || matchedSession?.title,
        };
        setMembers((prev) =>
          prev.map((m) => (m.userId === freshMember.userId ? { ...m, activeRecord: newActiveRecord } : m))
        );
        if (scanSeqRef.current !== mySeq) return;
        const updatedMember: KioskMemberItem = { ...freshMember, activeRecord: newActiveRecord };
        setSelectedMember(updatedMember);
        setAutoResult({
          kind: 'checked-in',
          member: updatedMember,
          record: res.record,
          sessionTitle: newActiveRecord.sessionTitle,
        });
        onToast({
          title: isVi
            ? `✓ Bắt đầu tính giờ: ${freshMember.displayName}`
            : `✓ Shift started: ${freshMember.displayName}`,
          message: formatTimeShort(res.record.checkInAt),
          type: 'success',
        });
        startAutoCountdown(AUTO_NEXT_SUCCESS_MS);
        void refreshRoster();
      } catch (err) {
        if (scanSeqRef.current !== mySeq) return;
        if (err instanceof ApiError && err.code === 'SETUP_REQUIRED') {
          const serverSetup = err.data?.setupStatus as AttendanceSetupStatus | undefined;
          const memberWithSetup: KioskMemberItem = serverSetup
            ? { ...freshMember, setupStatus: serverSetup }
            : freshMember;
          setSelectedMember(memberWithSetup);
          setAutoResult({ kind: 'setup-required', member: memberWithSetup });
          startAutoCountdown(AUTO_NEXT_SETUP_MS);
          void refreshRoster();
          return;
        }
        const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : isVi ? 'Check-in thất bại.' : 'Check-in failed.';
        setAutoResult({ kind: 'error', member: freshMember, message: msg });
        onToast({
          title: isVi ? 'Tự động Check-in thất bại' : 'Auto Check-in failed',
          message: msg,
          type: 'error',
        });
        startAutoCountdown(AUTO_NEXT_ERROR_MS);
        void refreshRoster();
      } finally {
        if (scanSeqRef.current === mySeq) {
          autoProcessingRef.current = false;
          setAutoProcessing(false);
        }
      }
    },
    [isVi, kioskToken, onToast, refreshRoster, startAutoCountdown]
  );

  const handleIdentifiedMemberRef = useRef(handleIdentifiedMember);
  useEffect(() => {
    handleIdentifiedMemberRef.current = handleIdentifiedMember;
  }, [handleIdentifiedMember]);

  const switchCamera = useCallback(
    async (nextDeviceId: string) => {
      if (!runningRef.current) return;
      const seq = ++switchSeqRef.current;
      switchingRef.current = true;
      setSwitchingCamera(true);
      try {
        stopMediaStream(streamRef.current);
        streamRef.current = null;
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }

        const { stream, activeDeviceId } = await openAttendanceCameraStream(nextDeviceId);
        if (!runningRef.current || seq !== switchSeqRef.current) {
          stopMediaStream(stream);
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const list = await listVideoInputDevices();
        if (!runningRef.current || seq !== switchSeqRef.current) return;
        setCameras(list);
        const resolvedId =
          activeDeviceId && (list.length === 0 || list.some((d) => d.deviceId === activeDeviceId))
            ? activeDeviceId
            : list[0]?.deviceId || '';
        saveCameraId(resolvedId);
        setSelectedCameraId(resolvedId);
        setCameraState('ready');
      } catch (err) {
        if (!runningRef.current || seq !== switchSeqRef.current) return;
        onToast({
          title: isVi ? 'Không thể chuyển camera' : 'Could not switch camera',
          message: err instanceof Error ? err.message : undefined,
          type: 'error',
        });
      } finally {
        if (seq === switchSeqRef.current) {
          switchingRef.current = false;
          setSwitchingCamera(false);
        }
      }
    },
    [isVi, onToast]
  );

  const switchCameraRef = useRef(switchCamera);
  useEffect(() => {
    switchCameraRef.current = switchCamera;
  }, [switchCamera]);

  useEffect(() => {
    runningRef.current = true;
    let timerId = 0;
    let tracker = createLivenessTracker();

    const stopCam = () => {
      runningRef.current = false;
      switchingRef.current = false;
      if (timerId) window.clearTimeout(timerId);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const handleDeviceChange = async () => {
      if (!runningRef.current) return;
      const list = await listVideoInputDevices();
      if (!runningRef.current) return;
      setCameras(list);
      const currentId = selectedCameraIdRef.current;
      if (currentId && list.length > 0 && !list.some((d) => d.deviceId === currentId)) {
        void switchCameraRef.current('');
      }
    };

    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    const boot = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState('error');
        setCameraMsg(
          isVi
            ? 'Trình duyệt không hỗ trợ Camera. Bạn vẫn có thể dùng chế độ dự phòng bên cạnh.'
            : 'Camera not supported. You can still use the fallback mode.'
        );
        return;
      }
      try {
        setCameraState('loading');
        setCameraMsg(isVi ? 'Đang tải AI nhận diện khuôn mặt 1:N...' : 'Loading 1:N Face AI models...');
        await loadFaceModels();
        if (!runningRef.current) return;
        const { stream, activeDeviceId } = await openAttendanceCameraStream(getSavedCameraId());
        if (!runningRef.current) {
          stopMediaStream(stream);
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const list = await listVideoInputDevices();
        if (runningRef.current) {
          setCameras(list);
          const resolvedId =
            activeDeviceId && (list.length === 0 || list.some((d) => d.deviceId === activeDeviceId))
              ? activeDeviceId
              : list[0]?.deviceId || '';
          saveCameraId(resolvedId);
          setSelectedCameraId(resolvedId);
        }
        setCameraState('ready');
        setCameraMsg(
          isVi
            ? 'Đứng trước camera và chớp mắt / quay nhẹ đầu để tự động nhận diện.'
            : 'Stand in front of the camera and blink or gently turn your head.'
        );

        const tick = async () => {
          if (!runningRef.current) return;
          if (trackerResetPendingRef.current) {
            tracker = createLivenessTracker();
            trackerResetPendingRef.current = false;
            setLivenessProgress(0);
          }
          if (!pausedRef.current && !switchingRef.current && !autoProcessingRef.current && videoRef.current && videoRef.current.readyState >= 2) {
            try {
              const frame = await analyzeVideoFrame(videoRef.current, tracker);
              if (!runningRef.current) return;
              setLivenessProgress(frame.livenessProgress);

              const candidateMatch =
                frame.detected && frame.descriptor
                  ? findBestKioskMatch(frame.descriptor, membersRef.current, thresholdRef.current)
                  : null;

              if (candidateMatch) {
                setLiveCandidate({
                  member: candidateMatch.member,
                  distance: candidateMatch.distance,
                  matchPercent: distanceToMatchPercent(candidateMatch.distance),
                });
              } else {
                setLiveCandidate(null);
              }

              // Draw face box overlay on canvas
              const canvas = canvasRef.current;
              const video = videoRef.current;
              if (canvas && video) {
                if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                  canvas.width = video.videoWidth;
                  canvas.height = video.videoHeight;
                }
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  ctx.clearRect(0, 0, canvas.width, canvas.height);
                  if (frame.box) {
                    ctx.strokeStyle =
                      candidateMatch && frame.livenessPassed
                        ? '#7dd3b0'
                        : candidateMatch
                          ? '#f0cf85'
                          : '#8ba3c5';
                    ctx.lineWidth = 3;
                    ctx.strokeRect(frame.box.x, frame.box.y, frame.box.width, frame.box.height);
                  }
                }
              }

              if (!frame.detected) {
                if (tracker.framesWithFace > 0) {
                  tracker = createLivenessTracker();
                  setLivenessProgress(0);
                }
              } else if (frame.livenessPassed && frame.descriptor && candidateMatch && !pausedRef.current && !autoProcessingRef.current) {
                pausedRef.current = true;
                tracker = createLivenessTracker();
                setLivenessProgress(0);
                void handleIdentifiedMemberRef.current(candidateMatch.member, {
                  mode: 'face',
                  faceDescriptor: frame.descriptor,
                  distance: Number(candidateMatch.distance.toFixed(4)),
                  matchPercent: distanceToMatchPercent(candidateMatch.distance),
                  recognizedAt: new Date().toISOString(),
                });
              }
            } catch {
              // ignore frame glitch
            }
          }
          if (runningRef.current) {
            timerId = window.setTimeout(tick, 240);
          }
        };
        timerId = window.setTimeout(tick, 300);
      } catch (err) {
        if (!runningRef.current) return;
        setCameraState('error');
        setCameraMsg(
          isVi
            ? `Không mở được Camera (${err instanceof Error ? err.message : 'lỗi quyền'}). Hãy dùng chế độ dự phòng.`
            : `Camera unavailable (${err instanceof Error ? err.message : 'permission'}). Use fallback mode.`
        );
      }
    };

    void boot();
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      stopCam();
    };
  }, [isVi]);

  const enrolledCount = useMemo(
    () => members.filter((m) => Array.isArray(m.faceDescriptor) && m.faceDescriptor.length === 128).length,
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members.slice(0, 20);
    return members
      .filter(
        (m) =>
          m.displayName.toLowerCase().includes(q) ||
          m.username.toLowerCase().includes(q) ||
          m.subteam.toLowerCase().includes(q) ||
          (m.className || '').toLowerCase().includes(q) ||
          (m.studentCode || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [members, searchQuery]);

  const handleQuickDiscoverablePasskey = () => {
    setPasskeySheetMode('kiosk-discoverable');
  };

  const handleFallbackPasskey = () => {
    if (!fallbackMember) return;
    setPasskeySheetMode('kiosk-user');
  };

  const handlePasskeySheetComplete = useCallback(
    (result: AttendancePasskeyResult) => {
      setPasskeySheetMode(null);
      if (result.kind !== 'auth') return;

      const vu = result.verifiedUser;
      const fromRoster =
        membersRef.current.find((m) => m.userId === vu.id) ||
        (result.mode === 'kiosk-user' && fallbackMember?.userId === vu.id ? fallbackMember : undefined);

      const resolvedMember: KioskMemberItem = {
        userId: vu.id,
        username: vu.username,
        displayName: vu.displayName,
        avatarUrl: vu.avatarUrl ?? fromRoster?.avatarUrl,
        department: vu.department,
        subteam: vu.subteam,
        className: vu.className || fromRoster?.className,
        studentCode: vu.studentCode || fromRoster?.studentCode,
        memberRole: vu.memberRole ?? fromRoster?.memberRole,
        faceStatus: fromRoster?.faceStatus ?? 'none',
        faceDescriptor: fromRoster?.faceDescriptor ?? null,
        hasPasskey: true,
        hasPersonalPin: fromRoster?.hasPersonalPin ?? false,
        setupStatus: fromRoster?.setupStatus,
        activeRecord: vu.activeShift ?? null,
      };

      setFallbackOpen(false);
      setFallbackMember(null);
      setFallbackPin('');
      if (!autoModeRef.current) {
        onToast({
          title: isVi ? `Đã nhận diện: ${resolvedMember.displayName}` : `Identified: ${resolvedMember.displayName}`,
          message: `${getDepartmentLabel(resolvedMember.department, isVi)} · ${getSubteamLabel(resolvedMember.department, resolvedMember.subteam, isVi)}`,
          type: 'success',
        });
      }
      void handleIdentifiedMemberRef.current(resolvedMember, {
        mode: 'passkey',
        biometricToken: result.biometricToken,
        deviceName: vu.deviceName,
        recognizedAt: new Date().toISOString(),
      });
    },
    [fallbackMember, isVi, onToast]
  );

  const availableSessions = useMemo(() => {
    if (!selectedMember) return sessions;
    return sessions.filter(
      (s) => s.departmentScope === 'all' || s.departmentScope === selectedMember.department
    );
  }, [sessions, selectedMember]);

  const handleFallbackPinProceed = async () => {
    if (!fallbackMember || !/^\d{4,6}$/.test(fallbackPin.trim())) {
      onToast({
        title: isVi ? 'Mã PIN cá nhân không hợp lệ' : 'Invalid personal PIN',
        message: isVi ? 'Nhập 4–6 chữ số PIN cá nhân.' : 'Enter a 4–6 digit personal PIN.',
        type: 'warning',
      });
      return;
    }
    setFallbackBusy(true);
    try {
      const pinTrimmed = fallbackPin.trim();
      const targetMember = fallbackMember;
      await apiClient.verifyAttendanceKioskMemberPin(targetMember.userId, pinTrimmed, kioskToken);
      setFallbackOpen(false);
      setFallbackMember(null);
      setFallbackPin('');
      void handleIdentifiedMemberRef.current(targetMember, {
        mode: 'pin',
        personalPin: pinTrimmed,
        recognizedAt: new Date().toISOString(),
      });
    } catch (err) {
      onToast({
        title: isVi ? 'Xác thực PIN cá nhân thất bại' : 'Personal PIN verification failed',
        message: err instanceof ApiError ? err.message : err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setFallbackBusy(false);
    }
  };

  const handleSubmitShift = async () => {
    if (!selectedMember || !verifiedProof) return;
    setSubmitting(true);
    try {
      if (selectedMember.activeRecord) {
        await apiClient.attendanceCheckOut(
          {
            verificationMode: 'kiosk',
            userId: selectedMember.userId,
            worklog: worklog.trim(),
            biometricToken: verifiedProof.biometricToken,
            faceDescriptor: verifiedProof.faceDescriptor,
            livenessPassed: verifiedProof.mode === 'face',
            personalPin: verifiedProof.personalPin,
          },
          kioskToken
        );
        localCheckInAtRef.current.delete(selectedMember.userId);
        setMembers((prev) =>
          prev.map((m) => (m.userId === selectedMember.userId ? { ...m, activeRecord: null } : m))
        );
        onToast({
          title: isVi
            ? `Check-out thành công: ${selectedMember.displayName}`
            : `Checked out: ${selectedMember.displayName}`,
          type: 'success',
        });
      } else {
        const res = await apiClient.attendanceCheckIn(
          {
            verificationMode: 'kiosk',
            userId: selectedMember.userId,
            workMode,
            sessionId: sessionId || undefined,
            goal: goal.trim(),
            biometricToken: verifiedProof.biometricToken,
            faceDescriptor: verifiedProof.faceDescriptor,
            livenessPassed: verifiedProof.mode === 'face',
            personalPin: verifiedProof.personalPin,
          },
          kioskToken
        );
        localCheckInAtRef.current.set(selectedMember.userId, Date.now());
        setMembers((prev) =>
          prev.map((m) =>
            m.userId === selectedMember.userId
              ? {
                  ...m,
                  activeRecord: {
                    id: res.record.id,
                    checkInAt: res.record.checkInAt,
                    workMode: res.record.workMode,
                    goal: res.record.goal,
                    sessionTitle: res.record.sessionTitle,
                  },
                }
              : m
          )
        );
        onToast({
          title: isVi
            ? `Check-in thành công: ${selectedMember.displayName}`
            : `Checked in: ${selectedMember.displayName}`,
          type: 'success',
        });
      }
      resetToNextPerson();
    } catch (err) {
      onToast({
        title: isVi ? 'Chấm công thất bại' : 'Action failed',
        message: err instanceof ApiError ? err.message : err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveQuickNote = async () => {
    if (!autoResult || (autoResult.kind !== 'checked-in' && autoResult.kind !== 'checked-out')) return;
    const trimmed = quickNoteText.trim();
    if (trimmed.length < 3) {
      onToast({
        title: isVi ? 'Ghi chú quá ngắn' : 'Note too short',
        message: isVi ? 'Vui lòng nhập ít nhất 3 ký tự.' : 'Please enter at least 3 characters.',
        type: 'warning',
      });
      return;
    }
    setQuickNoteSaving(true);
    try {
      await apiClient.updateAttendanceKioskRecordNote(
        {
          recordId: autoResult.record.id,
          userId: autoResult.member.userId,
          ...(autoResult.kind === 'checked-in' ? { goal: trimmed } : { worklog: trimmed }),
        },
        kioskToken
      );
      onToast({
        title: isVi ? 'Đã lưu ghi chú công việc' : 'Worklog note saved',
        type: 'success',
      });
      resetToNextPerson();
    } catch (err) {
      onToast({
        title: isVi ? 'Không thể lưu ghi chú' : 'Failed to save note',
        message: err instanceof ApiError ? err.message : err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    } finally {
      setQuickNoteSaving(false);
    }
  };

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.activeRecord)
        .sort((a, b) => Date.parse(b.activeRecord?.checkInAt || '') - Date.parse(a.activeRecord?.checkInAt || '')),
    [members]
  );

  const handleConfirmExit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExitError('');
    setExitBusy(true);
    try {
      await apiClient.verifyAttendanceKioskPin(exitPin.trim());
      setExitModalOpen(false);
      onExit();
    } catch (err) {
      setExitError(err instanceof Error ? err.message : isVi ? 'Sai mã PIN Kiosk.' : 'Invalid Kiosk PIN.');
    } finally {
      setExitBusy(false);
    }
  };

  return (
    <div
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      className="fixed inset-0 z-[100] flex flex-col overflow-y-auto overscroll-contain touch-pan-y"
      style={{ background: 'var(--bg)', color: 'var(--fg)' }}
    >
      {/* Top Kiosk Header */}
      <header
        className="flex items-center justify-between gap-4 px-5 py-4 border-b shrink-0"
        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl font-mono font-bold text-sm"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            LAB
          </span>
          <div>
            <div className="font-bold text-base leading-tight">
              F3DN #25152 · {isVi ? 'Chế độ Kiosk Phòng Lab' : 'Lab Kiosk Mode'}
            </div>
            <div className="text-xs font-mono" style={{ color: 'var(--fg-faint)' }}>
              {isVi
                ? `${enrolledCount}/${members.length} thành viên đã có mẫu khuôn mặt 1:N`
                : `${enrolledCount}/${members.length} members enrolled for 1:N Face AI`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Auto Touchless vs Manual Worklog Toggle */}
          <div
            className="inline-flex items-center rounded-full border p-0.5 text-[11px] font-semibold"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)' }}
            role="group"
            aria-label={isVi ? 'Chế độ chấm công Kiosk' : 'Kiosk attendance mode'}
          >
            <button
              type="button"
              onClick={() => setAutoMode(true)}
              className="px-2.5 py-1 rounded-full border-0 cursor-pointer transition"
              style={{
                background: autoMode ? 'var(--green)' : 'transparent',
                color: autoMode ? 'var(--fg-inverse)' : 'var(--fg-muted)',
              }}
              title={
                isVi
                  ? 'Quét lần 1 tự động Check-in, quét lần 2 tự động Check-out & chuyển người tiếp theo'
                  : 'Scan once to auto Check-in, scan again to auto Check-out & switch to next person'
              }
            >
              <MinimalIllust name="bolt" size={14} /> {isVi ? 'Auto không chạm' : 'Touchless Auto'}
            </button>
            <button
              type="button"
              onClick={() => setAutoMode(false)}
              className="px-2.5 py-1 rounded-full border-0 cursor-pointer transition"
              style={{
                background: !autoMode ? 'var(--accent-fill)' : 'transparent',
                color: !autoMode ? 'var(--on-accent)' : 'var(--fg-muted)',
              }}
              title={
                isVi
                  ? 'Nhận diện xong sẽ mở form nhập mục tiêu / Worklog thủ công'
                  : 'Open manual Goal / Worklog form after recognition'
              }
            >
              <MinimalIllust name="note" size={14} /> {isVi ? 'Thủ công' : 'Manual'}
            </button>
          </div>

          <div className="hidden sm:block font-mono text-lg font-bold tracking-wider" style={{ color: 'var(--fg)' }}>
            {clockText}
          </div>
          <button
            type="button"
            onClick={() => setFallbackOpen(true)}
            className="px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer"
            style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
          >
            {isVi ? 'Dự phòng (Passkey / PIN)' : 'Fallback (Passkey / PIN)'}
          </button>
          <button
            type="button"
            onClick={() => {
              setExitPin('');
              setExitError('');
              setExitModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer"
            style={{ background: 'rgba(242, 139, 130, 0.14)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
          >
            {isVi ? 'Thoát Kiosk' : 'Exit Kiosk'}
          </button>
        </div>
      </header>

      {/* Main Kiosk Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 p-5 max-w-6xl w-full mx-auto items-start">
        {/* Left: Live 1:N Camera */}
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
              {isVi ? 'NHẬN DIỆN KHUÔN MẶT 1:N + LIVENESS' : '1:N AUTO FACE RECOGNITION + LIVENESS'}
            </span>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-mono"
              style={{
                background:
                  selectedMember || autoResult
                    ? 'rgba(240, 207, 133, 0.2)'
                    : cameraState === 'ready'
                      ? 'rgba(125, 211, 176, 0.18)'
                      : 'var(--accent-soft)',
                color:
                  selectedMember || autoResult
                    ? 'var(--amber)'
                    : cameraState === 'ready'
                      ? 'var(--green)'
                      : 'var(--accent)',
              }}
            >
              {switchingCamera
                ? isVi
                  ? 'ĐANG ĐỔI CAM...'
                  : 'SWITCHING...'
                : autoProcessing
                  ? isVi
                    ? 'ĐANG CHẤM CÔNG...'
                    : 'PROCESSING...'
                  : selectedMember || autoResult
                    ? isVi
                      ? 'CHỜ NGƯỜI KẾ TIẾP'
                      : 'NEXT PERSON READY'
                    : cameraState === 'ready'
                      ? autoMode
                        ? isVi
                          ? 'AUTO ĐANG QUÉT'
                          : 'AUTO SCANNING'
                        : isVi
                          ? 'ĐANG QUÉT'
                          : 'SCANNING'
                      : cameraState.toUpperCase()}
            </span>
          </div>

          {/* Kiosk Camera Device Selector */}
          {cameras.length > 0 && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
            >
              <label
                htmlFor="kiosk-camera-select"
                className="font-mono text-[11px] uppercase tracking-wider shrink-0 flex items-center gap-1.5"
                style={{ color: 'var(--fg-muted)' }}
              >
                <span><MinimalIllust name="camera" size={14} /></span>
                <span>{isVi ? 'Chọn Camera' : 'Camera'}</span>
              </label>
              <select
                id="kiosk-camera-select"
                value={selectedCameraId}
                disabled={switchingCamera || cameraState === 'loading'}
                onChange={(e) => void switchCamera(e.target.value)}
                className="flex-1 min-w-[160px] max-w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer disabled:opacity-50"
                style={{
                  background: 'var(--bg-raised)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              >
                {cameras.map((cam) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            className="relative aspect-[4/3] w-full rounded-xl overflow-hidden border"
            style={{ borderColor: 'var(--line)', background: '#010b1f' }}
          >
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full object-cover scale-x-[-1] pointer-events-none"
            />
            {cameraState !== 'ready' && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/90 bg-black/65">
                {cameraMsg}
              </div>
            )}
            {cameraState === 'ready' && liveCandidate && !selectedMember && (
              <div
                className="absolute bottom-3 left-3 right-3 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                style={{
                  background: 'rgba(2, 18, 47, 0.88)',
                  border: '1.5px solid #7dd3b0',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#f0ecdd] truncate">
                    <MinimalIllust name="user" size={14} /> {liveCandidate.member.displayName}
                    {(liveCandidate.member.className || liveCandidate.member.studentCode) && (
                      <span className="ml-2 text-xs font-mono text-[#7dd3b0]">
                        [{[liveCandidate.member.className, liveCandidate.member.studentCode].filter(Boolean).join(' · ')}]
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#c2cfe2] truncate">
                    @{liveCandidate.member.username} · {getDepartmentLabel(liveCandidate.member.department, isVi)} ·{' '}
                    {getSubteamLabel(liveCandidate.member.department, liveCandidate.member.subteam, isVi)}
                  </div>
                </div>
                <span
                  className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold"
                  style={{ background: 'rgba(125, 211, 176, 0.22)', color: '#7dd3b0' }}
                >
                  {liveCandidate.matchPercent}% · {livenessProgress}%
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span style={{ color: 'var(--fg-muted)' }}>{cameraMsg}</span>
              <span className="font-mono" style={{ color: 'var(--accent)' }}>
                {livenessProgress}%
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-sunken)' }}>
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${livenessProgress}%`,
                  background: livenessProgress >= 100 ? 'var(--green)' : 'var(--accent)',
                }}
              />
            </div>
          </div>

          {/* 1-Touch Fingerprint / Passkey Identify Bar */}
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={quickPasskeyBusy}
              onClick={() => void handleQuickDiscoverablePasskey()}
              className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {quickPasskeyBusy
                ? isVi
                  ? 'Đang quét Vân tay / Passkey...'
                  : 'Scanning Passkey...'
                : isVi
                  ? 'Quét Vân tay / Passkey 1 chạm ra tên'
                  : '1-Touch Fingerprint / Passkey Identify'}
            </button>
          </div>
        </div>

        {/* Right: Auto Result / Identified Member Action Card + Live Active Lab List */}
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          {autoResult && selectedMember && verifiedProof ? (
            <div className="space-y-3.5">
              <IdentityRecognitionCard
                compact
                isVi={isVi}
                identity={{
                  userId: selectedMember.userId,
                  username: selectedMember.username,
                  displayName: selectedMember.displayName,
                  avatarUrl: selectedMember.avatarUrl,
                  department: selectedMember.department,
                  subteam: selectedMember.subteam,
                  className: selectedMember.className,
                  studentCode: selectedMember.studentCode,
                  memberRole: selectedMember.memberRole,
                  method:
                    verifiedProof.mode === 'face'
                      ? 'face-1toN'
                      : verifiedProof.mode === 'passkey'
                        ? 'passkey'
                        : 'pin',
                  matchPercent: verifiedProof.matchPercent,
                  faceDistance: verifiedProof.distance,
                  livenessPassed: verifiedProof.mode === 'face',
                  deviceName: verifiedProof.deviceName,
                  hasActiveShift: Boolean(selectedMember.activeRecord),
                  activeShiftGoal: selectedMember.activeRecord?.goal,
                  recognizedAt: verifiedProof.recognizedAt,
                }}
                dismissLabel={isVi ? 'Người tiếp theo' : 'Next'}
                onDismiss={autoResult.kind === 'processing' ? undefined : resetToNextPerson}
              />

              {autoResult.kind === 'processing' && (
                <div
                  className="rounded-xl border p-4 text-sm font-semibold flex items-center gap-3"
                  style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  <span className="inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
                  <span>
                    {autoResult.action === 'check-in'
                      ? isVi
                        ? `Đang tự động Check-in cho ${autoResult.member.displayName}...`
                        : `Auto checking in ${autoResult.member.displayName}...`
                      : isVi
                        ? `Đang tự động kết thúc ca cho ${autoResult.member.displayName}...`
                        : `Auto checking out ${autoResult.member.displayName}...`}
                  </span>
                </div>
              )}

              {autoResult.kind === 'checked-in' && (
                <div
                  className="rounded-xl border p-4 space-y-2"
                  style={{
                    background: 'rgba(125, 211, 176, 0.16)',
                    borderColor: 'var(--green)',
                  }}
                >
                  <div className="text-sm sm:text-base font-bold leading-snug" style={{ color: 'var(--green)' }}>
                    {isVi ? '✓ Bắt đầu tính giờ chấm công' : '✓ Shift timer started'} — {autoResult.member.displayName}
                    {[autoResult.member.className, autoResult.member.studentCode].filter(Boolean).length > 0 && (
                      <span>
                        {' '}
                        · {[autoResult.member.className, autoResult.member.studentCode].filter(Boolean).join(' · ')}
                      </span>
                    )}{' '}
                    · {formatTimeShort(autoResult.record.checkInAt)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
                    <span
                      className="px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold"
                      style={{ background: 'rgba(125, 211, 176, 0.22)', color: 'var(--green)' }}
                    >
                      <MinimalIllust name="school" size={14} /> LAB
                    </span>
                    {autoResult.sessionTitle && (
                      <span className="font-medium" style={{ color: 'var(--fg)' }}>
                        <MinimalIllust name="pin" size={14} /> {autoResult.sessionTitle}
                      </span>
                    )}
                    <span>
                      {isVi
                        ? 'Quét lại khuôn mặt khi ra về để kết thúc ca.'
                        : 'Scan again when leaving to end your shift.'}
                    </span>
                  </div>
                </div>
              )}

              {autoResult.kind === 'checked-out' && (
                <div
                  className="rounded-xl border p-4 space-y-2"
                  style={{
                    background: 'rgba(125, 211, 176, 0.16)',
                    borderColor: 'var(--green)',
                  }}
                >
                  <div className="text-sm sm:text-base font-bold leading-snug" style={{ color: 'var(--green)' }}>
                    {isVi ? '✓ Đã kết thúc ca' : '✓ Shift completed'} — {autoResult.member.displayName} ·{' '}
                    {isVi ? 'Tổng thời gian:' : 'Total time:'}{' '}
                    {formatDurationHm(
                      autoResult.record.durationMinutes,
                      autoResult.record.checkInAt,
                      autoResult.record.checkOutAt
                    )}
                  </div>
                  <div className="text-xs font-mono" style={{ color: 'var(--fg-muted)' }}>
                    {formatTimeShort(autoResult.record.checkInAt)} →{' '}
                    {autoResult.record.checkOutAt ? formatTimeShort(autoResult.record.checkOutAt) : clockText}
                  </div>
                </div>
              )}

              {autoResult.kind === 'cooldown' && (
                <div
                  className="rounded-xl border p-4 space-y-1.5"
                  style={{
                    background: 'rgba(240, 207, 133, 0.14)',
                    borderColor: 'var(--amber)',
                  }}
                >
                  <div className="text-sm font-bold" style={{ color: 'var(--amber)' }}>
                    ⏱{' '}
                    {isVi
                      ? `Vừa mới Check-in lúc ${formatTimeShort(autoResult.checkInAt)} — vui lòng đợi vài giây nếu muốn kết thúc ca`
                      : `Just checked in at ${formatTimeShort(autoResult.checkInAt)} — please wait a few seconds before checking out`}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? `Chống quét đúp: còn khoảng ${autoResult.remainingSeconds}s trước khi cho phép Check-out.`
                      : `Anti-bounce cooldown: ~${autoResult.remainingSeconds}s remaining before check-out is allowed.`}
                  </div>
                </div>
              )}

              {autoResult.kind === 'setup-required' && autoResult.member.setupStatus && (
                <div
                  className="rounded-xl border p-4 space-y-2.5 text-xs"
                  style={{ background: 'rgba(240,207,133,0.1)', borderColor: 'var(--amber)' }}
                >
                  <div className="font-bold text-sm" style={{ color: 'var(--amber)' }}>
                    <MinimalIllust name="lock" size={14} /> {isVi ? 'Chưa hoàn tất Setup bắt buộc' : 'Mandatory Setup Incomplete'}
                  </div>
                  <p className="leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Thành viên này chưa hoàn tất thiết lập sinh trắc học & hồ sơ nên chưa thể Check-in. Vui lòng hoàn tất trên thiết bị cá nhân (Chấm công → Setup):'
                      : 'This member has not completed mandatory profile & biometric setup yet. Please complete Setup on a personal device:'}
                  </p>
                  <ul className="space-y-1 font-semibold" style={{ color: 'var(--fg)' }}>
                    {!autoResult.member.setupStatus.hasProfile && (
                      <li>○ {isVi ? 'Lưu Hồ sơ Ban & Tiểu ban' : 'Save Department & Subteam Profile'}</li>
                    )}
                    {!autoResult.member.setupStatus.hasFace && (
                      <li>
                        ○{' '}
                        {autoResult.member.setupStatus.faceRejected
                          ? isVi
                            ? 'Đăng ký lại Khuôn mặt AI (mẫu cũ bị từ chối)'
                            : 'Re-enroll Face AI (previous template rejected)'
                          : autoResult.member.setupStatus.facePendingApproval
                            ? isVi
                              ? 'Chờ Admin duyệt Khuôn mặt AI'
                              : 'Waiting for Admin Face AI approval'
                            : isVi
                              ? 'Đăng ký Khuôn mặt AI (128-d)'
                              : 'Enroll Face AI (128-d)'}
                      </li>
                    )}
                    {!autoResult.member.setupStatus.hasPasskey && (
                      <li>○ {isVi ? 'Đăng ký Vân tay / Passkey' : 'Register Fingerprint / Passkey'}</li>
                    )}
                  </ul>
                </div>
              )}

              {autoResult.kind === 'error' && (
                <div
                  className="rounded-xl border p-4 space-y-1 text-xs"
                  style={{ background: 'rgba(242, 139, 130, 0.14)', borderColor: 'var(--danger)' }}
                >
                  <div className="font-bold text-sm" style={{ color: 'var(--danger)' }}>
                    ✕ {isVi ? 'Không thể tự động chấm công' : 'Auto attendance failed'}
                  </div>
                  <div style={{ color: 'var(--fg)' }}>{autoResult.message}</div>
                </div>
              )}

              {/* Quick Worklog inline editor (pauses auto countdown) */}
              {quickNoteOpen && (autoResult.kind === 'checked-in' || autoResult.kind === 'checked-out') && (
                <div
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)' }}
                >
                  <label className="block space-y-1.5 text-xs font-semibold">
                    <span>
                      {autoResult.kind === 'checked-in'
                        ? isVi
                          ? 'Ghi nhanh mục tiêu buổi làm việc (Worklog)'
                          : 'Quick Session Goal / Note'
                        : isVi
                          ? 'Ghi nhanh kết quả công việc vừa hoàn thành (Worklog)'
                          : 'Quick Completed Worklog'}
                    </span>
                    <textarea
                      rows={2}
                      autoFocus
                      value={quickNoteText}
                      onChange={(e) => setQuickNoteText(e.target.value)}
                      placeholder={
                        autoResult.kind === 'checked-in'
                          ? isVi
                            ? 'VD: Lắp khung chassis và cân chỉnh cảm biến IMU...'
                            : 'e.g. Assemble chassis and calibrate IMU...'
                          : isVi
                            ? 'VD: Hoàn thiện lắp cụm Intake, test tốc độ motor ổn định...'
                            : 'e.g. Finished intake assembly and tested motor RPM...'
                      }
                      className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={quickNoteSaving || quickNoteText.trim().length < 3}
                      onClick={() => void handleSaveQuickNote()}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                    >
                      {quickNoteSaving
                        ? isVi
                          ? 'Đang lưu...'
                          : 'Saving...'
                        : isVi
                          ? 'Lưu ghi chú & Quét người tiếp theo'
                          : 'Save Note & Next Person'}
                    </button>
                    <button
                      type="button"
                      disabled={quickNoteSaving}
                      onClick={resetToNextPerson}
                      className="py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg-muted)' }}
                    >
                      {isVi ? 'Bỏ qua' : 'Skip'}
                    </button>
                  </div>
                </div>
              )}

              {/* Auto-next countdown bar + action buttons */}
              {autoResult.kind !== 'processing' && (
                <div className="space-y-2.5 pt-0.5">
                  {autoNextTotalMs > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span style={{ color: 'var(--fg-muted)' }}>
                          {autoNextPaused
                            ? isVi
                              ? '⏸ Đã tạm dừng đếm ngược để nhập ghi chú'
                              : '⏸ Countdown paused for quick worklog'
                            : isVi
                              ? `Tự động chuyển sang người tiếp theo sau ${Math.max(1, Math.ceil(autoNextRemainingMs / 1000))}s...`
                              : `Switching to next person in ${Math.max(1, Math.ceil(autoNextRemainingMs / 1000))}s...`}
                        </span>
                        {!autoNextPaused && (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                            {(autoNextRemainingMs / 1000).toFixed(1)}s
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-sunken)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-100"
                          style={{
                            width: `${Math.max(0, Math.min(100, (autoNextRemainingMs / autoNextTotalMs) * 100))}%`,
                            background: autoNextPaused ? 'var(--amber)' : 'var(--green)',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {!quickNoteOpen && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={resetToNextPerson}
                        className="flex-1 py-2.5 px-3.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition hover:brightness-110"
                        style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                      >
                        ➔ {isVi ? 'Quét người tiếp theo ngay' : 'Scan Next Person Now'}
                      </button>
                      {(autoResult.kind === 'checked-in' || autoResult.kind === 'checked-out') && (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoNextPaused(true);
                            setQuickNoteOpen(true);
                          }}
                          className="py-2.5 px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition hover:brightness-110"
                          style={{
                            background: 'var(--bg-sunken)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          <MinimalIllust name="note" size={14} /> {isVi ? 'Ghi nhanh Worklog' : 'Quick Worklog'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : selectedMember && verifiedProof ? (
            <div className="space-y-4">
              <IdentityRecognitionCard
                compact
                isVi={isVi}
                identity={{
                  userId: selectedMember.userId,
                  username: selectedMember.username,
                  displayName: selectedMember.displayName,
                  avatarUrl: selectedMember.avatarUrl,
                  department: selectedMember.department,
                  subteam: selectedMember.subteam,
                  className: selectedMember.className,
                  studentCode: selectedMember.studentCode,
                  memberRole: selectedMember.memberRole,
                  method:
                    verifiedProof.mode === 'face'
                      ? 'face-1toN'
                      : verifiedProof.mode === 'passkey'
                        ? 'passkey'
                        : 'pin',
                  matchPercent: verifiedProof.matchPercent,
                  faceDistance: verifiedProof.distance,
                  livenessPassed: verifiedProof.mode === 'face',
                  deviceName: verifiedProof.deviceName,
                  hasActiveShift: Boolean(selectedMember.activeRecord),
                  activeShiftGoal: selectedMember.activeRecord?.goal,
                  recognizedAt: verifiedProof.recognizedAt,
                }}
                dismissLabel={isVi ? 'Đổi người' : 'Switch'}
                onDismiss={resetToNextPerson}
              />

              {selectedMember.activeRecord ? (
                <div className="space-y-3">
                  <div
                    className="rounded-xl border p-3 text-xs space-y-1"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                  >
                    <div className="font-semibold" style={{ color: 'var(--amber)' }}>
                      {isVi ? 'Đang trong ca làm việc' : 'Currently Checked In'}
                    </div>
                    <div style={{ color: 'var(--fg-muted)' }}>
                      {isVi ? 'Mục tiêu:' : 'Goal:'} {selectedMember.activeRecord.goal}
                    </div>
                  </div>
                  <label className="block space-y-1.5 text-xs font-semibold">
                    <span>{isVi ? 'Kết quả đã hoàn thành (Worklog)' : 'Completed Worklog'}</span>
                    <textarea
                      rows={3}
                      value={worklog}
                      onChange={(e) => setWorklog(e.target.value)}
                      placeholder={
                        isVi
                          ? 'VD: Hoàn thiện lắp cụm Intake, test tốc độ motor ổn định...'
                          : 'e.g. Finished intake assembly and tested motor RPM...'
                      }
                      className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={submitting || worklog.trim().length < 3}
                    onClick={handleSubmitShift}
                    className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--amber)', color: 'var(--fg-inverse)' }}
                  >
                    {submitting
                      ? isVi
                        ? 'Đang lưu...'
                        : 'Saving...'
                      : isVi
                        ? 'Xác nhận Check-out & Lưu Worklog'
                        : 'Confirm Check-out & Save Worklog'}
                  </button>
                </div>
              ) : selectedMember.setupStatus && !selectedMember.setupStatus.isComplete ? (
                <div
                  className="rounded-xl border p-4 space-y-3 text-xs"
                  style={{ background: 'rgba(240,207,133,0.1)', borderColor: 'var(--amber)' }}
                >
                  <div className="font-bold text-sm" style={{ color: 'var(--amber)' }}>
                    <MinimalIllust name="lock" size={14} /> {isVi ? 'Chưa hoàn tất Setup bắt buộc' : 'Mandatory Setup Incomplete'}
                  </div>
                  <p className="leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Thành viên này chưa hoàn tất thiết lập sinh trắc học & hồ sơ nên chưa thể Check-in. Vui lòng đăng nhập trên thiết bị cá nhân vào mục Chấm công → Setup để hoàn tất:'
                      : 'This member has not completed mandatory profile & biometric setup and cannot check in yet. Please sign in on a personal device and complete Setup:'}
                  </p>
                  <ul className="space-y-1 font-semibold" style={{ color: 'var(--fg)' }}>
                    {!selectedMember.setupStatus.hasProfile && (
                      <li>○ {isVi ? 'Lưu Hồ sơ Ban & Tiểu ban' : 'Save Department & Subteam Profile'}</li>
                    )}
                    {!selectedMember.setupStatus.hasFace && (
                      <li>
                        ○{' '}
                        {selectedMember.setupStatus.faceRejected
                          ? isVi
                            ? 'Đăng ký lại Khuôn mặt AI (mẫu cũ bị từ chối)'
                            : 'Re-enroll Face AI (previous template rejected)'
                          : selectedMember.setupStatus.facePendingApproval
                            ? isVi
                              ? 'Chờ Admin duyệt Khuôn mặt AI'
                              : 'Waiting for Admin Face AI approval'
                            : isVi
                              ? 'Đăng ký Khuôn mặt AI (128-d)'
                              : 'Enroll Face AI (128-d)'}
                      </li>
                    )}
                    {!selectedMember.setupStatus.hasPasskey && (
                      <li>○ {isVi ? 'Đăng ký Vân tay / Passkey' : 'Register Fingerprint / Passkey'}</li>
                    )}
                  </ul>
                  <button
                    type="button"
                    onClick={resetToNextPerson}
                    className="w-full py-2.5 rounded-xl font-bold text-xs border cursor-pointer"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  >
                    ← {isVi ? 'Quay lại màn hình Kiosk' : 'Back to Kiosk'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(['lab', 'online'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setWorkMode(m)}
                        className="py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                        style={{
                          background: workMode === m ? 'var(--accent-fill)' : 'var(--bg-sunken)',
                          borderColor: workMode === m ? 'var(--accent)' : 'var(--line)',
                          color: workMode === m ? 'var(--on-accent)' : 'var(--fg)',
                        }}
                      >
                        {m === 'lab' ? (isVi ? 'Tại Lab' : 'At Lab') : 'Online'}
                      </button>
                    ))}
                  </div>

                  {availableSessions.length > 0 && (
                    <label className="block space-y-1 text-xs font-semibold">
                      <span>{isVi ? 'Buổi chuẩn (tuỳ chọn)' : 'Standard Session (optional)'}</span>
                      <select
                        value={sessionId}
                        onChange={(e) => setSessionId(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 text-sm"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        <option value="">{isVi ? '— Ca làm việc tự do —' : '— Flexible / Free Shift —'}</option>
                        {availableSessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="block space-y-1.5 text-xs font-semibold">
                    <span>{isVi ? 'Mục tiêu công việc buổi này' : 'Session Goal'}</span>
                    <textarea
                      rows={3}
                      value={goal}
                      onChange={(e) => setGoal(e.target.value)}
                      placeholder={
                        isVi
                          ? 'VD: Lắp khung chassis và cân chỉnh cảm biến IMU...'
                          : 'e.g. Assemble chassis and calibrate IMU sensor...'
                      }
                      className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={submitting || goal.trim().length < 3}
                    onClick={handleSubmitShift}
                    className="w-full py-3 rounded-xl font-bold text-sm border-0 cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                  >
                    {submitting
                      ? isVi
                        ? 'Đang Check-in...'
                        : 'Checking in...'
                      : isVi
                        ? 'Xác nhận Check-in ngay'
                        : 'Confirm Check-in Now'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div>
              <h2 className="text-lg font-bold">
                {autoMode
                  ? isVi
                    ? 'Máy chấm công tự động sẵn sàng'
                    : 'Touchless Auto Kiosk Ready'
                  : isVi
                    ? 'Đang chờ nhận diện thành viên...'
                    : 'Waiting for member recognition...'}
              </h2>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                {autoMode
                  ? isVi
                    ? 'Quét khuôn mặt 1:N hoặc chạm Passkey lần 1 để bắt đầu tính giờ, quét lại lần 2 để kết thúc ca — tự động chuyển sang người tiếp theo.'
                    : 'Scan your face or tap Passkey once to start shift timer, scan again to end shift — automatically resets for the next member.'
                  : isVi
                    ? 'Đứng trước camera để tự động quét khuôn mặt 1:N, hoặc nhấn nút Dự phòng để chọn tên và xác thực bằng Passkey / PIN cá nhân.'
                    : 'Face the camera for automatic 1:N recognition, or click Fallback to select your account with Passkey / PIN.'}
              </p>
            </div>
          )}

          {/* Always-visible Currently Active Shifts with Live Ticking Timers */}
          <div
            className={`space-y-2 ${selectedMember || autoResult ? 'pt-3 border-t' : ''}`}
            style={{ borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
              <span>
                {isVi ? 'Đang trong ca chấm công' : 'Currently Active'} ({activeMembers.length})
              </span>
              {activeMembers.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--green)' }}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                  LIVE
                </span>
              )}
            </div>
            <div
              data-lenis-prevent
              data-lenis-prevent-wheel
              data-lenis-prevent-touch
              onWheel={(e) => e.stopPropagation()}
              className="max-h-72 overflow-y-auto overscroll-contain touch-pan-y space-y-2 pr-1"
            >
              {activeMembers.map((m) => (
                <div
                  key={m.userId}
                  className="rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      {m.displayName}
                      {(m.className || m.studentCode) && (
                        <span className="ml-1.5 font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                          {[m.className, m.studentCode].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <div className="truncate" style={{ color: 'var(--fg-faint)' }}>
                      {getDepartmentLabel(m.department, isVi)} · {getSubteamLabel(m.department, m.subteam, isVi)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.activeRecord && (
                      <span
                        className="px-2 py-0.5 rounded-full font-mono text-[11px] font-bold tabular-nums"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        title={
                          isVi
                            ? `Bắt đầu lúc ${formatTimeShort(m.activeRecord.checkInAt)}`
                            : `Started at ${formatTimeShort(m.activeRecord.checkInAt)}`
                        }
                      >
                        ⏱ {formatElapsedTimer(m.activeRecord.checkInAt, nowMs)}
                      </span>
                    )}
                    <span
                      className="px-2 py-0.5 rounded-full font-mono text-[10px]"
                      style={{ background: 'rgba(125,211,176,0.16)', color: 'var(--green)' }}
                    >
                      {m.activeRecord?.workMode === 'lab' ? 'LAB' : 'ONLINE'}
                    </span>
                  </div>
                </div>
              ))}
              {activeMembers.length === 0 && (
                <div className="text-xs py-6 text-center" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Chưa có thành viên nào đang trong ca.' : 'No active shifts yet.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fallback Account Picker Modal */}
      {fallbackOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          style={{ background: 'rgba(2,18,47,0.78)', backdropFilter: 'blur(8px)' }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {isVi ? 'Xác thực dự phòng Kiosk' : 'Kiosk Fallback Verification'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFallbackOpen(false);
                  setFallbackMember(null);
                }}
                className="h-8 w-8 rounded-full border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                ✕
              </button>
            </div>

            {!fallbackMember ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isVi ? 'Tìm tên hoặc @username...' : 'Search name or @username...'}
                  className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                />
                <div
                  data-lenis-prevent
                  data-lenis-prevent-wheel
                  data-lenis-prevent-touch
                  onWheel={(e) => e.stopPropagation()}
                  className="max-h-64 overflow-y-auto overscroll-contain touch-pan-y space-y-1.5"
                >
                  {filteredMembers.map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => setFallbackMember(m)}
                      className="w-full text-left rounded-xl border px-3 py-2 flex items-center justify-between cursor-pointer hover:brightness-110"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                    >
                      <div>
                        <div className="text-sm font-semibold">{m.displayName}</div>
                        <div className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                          @{m.username} · {getDepartmentLabel(m.department, isVi)}
                        </div>
                      </div>
                      <span
                        className="text-[11px] font-mono"
                        style={{
                          color:
                            !m.activeRecord && m.setupStatus && !m.setupStatus.isComplete
                              ? 'var(--amber)'
                              : 'var(--accent)',
                        }}
                      >
                        {m.activeRecord
                          ? 'Check-out →'
                          : m.setupStatus && !m.setupStatus.isComplete
                            ? isVi
                              ? 'Chưa Setup'
                              : 'Setup Req.'
                            : 'Check-in →'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  className="rounded-xl border p-3 text-sm"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                >
                  <div className="font-bold">{fallbackMember.displayName}</div>
                  <div className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                    @{fallbackMember.username}
                  </div>
                </div>

                {fallbackMember.hasPasskey && (
                  <button
                    type="button"
                    disabled={fallbackBusy || passkeySheetMode !== null}
                    onClick={handleFallbackPasskey}
                    className="w-full py-2.5 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                    style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    {passkeySheetMode === 'kiosk-user'
                      ? isVi
                        ? 'Đang quét Passkey...'
                        : 'Scanning Passkey...'
                      : isVi
                        ? 'Quét Vân tay / Passkey'
                        : 'Verify with Passkey'}
                  </button>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-semibold">
                    {isVi ? 'Hoặc nhập Mã PIN cá nhân (4–6 số)' : 'Or enter Personal PIN (4–6 digits)'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={fallbackPin}
                      onChange={(e) => setFallbackPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••"
                      className="flex-1 rounded-xl border px-3 py-2 text-sm font-mono tracking-widest outline-none"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    />
                    <button
                      type="button"
                      disabled={fallbackBusy}
                      onClick={() => void handleFallbackPinProceed()}
                      className="px-4 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--green)', color: 'var(--fg-inverse)' }}
                    >
                      {fallbackBusy ? '...' : isVi ? 'Tiếp tục' : 'Continue'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFallbackMember(null)}
                  className="text-xs underline bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--fg-faint)' }}
                >
                  ← {isVi ? 'Chọn tài khoản khác' : 'Choose another account'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Exit Kiosk PIN Modal */}
      {exitModalOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          style={{ background: 'rgba(2,18,47,0.78)', backdropFilter: 'blur(8px)' }}
        >
          <form
            onSubmit={handleConfirmExit}
            className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
          >
            <h3 className="font-bold text-base">
              {isVi ? 'Nhập mã PIN Kiosk để thoát' : 'Enter Kiosk PIN to Exit'}
            </h3>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={exitPin}
              onChange={(e) => setExitPin(e.target.value)}
              placeholder={isVi ? 'Mã PIN quản trị Kiosk...' : 'Admin Kiosk PIN...'}
              className="w-full rounded-xl border px-3 py-2.5 text-sm font-mono tracking-widest outline-none"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
            />
            {exitError && (
              <div className="text-xs" style={{ color: 'var(--danger)' }}>
                {exitError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitModalOpen(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={exitBusy || !exitPin.trim()}
                className="px-4 py-2 rounded-full text-xs font-bold border-0 cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--danger)', color: '#fff' }}
              >
                {exitBusy ? '...' : isVi ? 'Mở khóa & Thoát' : 'Unlock & Exit'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Lucian #232 Passkey Fingerprint Sheet (Kiosk 1-Touch / Fallback User) */}
      <AttendancePasskeySheet
        open={passkeySheetMode !== null}
        mode={passkeySheetMode || 'kiosk-discoverable'}
        isVi={isVi}
        kioskToken={kioskToken}
        targetUserId={passkeySheetMode === 'kiosk-user' ? fallbackMember?.userId : undefined}
        memberPreview={
          passkeySheetMode === 'kiosk-user' && fallbackMember
            ? {
                displayName: fallbackMember.displayName,
                username: fallbackMember.username,
                avatarUrl: fallbackMember.avatarUrl,
                className: fallbackMember.className,
                studentCode: fallbackMember.studentCode,
                department: fallbackMember.department,
                subteam: fallbackMember.subteam,
              }
            : null
        }
        onClose={() => setPasskeySheetMode(null)}
        onComplete={handlePasskeySheetComplete}
      />
    </div>
  );
};
