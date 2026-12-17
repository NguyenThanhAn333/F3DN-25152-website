export const ATTENDANCE_CAMERA_STORAGE_KEY = 'f3dn_attendance_camera_id';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export function getSavedCameraId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(ATTENDANCE_CAMERA_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveCameraId(deviceId: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (deviceId) {
      window.localStorage.setItem(ATTENDANCE_CAMERA_STORAGE_KEY, deviceId);
    } else {
      window.localStorage.removeItem(ATTENDANCE_CAMERA_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in private mode
  }
}

export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore individual track stop errors
      }
    });
  } catch {
    // ignore
  }
}

export async function listVideoInputDevices(): Promise<CameraDeviceOption[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = all.filter((d) => d.kind === 'videoinput');
    return videoInputs.map((d, idx) => ({
      deviceId: d.deviceId,
      label: d.label?.trim() || `Camera ${idx + 1}`,
    }));
  } catch {
    return [];
  }
}

export async function openAttendanceCameraStream(preferredDeviceId?: string): Promise<{
  stream: MediaStream;
  activeDeviceId: string;
  fellBackToDefault: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('CAMERA_NOT_SUPPORTED');
  }

  const cleanPreferred = (preferredDeviceId || '').trim();
  if (cleanPreferred) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: cleanPreferred },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      const activeDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId || cleanPreferred;
      return { stream, activeDeviceId, fellBackToDefault: false };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      // If user explicitly denied camera permission, rethrow immediately
      if (/NotAllowed|Permission/i.test(name)) {
        throw err;
      }
      // Saved camera was disconnected or overconstrained -> clear saved ID and fallback to default
      saveCameraId('');
    }
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: 'user',
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
    audio: false,
  });
  const activeDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId || '';
  return { stream, activeDeviceId, fellBackToDefault: Boolean(cleanPreferred) };
}
