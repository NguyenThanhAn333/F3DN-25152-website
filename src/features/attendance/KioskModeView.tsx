import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient, ApiError } from '../../services/apiClient';
import {
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceSessionItem,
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

  // Identified member (either by 1:N Face AI, 1-touch Passkey, or Fallback)
  const [selectedMember, setSelectedMember] = useState<KioskMemberItem | null>(null);
  const [verifiedProof, setVerifiedProof] = useState<{
    mode: 'face' | 'passkey' | 'pin';
    faceDescriptor?: number[];
    biometricToken?: string;
    personalPin?: string;
    distance?: number;
    matchPercent?: number;
    deviceName?: string;
    recognizedAt: string;
  } | null>(null);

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

  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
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

  // Camera + 1:N auto face recognition loop
  const membersRef = useRef<KioskMemberItem[]>([]);
  const thresholdRef = useRef(0.52);
  const pausedRef = useRef(false);
  useEffect(() => {
    membersRef.current = members;
  }, [members]);
  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);
  useEffect(() => {
    pausedRef.current = Boolean(selectedMember) || fallbackOpen || exitModalOpen || passkeySheetMode !== null;
    if (pausedRef.current && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  }, [selectedMember, fallbackOpen, exitModalOpen, passkeySheetMode]);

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
          if (!pausedRef.current && !switchingRef.current && videoRef.current && videoRef.current.readyState >= 2) {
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
              } else if (frame.livenessPassed && frame.descriptor && candidateMatch) {
                setSelectedMember(candidateMatch.member);
                setVerifiedProof({
                  mode: 'face',
                  faceDescriptor: frame.descriptor,
                  distance: Number(candidateMatch.distance.toFixed(4)),
                  matchPercent: distanceToMatchPercent(candidateMatch.distance),
                  recognizedAt: new Date().toISOString(),
                });
                setLiveCandidate(null);
                setGoal('');
                setWorklog('');
                tracker = createLivenessTracker();
                setLivenessProgress(0);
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
        activeRecord: vu.activeShift ?? null,
      };

      setSelectedMember(resolvedMember);
      setVerifiedProof({
        mode: 'passkey',
        biometricToken: result.biometricToken,
        deviceName: vu.deviceName,
        recognizedAt: new Date().toISOString(),
      });
      setGoal('');
      setWorklog('');
      setFallbackOpen(false);
      setFallbackMember(null);
      setFallbackPin('');
      onToast({
        title: isVi ? `Đã nhận diện: ${resolvedMember.displayName}` : `Identified: ${resolvedMember.displayName}`,
        message: `${getDepartmentLabel(resolvedMember.department, isVi)} · ${getSubteamLabel(resolvedMember.department, resolvedMember.subteam, isVi)}`,
        type: 'success',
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
      await apiClient.verifyAttendanceKioskMemberPin(fallbackMember.userId, fallbackPin.trim(), kioskToken);
      setSelectedMember(fallbackMember);
      setVerifiedProof({
        mode: 'pin',
        personalPin: fallbackPin.trim(),
        recognizedAt: new Date().toISOString(),
      });
      setSessionId('');
      setFallbackOpen(false);
      setFallbackMember(null);
      setFallbackPin('');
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
        onToast({
          title: isVi
            ? `Check-out thành công: ${selectedMember.displayName}`
            : `Checked out: ${selectedMember.displayName}`,
          type: 'success',
        });
      } else {
        await apiClient.attendanceCheckIn(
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
        onToast({
          title: isVi
            ? `Check-in thành công: ${selectedMember.displayName}`
            : `Checked in: ${selectedMember.displayName}`,
          type: 'success',
        });
      }
      setSelectedMember(null);
      setVerifiedProof(null);
      setGoal('');
      setWorklog('');
      await refreshRoster();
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

        <div className="flex items-center gap-3">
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
            {isVi ? '🔒 Thoát Kiosk' : '🔒 Exit Kiosk'}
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
                background: cameraState === 'ready' ? 'rgba(125, 211, 176, 0.18)' : 'var(--accent-soft)',
                color: cameraState === 'ready' ? 'var(--green)' : 'var(--accent)',
              }}
            >
              {switchingCamera
                ? isVi
                  ? 'ĐANG ĐỔI CAM...'
                  : 'SWITCHING...'
                : cameraState === 'ready'
                  ? isVi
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
                <span>📷</span>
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
                    👤 {liveCandidate.member.displayName}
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
                  ? '👆 Quét Vân tay / Passkey 1 chạm ra tên'
                  : '👆 1-Touch Fingerprint / Passkey Identify'}
            </button>
          </div>
        </div>

        {/* Right: Identified Member Action Card OR Active Lab List */}
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
        >
          {selectedMember && verifiedProof ? (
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
                onDismiss={() => {
                  setSelectedMember(null);
                  setVerifiedProof(null);
                }}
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
                    🔒 {isVi ? 'Chưa hoàn tất Setup bắt buộc' : 'Mandatory Setup Incomplete'}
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
                    onClick={() => {
                      setSelectedMember(null);
                      setVerifiedProof(null);
                    }}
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
                        {m === 'lab' ? (isVi ? '🏫 Tại Lab' : '🏫 At Lab') : '💻 Online'}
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
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold">
                  {isVi ? 'Đang chờ nhận diện thành viên...' : 'Waiting for member recognition...'}
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                  {isVi
                    ? 'Đứng trước camera để tự động quét khuôn mặt 1:N, hoặc nhấn nút Dự phòng để chọn tên và xác thực bằng Passkey / PIN cá nhân.'
                    : 'Face the camera for automatic 1:N recognition, or click Fallback to select your account with Passkey / PIN.'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? 'Đang có mặt tại Lab / Online' : 'Currently Active'} (
                  {members.filter((m) => m.activeRecord).length})
                </div>
                <div
                  data-lenis-prevent
                  data-lenis-prevent-wheel
                  data-lenis-prevent-touch
                  onWheel={(e) => e.stopPropagation()}
                  className="max-h-72 overflow-y-auto overscroll-contain touch-pan-y space-y-2 pr-1"
                >
                  {members
                    .filter((m) => m.activeRecord)
                    .map((m) => (
                      <div
                        key={m.userId}
                        className="rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
                      >
                        <div>
                          <div className="font-semibold">{m.displayName}</div>
                          <div style={{ color: 'var(--fg-faint)' }}>
                            {getDepartmentLabel(m.department, isVi)} · {getSubteamLabel(m.department, m.subteam, isVi)}
                          </div>
                        </div>
                        <span
                          className="px-2 py-0.5 rounded-full font-mono text-[10px]"
                          style={{ background: 'rgba(125,211,176,0.16)', color: 'var(--green)' }}
                        >
                          {m.activeRecord?.workMode === 'lab' ? 'LAB' : 'ONLINE'}
                        </span>
                      </div>
                    ))}
                  {members.filter((m) => m.activeRecord).length === 0 && (
                    <div className="text-xs py-6 text-center" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Chưa có thành viên nào đang trong ca.' : 'No active shifts yet.'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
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
                        ? '👆 Quét Vân tay / Passkey'
                        : '👆 Verify with Passkey'}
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
