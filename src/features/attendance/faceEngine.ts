import type { KioskMemberItem } from '../../types/attendance';

type FaceApiModule = typeof import('@vladmandic/face-api');

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsLoadingPromise: Promise<FaceApiModule> | null = null;
let modelsLoaded = false;

const MODEL_URL = './models/face-api';

async function ensureTfBackendReady(faceapi: FaceApiModule): Promise<void> {
  const tfAny = (faceapi as unknown as {
    tf?: {
      setBackend?: (name: string) => Promise<boolean>;
      ready?: () => Promise<void>;
      getBackend?: () => string | undefined;
    };
  }).tf;

  if (!tfAny) return;

  const preferredBackends = ['webgl', 'cpu'];
  const current = tfAny.getBackend?.();
  if (current && preferredBackends.includes(current)) {
    await tfAny.ready?.();
    return;
  }

  for (const backend of preferredBackends) {
    try {
      const ok = await tfAny.setBackend?.(backend);
      await tfAny.ready?.();
      if (ok !== false && tfAny.getBackend?.()) {
        return;
      }
    } catch {
      // Try next backend fallback
    }
  }

  await tfAny.ready?.();
}

export async function loadFaceModels(): Promise<FaceApiModule> {
  if (modelsLoaded && faceApiPromise) {
    return faceApiPromise;
  }
  if (!modelsLoadingPromise) {
    modelsLoadingPromise = (async () => {
      if (!faceApiPromise) {
        faceApiPromise = import('@vladmandic/face-api');
      }
      const faceapi = await faceApiPromise;
      await ensureTfBackendReady(faceapi);
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      modelsLoaded = true;
      return faceapi;
    })().catch((err) => {
      modelsLoadingPromise = null;
      throw err;
    });
  }
  return modelsLoadingPromise;
}

export function euclideanDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Converts a 128-d L2-normalized face descriptor Euclidean distance into a 0..100% similarity score.
 * Cosine similarity for unit vectors is 1 - d^2 / 2 (e.g. d=0.30 -> 96%, d=0.52 -> 86%).
 */
export function distanceToMatchPercent(distance: number): number {
  if (!Number.isFinite(distance) || distance < 0) return 0;
  const cosineSim = 1 - (distance * distance) / 2;
  return Math.max(0, Math.min(100, Math.round(cosineSim * 100)));
}

interface Point2D {
  x: number;
  y: number;
}

