import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinimalIllust } from '../../components/MinimalIllustrations';
import {
  analyzeVideoFrame,
  createLivenessTracker,
  distanceToMatchPercent,
  euclideanDistance,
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
import {
  getDepartmentLabel,
  getSubteamLabel,
  type AttendanceDepartment,
} from '../../types/attendance';

export interface FaceScanResult {
  descriptor: number[];
  livenessPassed: boolean;
  distance?: number;
  matchPercent?: number;
}

export interface FaceScannerMemberInfo {
  displayName: string;
  username: string;
  department?: AttendanceDepartment;
  subteam?: string;
  className?: string;
  studentCode?: string;
}

interface FaceScannerModalProps {
  open: boolean;
  mode: 'enroll' | 'verify';
  isVi: boolean;
  referenceDescriptor?: number[] | null;
  memberInfo?: FaceScannerMemberInfo | null;
  threshold?: number;
  title?: string;
  onSuccess: (result: FaceScanResult) => void;
  onClose: () => void;
}

export const FaceScannerModal: React.FC<FaceScannerModalProps> = ({
  open,
  mode,
  isVi,
  referenceDescriptor,
  memberInfo,
  threshold = 0.52,
  title,
  onSuccess,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runningRef = useRef(false);
  const completedRef = useRef(false);
  const switchingRef = useRef(false);
  const switchSeqRef = useRef(0);
  const onSuccessRef = useRef(onSuccess);
  const memberInfoRef = useRef(memberInfo);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);
  useEffect(() => {
    memberInfoRef.current = memberInfo;
  }, [memberInfo]);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [faceDetected, setFaceDetected] = useState(false);
  const [livenessProgress, setLivenessProgress] = useState(0);
  const [livenessPassed, setLivenessPassed] = useState(false);
  const [liveDistance, setLiveDistance] = useState<number | null>(null);
  const [matchedBanner, setMatchedBanner] = useState<{ matchPercent: number; distance: number } | null>(null);
  const [hintText, setHintText] = useState('');
  const [cameras, setCameras] = useState<CameraDeviceOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(() => getSavedCameraId());
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const selectedCameraIdRef = useRef(selectedCameraId);
  useEffect(() => {
    selectedCameraIdRef.current = selectedCameraId;
  }, [selectedCameraId]);

  const switchCamera = useCallback(
    async (nextDeviceId: string) => {
      if (!runningRef.current || completedRef.current) return;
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
        if (!runningRef.current || completedRef.current || seq !== switchSeqRef.current) {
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
      } catch (err) {
        if (!runningRef.current || seq !== switchSeqRef.current) return;
        const msg = err instanceof Error ? err.message : '';
        setHintText(
          isVi
            ? `Không thể chuyển sang camera đã chọn (${msg || 'lỗi thiết bị'}).`
            : `Could not switch to selected camera (${msg || 'device error'}).`
        );
      } finally {
        if (seq === switchSeqRef.current) {
          switchingRef.current = false;
          setSwitchingCamera(false);
        }
      }
    },
    [isVi]
  );

  const switchCameraRef = useRef(switchCamera);
  useEffect(() => {
    switchCameraRef.current = switchCamera;
  }, [switchCamera]);

  useEffect(() => {
    if (!open) return undefined;
    runningRef.current = true;
    completedRef.current = false;
    setStatus('loading');
    setErrorMsg('');
    setFaceDetected(false);
    setLivenessProgress(0);
    setLivenessPassed(false);
    setLiveDistance(null);
    setMatchedBanner(null);
    setHintText(isVi ? 'Đang tải mô hình AI khuôn mặt trên thiết bị...' : 'Loading on-device face AI models...');

    const tracker = createLivenessTracker();
    let timerId = 0;
    let finishTimerId = 0;

    const stopAll = () => {
      runningRef.current = false;
      switchingRef.current = false;
      if (timerId) window.clearTimeout(timerId);
      if (finishTimerId) window.clearTimeout(finishTimerId);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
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

    const start = async () => {
      if (mode === 'verify' && (!referenceDescriptor || referenceDescriptor.length !== 128)) {
        setStatus('error');
        setErrorMsg(
          isVi
            ? 'Tài khoản chưa có mẫu khuôn mặt 128-d hợp lệ. Vui lòng đăng ký khuôn mặt trong khu vực Setup trước.'
            : 'No valid 128-d face template found. Please enroll your face in the Setup hub first.'
        );
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorMsg(
          isVi
            ? 'Trình duyệt không hỗ trợ truy cập Camera (cần HTTPS hoặc localhost).'
            : 'Camera access is not supported in this browser (requires HTTPS or localhost).'
        );
        return;
      }

      try {
        await loadFaceModels();
        if (!runningRef.current) return;

        setHintText(isVi ? 'Đang mở camera...' : 'Opening camera...');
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
        setStatus('ready');
        setHintText(
          isVi
            ? 'Đưa khuôn mặt vào khung, sau đó chớp mắt hoặc quay nhẹ đầu.'
            : 'Center your face, then blink or gently turn your head.'
        );

        const loop = async () => {
          if (!runningRef.current || completedRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!switchingRef.current && video && video.readyState >= 2) {
            try {
              const frame = await analyzeVideoFrame(video, tracker);
              if (!runningRef.current) return;

              setFaceDetected(frame.detected);
              setLivenessProgress(frame.livenessProgress);
              setLivenessPassed(frame.livenessPassed);

              // Compute live distance during verify mode even before liveness finishes
              let frameDist: number | null = null;
              if (
                mode === 'verify' &&
                frame.descriptor &&
                referenceDescriptor &&
                referenceDescriptor.length === 128
              ) {
                frameDist = euclideanDistance(frame.descriptor, referenceDescriptor);
                setLiveDistance(frameDist);
              } else if (!frame.detected) {
                setLiveDistance(null);
              }

              // Draw overlay box
              if (canvas) {
                if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                  canvas.width = video.videoWidth;
                  canvas.height = video.videoHeight;
                }
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  ctx.clearRect(0, 0, canvas.width, canvas.height);
                  if (frame.box) {
                    const isMatchedNow = frameDist !== null && frameDist <= threshold;
                    ctx.strokeStyle =
                      frame.livenessPassed && (mode === 'enroll' || isMatchedNow)
                        ? '#7dd3b0'
                        : isMatchedNow
                          ? '#f0cf85'
                          : '#8ba3c5';
                    ctx.lineWidth = 3;
                    ctx.strokeRect(frame.box.x, frame.box.y, frame.box.width, frame.box.height);
                  }
                }
              }

              if (!frame.detected) {
                setHintText(
                  isVi
                    ? 'Chưa thấy khuôn mặt — hãy nhìn thẳng vào camera ở nơi đủ sáng.'
                    : 'No face detected — please face the camera in good lighting.'
                );
              } else if (!frame.livenessPassed) {
                setHintText(
                  isVi
                    ? 'Kiểm tra người thật: hãy chớp mắt hoặc quay nhẹ đầu sang trái/phải.'
                    : 'Liveness check: please blink or gently turn your head.'
                );
              } else if (frame.descriptor) {
                if (mode === 'enroll') {
                  completedRef.current = true;
                  stopAll();
                  onSuccessRef.current({ descriptor: frame.descriptor, livenessPassed: true });
                  return;
                }

                if (mode === 'verify' && frameDist !== null) {
                  if (frameDist <= threshold) {
                    const pct = distanceToMatchPercent(frameDist);
                    const roundedDist = Number(frameDist.toFixed(4));
                    completedRef.current = true;
                    setMatchedBanner({ matchPercent: pct, distance: roundedDist });
                    const activeName = memberInfoRef.current?.displayName;
                    setHintText(
                      isVi
                        ? `Đã nhận diện: ${activeName || 'Thành viên F3DN'} (${pct}%) ✓`
                        : `Recognized: ${activeName || 'F3DN Member'} (${pct}%) ✓`
                    );
                    const finalDescriptor = frame.descriptor;
                    finishTimerId = window.setTimeout(() => {
                      stopAll();
                      onSuccessRef.current({
                        descriptor: finalDescriptor,
                        livenessPassed: true,
                        distance: roundedDist,
                        matchPercent: pct,
                      });
                    }, 650);
                    return;
                  } else {
                    setHintText(
                      isVi
                        ? `Độ lệch khuôn mặt ${frameDist.toFixed(2)} (cần ≤ ${threshold}). Hãy nhìn thẳng hơn vào camera.`
                        : `Face distance ${frameDist.toFixed(2)} (needs ≤ ${threshold}). Look directly at the camera.`
                    );
                  }
                }
              }
            } catch {
              // ignore transient frame errors
            }
          }
          if (runningRef.current && !completedRef.current) {
            timerId = window.setTimeout(loop, 180);
          }
        };

        timerId = window.setTimeout(loop, 240);
      } catch (err) {
        if (!runningRef.current) return;
        setStatus('error');
        const msg = err instanceof Error ? err.message : '';
        if (/Permission|NotAllowed/i.test(msg)) {
          setErrorMsg(
            isVi
              ? 'Bạn đã từ chối quyền Camera. Hãy cấp quyền Camera trong thanh địa chỉ trình duyệt rồi thử lại.'
              : 'Camera permission was denied. Please allow camera access in your browser settings and retry.'
          );
        } else if (/NotFound|DevicesNotFound/i.test(msg)) {
          setErrorMsg(
            isVi
              ? 'Không tìm thấy thiết bị Camera trên máy này.'
              : 'No camera device was found on this machine.'
          );
        } else {
          setErrorMsg(
            isVi
              ? `Không thể khởi động Camera / AI khuôn mặt: ${msg || 'Lỗi không xác định'}`
              : `Could not start Camera / Face AI: ${msg || 'Unknown error'}`
          );
        }
      }
    };

    void start();

    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      stopAll();
    };
  }, [open, mode, isVi, referenceDescriptor, threshold]);

  if (!open) return null;

  return (
    <div
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
      style={{ background: 'rgba(2, 18, 47, 0.78)', backdropFilter: 'blur(10px)' }}
      role="dialog"
      aria-modal="true"
    >
      <div
        data-lenis-prevent
        data-lenis-prevent-wheel
        data-lenis-prevent-touch
        onWheel={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border p-5 shadow-2xl"
        style={{
          background: 'var(--bg-raised)',
          borderColor: 'var(--line-strong)',
          color: 'var(--fg)',
        }}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--fg-faint)' }}>
              {mode === 'enroll'
                ? isVi
                  ? 'ĐĂNG KÝ MẪU 128-D · ON-DEVICE AI'
                  : 'ENROLL 128-D TEMPLATE · ON-DEVICE AI'
                : isVi
                  ? 'XÁC THỰC KHUÔN MẶT 1:1 + LIVENESS'
                  : '1:1 FACE VERIFICATION + LIVENESS'}
            </div>
            <h3 className="text-lg font-bold mt-0.5">
              {title ||
                (mode === 'enroll'
                  ? isVi
                    ? 'Quét khuôn mặt đăng ký'
                    : 'Enroll Face Template'
                  : isVi
                    ? 'Xác thực khuôn mặt'
                    : 'Verify Face')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full border flex items-center justify-center cursor-pointer"
            style={{ background: 'var(--bg-glass)', borderColor: 'var(--line)', color: 'var(--fg)' }}
            aria-label={isVi ? 'Đóng' : 'Close'}
          >
            ✕
          </button>
        </div>

        {status === 'error' ? (
          <div
            className="rounded-xl border p-4 text-sm space-y-3"
            style={{ borderColor: 'var(--danger)', background: 'rgba(242, 139, 130, 0.08)' }}
          >
            <div className="font-semibold" style={{ color: 'var(--danger)' }}>
              {isVi ? 'Không thể mở Camera' : 'Camera Unavailable'}
            </div>
            <p style={{ color: 'var(--fg-muted)' }}>{errorMsg}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Camera Device Selector Bar */}
            {cameras.length > 0 && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--line)' }}
              >
                <label
                  htmlFor="face-modal-camera-select"
                  className="font-mono text-[11px] uppercase tracking-wider shrink-0 flex items-center gap-1.5"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  <MinimalIllust name="camera" size={14} />
                  <span>{isVi ? 'Chọn Camera' : 'Camera'}</span>
                </label>
                <select
                  id="face-modal-camera-select"
                  value={selectedCameraId}
                  disabled={switchingCamera || status === 'loading'}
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
                {switchingCamera && (
                  <span className="text-[11px] font-mono shrink-0" style={{ color: 'var(--accent)' }}>
                    {isVi ? 'Đang đổi...' : 'Switching...'}
                  </span>
                )}
              </div>
            )}

            <div
              className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border"
              style={{ borderColor: 'var(--line-strong)', background: '#010b1f' }}
            >
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-cover scale-x-[-1] pointer-events-none"
              />
              {status === 'loading' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-xs font-mono text-white">
                  <div className="h-6 w-6 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  <span>{hintText}</span>
                </div>
              )}
              {status === 'ready' && (
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold"
                    style={{
                      background: faceDetected ? 'rgba(125, 211, 176, 0.22)' : 'rgba(13, 32, 62, 0.78)',
                      color: faceDetected ? '#7dd3b0' : '#f0ecdd',
                      border: '1px solid rgba(255,255,255,0.16)',
                    }}
                  >
                    {faceDetected
                      ? isVi
                        ? 'Đã thấy khuôn mặt'
                        : 'Face detected'
                      : isVi
                        ? 'Đang tìm khuôn mặt...'
                        : 'Searching face...'}
                  </span>
                  {liveDistance !== null && (
                    <span
                      className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold"
                      style={{
                        background: 'rgba(13, 32, 62, 0.84)',
                        color: liveDistance <= threshold ? '#7dd3b0' : '#f0cf85',
                        border: '1px solid rgba(255,255,255,0.16)',
                      }}
                    >
                      {distanceToMatchPercent(liveDistance)}% · Δ{liveDistance.toFixed(2)}
                    </span>
                  )}
                </div>
              )}

              {/* Live Name Tag Overlay on Camera Frame */}
              {status === 'ready' &&
                memberInfo &&
                (matchedBanner || (mode === 'verify' && liveDistance !== null && liveDistance <= threshold) || (mode === 'enroll' && faceDetected)) && (
                  <div
                    className="absolute bottom-3 left-3 right-3 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                    style={{
                      background: matchedBanner
                        ? 'rgba(10, 48, 36, 0.92)'
                        : 'rgba(2, 18, 47, 0.84)',
                      border: matchedBanner
                        ? '1.5px solid #7dd3b0'
                        : '1px solid rgba(240, 236, 221, 0.25)',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#f0ecdd] truncate">
                        {matchedBanner ? '✓ ' : ''}
                        {memberInfo.displayName}
                        {(memberInfo.className || memberInfo.studentCode) && (
                          <span className="ml-1.5 text-[11px] font-mono text-[#7dd3b0]">
                            [{[memberInfo.className, memberInfo.studentCode].filter(Boolean).join(' · ')}]
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#c2cfe2] truncate">
                        @{memberInfo.username}
                        {memberInfo.department
                          ? ` · ${getDepartmentLabel(memberInfo.department, isVi)}${
                              memberInfo.subteam
                                ? ` · ${getSubteamLabel(memberInfo.department, memberInfo.subteam, isVi)}`
                                : ''
                            }`
                          : ''}
                      </div>
                    </div>
                    <span
                      className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold"
                      style={{
                        background: matchedBanner ? '#7dd3b0' : 'rgba(125, 211, 176, 0.2)',
                        color: matchedBanner ? '#02122f' : '#7dd3b0',
                      }}
                    >
                      {matchedBanner
                        ? `${matchedBanner.matchPercent}% ✓`
                        : mode === 'enroll'
                          ? isVi
                            ? 'ĐANG LẤY MẪU'
                            : 'ENROLLING'
                          : liveDistance !== null
                            ? `${distanceToMatchPercent(liveDistance)}%`
                            : 'OK'}
                    </span>
                  </div>
                )}
            </div>

            {/* Liveness progress bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? 'Kiểm tra người thật (Liveness)' : 'Liveness Verification'}
                </span>
                <span className="font-mono font-semibold" style={{ color: livenessPassed ? 'var(--green)' : 'var(--accent)' }}>
                  {livenessPassed ? (isVi ? 'Đã đạt ✓' : 'Passed ✓') : `${livenessProgress}%`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-sunken)' }}>
                <div
                  className="h-full transition-all duration-200 rounded-full"
                  style={{
                    width: `${livenessProgress}%`,
                    background: livenessPassed ? 'var(--green)' : 'var(--accent)',
                  }}
                />
              </div>
              <p className="text-xs" style={{ color: 'var(--fg-faint)' }}>
                {hintText}
              </p>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] inline-flex items-center gap-1" style={{ color: 'var(--fg-faint)' }}>
                <MinimalIllust name="lock" size={12} />
                {isVi
                  ? 'Xử lý 100% trên trình duyệt — không gửi ảnh lên máy chủ.'
                  : '100% on-device AI — no raw photo leaves your browser.'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ background: 'var(--bg-glass)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