function dist2D(p1: Point2D, p2: Point2D): number {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function computeEyeAspectRatio(eye: Point2D[]): number {
  if (eye.length < 6) return 0.3;
  const v1 = dist2D(eye[1], eye[5]);
  const v2 = dist2D(eye[2], eye[4]);
  const h = dist2D(eye[0], eye[3]);
  if (h < 1e-4) return 0.3;
  return (v1 + v2) / (2 * h);
}

export interface LivenessTracker {
  baselineEar: number | null;
  eyeClosedSeen: boolean;
  blinkDetected: boolean;
  minYaw: number;
  maxYaw: number;
  headTurnDetected: boolean;
  framesWithFace: number;
}

export function createLivenessTracker(): LivenessTracker {
  return {
    baselineEar: null,
    eyeClosedSeen: false,
    blinkDetected: false,
    minYaw: 0.5,
    maxYaw: 0.5,
    headTurnDetected: false,
    framesWithFace: 0,
  };
}

export interface FaceDetectionFrame {
  detected: boolean;
  box?: { x: number; y: number; width: number; height: number };
  descriptor?: number[];
  ear?: number;
  yawRatio?: number;
  livenessPassed: boolean;
  livenessReason?: 'blink' | 'head-turn';
  livenessProgress: number; // 0..100
}

export async function analyzeVideoFrame(
  video: HTMLVideoElement,
  tracker: LivenessTracker
): Promise<FaceDetectionFrame> {
  const faceapi = await loadFaceModels();
  if (video.readyState < 2 || video.videoWidth === 0) {
    return { detected: false, livenessPassed: false, livenessProgress: 0 };
  }

  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 224,
    scoreThreshold: 0.5,
  });

  const det = await faceapi
    .detectSingleFace(video, options)
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!det) {
    return {
      detected: false,
      livenessPassed: tracker.blinkDetected || tracker.headTurnDetected,
      livenessReason: tracker.blinkDetected ? 'blink' : tracker.headTurnDetected ? 'head-turn' : undefined,
      livenessProgress: tracker.blinkDetected || tracker.headTurnDetected ? 100 : Math.min(25, tracker.framesWithFace * 5),
    };
  }

  tracker.framesWithFace += 1;
  const pts = det.landmarks.positions;

  // Eye Aspect Ratio (EAR) for blink detection
  const leftEye = pts.slice(36, 42);
  const rightEye = pts.slice(42, 48);
  const ear = (computeEyeAspectRatio(leftEye) + computeEyeAspectRatio(rightEye)) / 2;

  if (tracker.baselineEar === null) {
    tracker.baselineEar = ear;
  } else if (ear > tracker.baselineEar * 0.85) {
    // Slowly adapt open-eye baseline
    tracker.baselineEar = tracker.baselineEar * 0.85 + ear * 0.15;
  }

  const blinkThreshold = Math.min(0.24, tracker.baselineEar * 0.78);
  if (ear < blinkThreshold) {
    tracker.eyeClosedSeen = true;
  } else if (tracker.eyeClosedSeen && ear > tracker.baselineEar * 0.88) {
    tracker.blinkDetected = true;
  }

  // Head yaw ratio: nose tip (30) relative to left outer eye (36) and right outer eye (45)
  const leftOuter = pts[36];
  const rightOuter = pts[45];
  const noseTip = pts[30];
  const eyeSpan = Math.max(1, rightOuter.x - leftOuter.x);
  const yawRatio = (noseTip.x - leftOuter.x) / eyeSpan;

  if (tracker.framesWithFace === 1) {
    tracker.minYaw = yawRatio;
    tracker.maxYaw = yawRatio;
  } else {
    tracker.minYaw = Math.min(tracker.minYaw, yawRatio);
    tracker.maxYaw = Math.max(tracker.maxYaw, yawRatio);
  }
  const yawSpan = tracker.maxYaw - tracker.minYaw;
  if (yawSpan >= 0.14) {
    tracker.headTurnDetected = true;
  }

  const livenessPassed = tracker.blinkDetected || tracker.headTurnDetected;
  const yawProgress = Math.min(100, Math.round((yawSpan / 0.14) * 100));
  const blinkProgress = tracker.blinkDetected ? 100 : tracker.eyeClosedSeen ? 70 : Math.min(35, tracker.framesWithFace * 7);
  const livenessProgress = livenessPassed ? 100 : Math.max(yawProgress, blinkProgress);

  const descriptor = Array.from(det.descriptor).map((v) => Number(v.toFixed(6)));
  const b = det.detection.box;

  return {
    detected: true,
    box: { x: b.x, y: b.y, width: b.width, height: b.height },
    descriptor,
    ear,
    yawRatio,
    livenessPassed,
    livenessReason: tracker.blinkDetected ? 'blink' : tracker.headTurnDetected ? 'head-turn' : undefined,
    livenessProgress,
  };
}

export function findBestKioskMatch(
  descriptor: number[],
  members: KioskMemberItem[],
  threshold: number
): { member: KioskMemberItem; distance: number } | null {
  let best: { member: KioskMemberItem; distance: number } | null = null;
  for (const m of members) {
    if (!m.faceDescriptor || m.faceDescriptor.length !== 128) continue;
    const dist = euclideanDistance(descriptor, m.faceDescriptor);
    if (dist <= threshold && (!best || dist < best.distance)) {
      best = { member: m, distance: dist };
    }
  }
  return best;
}
