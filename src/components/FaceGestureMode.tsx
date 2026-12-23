import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  CATEGORY_COLOR_META,
  FACE_MODE_CARDS,
  FaceModeCard,
} from '../data/defaultVocabulary';
import { AppSettings, FaceGestureThresholds } from '../types';
import { speechEngine } from '../utils/audio';
import { LargeDisplayModal } from './LargeDisplayModal';
import { SymbolIcon } from './SymbolIcon';

// Pinned MediaPipe Tasks Vision CDN URL (runs fully on-device in the browser)
const MEDIAPIPE_VERSION = '0.10.14';
const MEDIAPIPE_ESM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`;
const MEDIAPIPE_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const LOCAL_MODEL_URL = '/models/face_landmarker.task';
const REMOTE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Standard MediaPipe FaceMesh face oval landmark loop (36 indices)
const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const CALIBRATION_FRAMES = 45;
const HYSTERESIS_FRAMES = 5;
const EMA_ALPHA = 0.5;
const HOLD_HYSTERESIS_RATIO = 0.7;
const GESTURE_COOLDOWN_MS = 1000;
const FACE_LOST_PAUSE_MS = 3000;
const TRAIN_DURATION_MS = 4000;
const MIN_THRESHOLD = 0.08;
const THRESHOLDS_STORAGE_KEY = 'clearvoice_face_thresholds_v1';

const HOLD_MS = {
  blink: 600,
  brow: 1000,
  jaw: 1500,
} as const;

const DEFAULT_THRESHOLDS: FaceGestureThresholds = {
  blink: 0.32,
  brow: 0.18,
  jaw: 0.34,
};

type GestureKey = 'blink' | 'brow' | 'jaw';

interface EventLogEntry {
  id: number;
  time: string;
  label: string;
  kind: 'select' | 'pause' | 'resume' | 'sos' | 'cancel' | 'system';
}

interface MediaPipeCategory {
  categoryName: string;
  score: number;
}

interface MediaPipeLandmark {
  x: number;
  y: number;
  z: number;
}

interface MediaPipeResult {
  faceLandmarks?: MediaPipeLandmark[][];
  faceBlendshapes?: { categories: MediaPipeCategory[] }[];
}

interface MediaPipeFaceLandmarker {
  detectForVideo: (video: HTMLVideoElement, timestampMs: number) => MediaPipeResult;
  close: () => void;
}

interface FaceGestureModeProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onStartSOS: () => void;
  onCancelSOS: () => void;
  isSosCountdownActive: boolean;
  onSaveToHistory: (
    text: string,
    teluguMeta?: { teluguText?: string; transliteration?: string }
  ) => void;
}

function loadThresholds(): FaceGestureThresholds {
  try {
    const raw = localStorage.getItem(THRESHOLDS_STORAGE_KEY);
    if (!raw) return DEFAULT_THRESHOLDS;
    const parsed = JSON.parse(raw) as Partial<FaceGestureThresholds>;
    return {
      blink:
        typeof parsed.blink === 'number' && Number.isFinite(parsed.blink)
          ? Math.max(MIN_THRESHOLD, Math.min(0.85, parsed.blink))
          : DEFAULT_THRESHOLDS.blink,
      brow:
        typeof parsed.brow === 'number' && Number.isFinite(parsed.brow)
          ? Math.max(MIN_THRESHOLD, Math.min(0.85, parsed.brow))
          : DEFAULT_THRESHOLDS.brow,
      jaw:
        typeof parsed.jaw === 'number' && Number.isFinite(parsed.jaw)
          ? Math.max(MIN_THRESHOLD, Math.min(0.85, parsed.jaw))
          : DEFAULT_THRESHOLDS.jaw,
    };
  } catch {
    return DEFAULT_THRESHOLDS;
  }
}

function saveThresholds(thresholds: FaceGestureThresholds): void {
  try {
    localStorage.setItem(THRESHOLDS_STORAGE_KEY, JSON.stringify(thresholds));
  } catch {
    // Ignore storage quota errors
  }
}

function getBlendshapeScore(categories: MediaPipeCategory[], name: string): number {
  const found = categories.find((c) => c.categoryName === name);
  return found ? found.score : 0;
}

function computeAverageBrightness(
  video: HTMLVideoElement,
  sampleCanvas: HTMLCanvasElement
): number {
  try {
    const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 120;
    ctx.drawImage(video, 0, 0, sampleCanvas.width, sampleCanvas.height);
    const data = ctx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    let sum = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return pixels > 0 ? sum / pixels : 120;
  } catch {
    return 120;
  }
}

/**
 * Evaluates whether the user's face is properly framed in the target oval.
 * Returns a boolean plus a specific plain-language positioning hint.
 */
function evaluateFaceFraming(
  landmarks: MediaPipeLandmark[],
  brightness: number
): { good: boolean; hint: string } {
  if (!landmarks.length) return { good: false, hint: 'No face found' };

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const pt of landmarks) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const faceHeight = maxY - minY;
  // Mirror X coordinate so hints match the mirrored front-camera preview ("Move left" moves user left)
  const rawCenterX = (minX + maxX) / 2;
  const mirroredCenterX = 1 - rawCenterX;
  const centerY = (minY + maxY) / 2;

  if (brightness < 42) return { good: false, hint: 'More light' };
  if (faceHeight < 0.38) return { good: false, hint: 'Come closer' };
  if (faceHeight > 0.74) return { good: false, hint: 'Move back' };
  if (mirroredCenterX < 0.38) return { good: false, hint: 'Move right' };
  if (mirroredCenterX > 0.62) return { good: false, hint: 'Move left' };
  if (centerY < 0.38) return { good: false, hint: 'Move down' };
  if (centerY > 0.62) return { good: false, hint: 'Move up' };

  // Check head roll using outer eye corners (33 & 263)
  const leftEyeOuter = landmarks[33];
  const rightEyeOuter = landmarks[263];
  if (leftEyeOuter && rightEyeOuter) {
    const dy = rightEyeOuter.y - leftEyeOuter.y;
    const dx = rightEyeOuter.x - leftEyeOuter.x;
    const rollDeg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
    if (rollDeg > 18 && rollDeg < 162) {
      return { good: false, hint: 'Keep head level' };
    }
  }

  // Check head yaw using nose tip (1) relative to cheeks (234 & 454)
  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  if (nose && leftCheek && rightCheek) {
    const span = Math.max(0.01, Math.abs(rightCheek.x - leftCheek.x));
    const noseRatio = (nose.x - leftCheek.x) / span;
    if (noseRatio < 0.28 || noseRatio > 0.72) {
      return { good: false, hint: 'Look straight' };
    }
  }

  return { good: true, hint: 'Face aligned' };
}

export const FaceGestureMode: React.FC<FaceGestureModeProps> = ({
  settings,
  onUpdateSettings,
  onStartSOS,
  onCancelSOS,
  isSosCountdownActive,
  onSaveToHistory,
}) => {
  // Active card language for Face Mode (strictly English or Telugu; maps 'bilingual' to 'en' display toggle)
  const activeLang: 'en' | 'te' = settings.appLanguage === 'te' ? 'te' : 'en';
  const teFontClass = activeLang === 'te' ? 'font-telugu' : '';

  const [cameraStatus, setCameraStatus] = useState<
    'loading' | 'ready' | 'denied' | 'error'
  >('loading');
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [delegateLabel, setDelegateLabel] = useState<string>('');
  const [modelSourceLabel, setModelSourceLabel] = useState<string>('');

  // Alignment, calibration & gesture state exposed to React UI
  const [faceGood, setFaceGood] = useState(false);
  const [alignmentHint, setAlignmentHint] = useState('Starting camera…');
  const [calibrated, setCalibrated] = useState(false);
  const [calibrationProgress, setCalibrationProgress] = useState(0); // 0..1
  const [isPaused, setIsPaused] = useState(false);
  const [autoPausedByLoss, setAutoPausedByLoss] = useState(false);
  const [scanSpeedSec, setScanSpeedSec] = useState(2.5);
  const [scanIndex, setScanIndex] = useState(0);
  const [flashCardId, setFlashCardId] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<FaceModeCard | null>(null);
  const [thresholds, setThresholds] = useState<FaceGestureThresholds>(() => loadThresholds());

  // Live gesture telemetry for the 3 guide cards
  const [gestureValues, setGestureValues] = useState<Record<GestureKey, number>>({
    blink: 0,
    brow: 0,
    jaw: 0,
  });
  const [gestureProgress, setGestureProgress] = useState<Record<GestureKey, number>>({
    blink: 0,
    brow: 0,
    jaw: 0,
  });

  // Per-gesture training state (3 reps in 4 s, threshold = 60% of peak, min 0.08)
  const [training, setTraining] = useState<{
    key: GestureKey;
    remainingMs: number;
    peak: number;
  } | null>(null);
  const trainingRef = useRef<{
    key: GestureKey;
    startedAt: number;
    peak: number;
  } | null>(null);

  // Event log (last 4 events)
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([]);

  // Telugu voice availability & fallback UI state
  const [teluguVoiceMissing, setTeluguVoiceMissing] = useState(false);
  const [serverTtsActive, setServerTtsActive] = useState(false);
  const [missingTeluguNoteVisible, setMissingTeluguNoteVisible] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasLastSpoken, setHasLastSpoken] = useState(() => Boolean(speechEngine.getLastSpoken()));
  const [largeFallback, setLargeFallback] = useState<{
    text: string;
    subtitle?: string;
    isTelugu: boolean;
  } | null>(null);

  // Refs for real-time 60fps detection loop without re-renders fighting the loop
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const preacquiredStreamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<MediaPipeFaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const unmountedRef = useRef(false);

  // Hysteresis, baseline, smoothing, hold, cooldown & face-loss tracking
  const faceGoodRef = useRef(false);
  const consecutiveGoodRef = useRef(0);
  const consecutiveBadRef = useRef(0);
  const lastFaceSeenAtRef = useRef<number>(Date.now());
  const autoPausedRef = useRef(false);
  const manualPausedRef = useRef(false);
  const isPausedRef = useRef(false);
  const calibratedRef = useRef(false);
  const calSamplesRef = useRef<{ blink: number[]; brow: number[]; jaw: number[] }>({
    blink: [],
    brow: [],
    jaw: [],
  });
  const baselineRef = useRef<FaceGestureThresholds>({ blink: 0, brow: 0, jaw: 0 });
  const emaRef = useRef<FaceGestureThresholds>({ blink: 0, brow: 0, jaw: 0 });
  const holdStartRef = useRef<Record<GestureKey, number | null>>({
    blink: null,
    brow: null,
    jaw: null,
  });
  const holdActiveRef = useRef<Record<GestureKey, boolean>>({
    blink: false,
    brow: false,
    jaw: false,
  });
  const cooldownUntilRef = useRef<number>(0);
  const lastUiPaintRef = useRef<number>(0);

  // Mirror latest React values into refs for the animation loop & keyboard handler
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeLangRef = useRef(activeLang);
  activeLangRef.current = activeLang;
  const scanIndexRef = useRef(scanIndex);
  scanIndexRef.current = scanIndex;
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  const sosActiveRef = useRef(isSosCountdownActive);
  sosActiveRef.current = isSosCountdownActive;
  const onStartSOSRef = useRef(onStartSOS);
  onStartSOSRef.current = onStartSOS;
  const onCancelSOSRef = useRef(onCancelSOS);
  onCancelSOSRef.current = onCancelSOS;

  const pushLog = useCallback(
    (label: string, kind: EventLogEntry['kind']) => {
      const time = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setEventLog((prev) =>
        [{ id: Date.now() + Math.random(), time, label, kind }, ...prev].slice(0, 4)
      );
    },
    []
  );

  // Check whether browser has a local Telugu voice installed
  useEffect(() => {
    const checkVoices = () => {
      setTeluguVoiceMissing(!speechEngine.hasTeluguVoice());
    };
    checkVoices();
    if (speechEngine.isSupported()) {
      window.speechSynthesis.addEventListener('voiceschanged', checkVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', checkVoices);
    }
  }, []);

  // Show missing Telugu voice note automatically when Telugu is chosen and no local voice exists
  useEffect(() => {
    if (activeLang === 'te' && teluguVoiceMissing) {
      setMissingTeluguNoteVisible(true);
    } else if (!teluguVoiceMissing) {
      setMissingTeluguNoteVisible(false);
    }
  }, [activeLang, teluguVoiceMissing]);

  const speakPhrase = useCallback(
    (card: FaceModeCard) => {
      const lang = activeLangRef.current;
      const text = lang === 'te' ? card.te : card.en;
      const otherText = lang === 'te' ? card.en : card.te;
      const currentSettings = settingsRef.current;

      setSelectedCard(card);
      setFlashCardId(card.id);
      window.setTimeout(() => {
        setFlashCardId((prev) => (prev === card.id ? null : prev));
      }, 900);

      onSaveToHistory(card.en, { teluguText: card.te });

      speechEngine.speakBilingual(
        text,
        lang,
        currentSettings,
        {
          onStart: () => {
            setIsSpeaking(true);
            setHasLastSpoken(true);
          },
          onEnd: () => {
            setIsSpeaking(false);
            setHasLastSpoken(true);
          },
          onMissingTeluguVoice: () => {
            setMissingTeluguNoteVisible(true);
          },
          onUsingServerTts: (active) => {
            setServerTtsActive(active);
          },
          onFallbackShowLarge: (fallbackText, fallbackLang) => {
            setLargeFallback({
              text: fallbackText,
              subtitle: otherText,
              isTelugu: fallbackLang === 'te',
            });
          },
        },
        { replaceQueue: true }
      );
    },
    [onSaveToHistory]
  );

  const selectCardAtIndex = useCallback(
    (idx: number, source: 'blink' | 'touch' | 'keyboard') => {
      const card = FACE_MODE_CARDS[idx];
      if (!card) return;
      const lang = activeLangRef.current;
      const label = lang === 'te' ? card.te : card.en;
      pushLog(
        `Selected (${source}): ${card.en}`,
        card.isEmergency ? 'sos' : 'select'
      );
      if (settingsRef.current.audioCuesEnabled) {
        speechEngine.speakCue('Selected', settingsRef.current);
      }
      if (card.isEmergency) {
        speechEngine.playAttentionChime(true);
        setSelectedCard(card);
        setFlashCardId(card.id);
        window.setTimeout(() => {
          setFlashCardId((prev) => (prev === card.id ? null : prev));
        }, 900);
        onSaveToHistory(card.en, { teluguText: card.te });
        onStartSOSRef.current();
        return;
      }
      speakPhrase(card);
      // Also briefly reflect spoken text in log if Telugu differed
      void label;
    },
    [pushLog, speakPhrase, onSaveToHistory]
  );

  const togglePause = useCallback(
    (source: 'brow' | 'button' | 'keyboard') => {
      const next = !isPausedRef.current;
      isPausedRef.current = next;
      manualPausedRef.current = next;
      autoPausedRef.current = false;
      setIsPaused(next);
      setAutoPausedByLoss(false);
      pushLog(
        `${next ? 'Paused' : 'Resumed'} scan (${source})`,
        next ? 'pause' : 'resume'
      );
      speechEngine.speakCue(next ? 'Paused' : 'Resumed', settingsRef.current);
    },
    [pushLog]
  );

  const triggerSOS = useCallback(
    (source: 'mouth' | 'keyboard' | 'button') => {
      pushLog(`SOS triggered (${source})`, 'sos');
      speechEngine.speakCue('Alert', settingsRef.current);
      onStartSOSRef.current();
    },
    [pushLog]
  );

  const handleRecalibrate = useCallback(() => {
    calibratedRef.current = false;
    calSamplesRef.current = { blink: [], brow: [], jaw: [] };
    emaRef.current = { blink: 0, brow: 0, jaw: 0 };
    holdStartRef.current = { blink: null, brow: null, jaw: null };
    holdActiveRef.current = { blink: false, brow: false, jaw: false };
    setCalibrated(false);
    setCalibrationProgress(0);
    setGestureValues({ blink: 0, brow: 0, jaw: 0 });
    setGestureProgress({ blink: 0, brow: 0, jaw: 0 });
    pushLog('Calibration restarted (keep relaxed face)', 'system');
  }, [pushLog]);

  const startTraining = useCallback(
    (key: GestureKey) => {
      if (!calibratedRef.current) {
        pushLog('Complete calibration before training', 'system');
        return;
      }
      const startedAt = performance.now();
      trainingRef.current = { key, startedAt, peak: 0 };
      setTraining({ key, remainingMs: TRAIN_DURATION_MS, peak: 0 });
      const label =
        key === 'blink' ? 'Slow blink' : key === 'brow' ? 'Eyebrows up' : 'Mouth wide open';
      pushLog(`Training ${label} (3× in 4 s)`, 'system');
    },
    [pushLog]
  );

  const handleResetThresholds = useCallback(() => {
    setThresholds(DEFAULT_THRESHOLDS);
    saveThresholds(DEFAULT_THRESHOLDS);
    pushLog('Thresholds reset to defaults', 'system');
  }, [pushLog]);

  // Keep refs synced if parent changes SOS status or pause state
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Auto-scan timer: advances orange highlight across all 7 cards when not paused
  useEffect(() => {
    if (isPaused) return;
    const intervalMs = Math.max(800, Math.round(scanSpeedSec * 1000));
    const id = window.setInterval(() => {
      setScanIndex((prev) => (prev + 1) % FACE_MODE_CARDS.length);
      if (settingsRef.current.scanAudioCue) {
        speechEngine.playScanCue();
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPaused, scanSpeedSec]);

  // Keyboard fallback: Space = select, P = pause/resume (or cancel SOS), S = SOS
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (largeFallback) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!isPausedRef.current) {
          selectCardAtIndex(scanIndexRef.current, 'keyboard');
        }
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (sosActiveRef.current) {
          pushLog('SOS cancelled (keyboard P)', 'cancel');
          onCancelSOSRef.current();
        } else {
          togglePause('keyboard');
        }
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        triggerSOS('keyboard');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [largeFallback, pushLog, selectCardAtIndex, togglePause, triggerSOS]);

  // Store latest handlers in refs for the MediaPipe rAF loop
  const selectCardRef = useRef(selectCardAtIndex);
  selectCardRef.current = selectCardAtIndex;
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;
  const triggerSOSRef = useRef(triggerSOS);
  triggerSOSRef.current = triggerSOS;
  const pushLogRef = useRef(pushLog);
  pushLogRef.current = pushLog;

  // Main camera + MediaPipe FaceLandmarker lifecycle (stops all tracks on unmount!)
  useEffect(() => {
    unmountedRef.current = false;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 48;
    sampleCanvas.height = 36;
    sampleCanvasRef.current = sampleCanvas;

    const stopEverything = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        });
        streamRef.current = null;
      }
      if (landmarkerRef.current) {
        try {
          landmarkerRef.current.close();
        } catch {
          // Ignore close errors
        }
        landmarkerRef.current = null;
      }
    };

    const resolveModelUrl = async (): Promise<{ url: string; label: string }> => {
      try {
        const res = await fetch(LOCAL_MODEL_URL, { method: 'HEAD' });
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          // Ensure SPA fallback didn't return index.html
          if (!ct.includes('text/html')) {
            return { url: LOCAL_MODEL_URL, label: 'Local model' };
          }
        }
      } catch {
        // Fall through to remote Google storage model URL
      }
      return { url: REMOTE_MODEL_URL, label: 'Cloud model (cached)' };
    };

    const init = async () => {
      setCameraStatus('loading');
      setCameraError('');
      setAlignmentHint('Requesting camera…');

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('error');
        setCameraError(
          'Camera API is not available in this browser. Open ClearVoice on HTTPS or localhost, or use keyboard controls (Space / P / S).'
        );
        return;
      }

      // 1. Open front camera with progressive constraint fallbacks for desktop/mobile webcams
      const openCameraWithFallback = async (): Promise<MediaStream> => {
        const attempts: MediaStreamConstraints[] = [
          {
            video: {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          },
          {
            video: { facingMode: 'user' },
            audio: false,
          },
          {
            video: true,
            audio: false,
          },
        ];
        let lastErr: unknown;
        for (const constraints of attempts) {
          try {
            return await navigator.mediaDevices.getUserMedia(constraints);
          } catch (err) {
            lastErr = err;
            const name = err instanceof DOMException ? err.name : '';
            // If permission was explicitly denied, do not retry additional constraints
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
              throw err;
            }
          }
        }
        throw lastErr;
      };

      let stream: MediaStream;
      if (preacquiredStreamRef.current) {
        stream = preacquiredStreamRef.current;
        preacquiredStreamRef.current = null;
      } else {
        try {
          stream = await openCameraWithFallback();
        } catch (err) {
          if (unmountedRef.current) return;
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setCameraStatus('denied');
            setCameraError(
              'Camera access is blocked. Tap "Allow Camera" below, or click the lock/camera icon in your browser address bar and allow Camera. If you are inside a preview frame, open the app in a new tab.'
            );
          } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            setCameraStatus('error');
            setCameraError(
              'No camera was found on this device. Connect a webcam or use touch / keyboard controls (Space, P, S).'
            );
          } else if (name === 'NotReadableError' || name === 'TrackStartError') {
            setCameraStatus('error');
            setCameraError(
              'Your camera is currently being used by another app or browser tab. Close it and tap "Allow Camera".'
            );
          } else {
            setCameraStatus('error');
            setCameraError(
              'Could not start the camera. Tap "Allow Camera" to try again, or use touch / keyboard controls (Space, P, S).'
            );
          }
          setAlignmentHint('Camera unavailable');
          return;
        }
      }

      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        try {
          await videoEl.play();
        } catch {
          // Autoplay promise can reject transiently; loop checks readyState
        }
      }

      // 2. Dynamically load MediaPipe Tasks Vision 0.10.14 from jsDelivr
      setAlignmentHint('Loading face tracker…');
      let visionModule: {
        FilesetResolver: {
          forVisionTasks: (baseUrl: string) => Promise<unknown>;
        };
        FaceLandmarker: {
          createFromOptions: (
            vision: unknown,
            options: Record<string, unknown>
          ) => Promise<MediaPipeFaceLandmarker>;
        };
      };

      try {
        visionModule = await (import(
          /* @vite-ignore */ MEDIAPIPE_ESM_URL
        ) as Promise<typeof visionModule>);
      } catch {
        if (unmountedRef.current) return;
        setCameraStatus('error');
        setCameraError(
          'Could not load the on-device face tracker (MediaPipe). Check your internet connection for first load, or use keyboard controls (Space / P / S).'
        );
        setAlignmentHint('Model failed to load');
        return;
      }

      if (unmountedRef.current) {
        stopEverything();
        return;
      }

      try {
        const vision = await visionModule.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
        const { url: modelUrl, label: modelLabel } = await resolveModelUrl();
        setModelSourceLabel(modelLabel);

        let landmarker: MediaPipeFaceLandmarker;
        try {
          landmarker = await visionModule.FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: false,
          });
          setDelegateLabel('GPU');
        } catch {
          // Automatic CPU fallback when WebGL GPU delegate isn't available
          landmarker = await visionModule.FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: false,
          });
          setDelegateLabel('CPU');
        }

        if (unmountedRef.current) {
          landmarker.close();
          stopEverything();
          return;
        }

        landmarkerRef.current = landmarker;
        lastFaceSeenAtRef.current = Date.now();
        setCameraStatus('ready');
        setAlignmentHint('No face found');
        pushLogRef.current('Face mode ready — align face in oval', 'system');
      } catch {
        if (unmountedRef.current) return;
        setCameraStatus('error');
        setCameraError(
          'Could not initialize the face landmark model. You can still tap any card or press Space / P / S.'
        );
        setAlignmentHint('Tracker error');
        return;
      }

      // 3. Real-time detection loop
      const drawTargetOval = (
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        good: boolean
      ) => {
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = good ? 'rgba(34, 197, 94, 0.85)' : 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w * 0.24, h * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      const drawFaceOval = (
        ctx: CanvasRenderingContext2D,
        landmarks: MediaPipeLandmark[],
        w: number,
        h: number,
        good: boolean
      ) => {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = good ? '#22C55E' : '#EF4444';
        ctx.beginPath();
        FACE_OVAL_INDICES.forEach((idx, i) => {
          const pt = landmarks[idx];
          if (!pt) return;
          // Mirror X to match CSS-mirrored video preview
          const x = (1 - pt.x) * w;
          const y = pt.y * h;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      };

      const loop = () => {
        if (unmountedRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const landmarker = landmarkerRef.current;

        if (video && canvas && landmarker && video.readyState >= 2) {
          const w = video.videoWidth || 640;
          const h = video.videoHeight || 480;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }

          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            const nowMs = performance.now();
            const wallNow = Date.now();

            let result: MediaPipeResult = {};
            try {
              result = landmarker.detectForVideo(video, nowMs);
            } catch {
              result = {};
            }

            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, w, h);
            }

            const landmarks = result.faceLandmarks?.[0];
            const blendshapes = result.faceBlendshapes?.[0]?.categories || [];

            if (!landmarks || landmarks.length === 0) {
              // No face detected
              consecutiveGoodRef.current = 0;
              consecutiveBadRef.current += 1;
              if (consecutiveBadRef.current >= HYSTERESIS_FRAMES) {
                if (faceGoodRef.current) {
                  faceGoodRef.current = false;
                  setFaceGood(false);
                }
              }
              holdStartRef.current = { blink: null, brow: null, jaw: null };
              holdActiveRef.current = { blink: false, brow: false, jaw: false };

              if (ctx) drawTargetOval(ctx, w, h, false);

              // Auto-pause after 3 s of face loss
              if (
                wallNow - lastFaceSeenAtRef.current >= FACE_LOST_PAUSE_MS &&
                !isPausedRef.current
              ) {
                isPausedRef.current = true;
                autoPausedRef.current = true;
                setIsPaused(true);
                setAutoPausedByLoss(true);
                pushLogRef.current('Face lost (3 s) — scan auto-paused', 'pause');
              }

              if (nowMs - lastUiPaintRef.current > 80) {
                lastUiPaintRef.current = nowMs;
                setAlignmentHint('No face found');
                setGestureProgress({ blink: 0, brow: 0, jaw: 0 });
              }
            } else {
              lastFaceSeenAtRef.current = wallNow;

              // Resume automatically if previously auto-paused due to face loss
              if (autoPausedRef.current && !manualPausedRef.current) {
                autoPausedRef.current = false;
                isPausedRef.current = false;
                setIsPaused(false);
                setAutoPausedByLoss(false);
                pushLogRef.current('Face found — scan resumed', 'resume');
              }

              const brightness = sampleCanvasRef.current
                ? computeAverageBrightness(video, sampleCanvasRef.current)
                : 120;
              const framing = evaluateFaceFraming(landmarks, brightness);

              // 5-frame hysteresis for stable green/red state
              if (framing.good) {
                consecutiveGoodRef.current += 1;
                consecutiveBadRef.current = 0;
                if (consecutiveGoodRef.current >= HYSTERESIS_FRAMES && !faceGoodRef.current) {
                  faceGoodRef.current = true;
                  setFaceGood(true);
                }
              } else {
                consecutiveBadRef.current += 1;
                consecutiveGoodRef.current = 0;
                if (consecutiveBadRef.current >= HYSTERESIS_FRAMES && faceGoodRef.current) {
                  faceGoodRef.current = false;
                  setFaceGood(false);
                }
              }

              const isGood = faceGoodRef.current;
              if (ctx) {
                drawTargetOval(ctx, w, h, isGood);
                drawFaceOval(ctx, landmarks, w, h, isGood);
              }

              // Compute raw gesture signals from blendshapes
              const rawBlink =
                (getBlendshapeScore(blendshapes, 'eyeBlinkLeft') +
                  getBlendshapeScore(blendshapes, 'eyeBlinkRight')) /
                2;
              const browInner = getBlendshapeScore(blendshapes, 'browInnerUp');
              const browOuterAvg =
                (getBlendshapeScore(blendshapes, 'browOuterUpLeft') +
                  getBlendshapeScore(blendshapes, 'browOuterUpRight')) /
                2;
              const rawBrow = Math.max(browInner, browOuterAvg);
              const rawJaw = getBlendshapeScore(blendshapes, 'jawOpen');

              // Step 2: relaxed-face baseline calibration (45 frames while green)
              if (!calibratedRef.current && isGood) {
                const samples = calSamplesRef.current;
                samples.blink.push(rawBlink);
                samples.brow.push(rawBrow);
                samples.jaw.push(rawJaw);
                const pct = Math.min(1, samples.blink.length / CALIBRATION_FRAMES);

                if (samples.blink.length >= CALIBRATION_FRAMES) {
                  const avg = (arr: number[]) =>
                    arr.reduce((sum, v) => sum + v, 0) / Math.max(1, arr.length);
                  baselineRef.current = {
                    blink: avg(samples.blink),
                    brow: avg(samples.brow),
                    jaw: avg(samples.jaw),
                  };
                  calibratedRef.current = true;
                  setCalibrated(true);
                  setCalibrationProgress(1);
                  pushLogRef.current('Calibration complete — gestures ready', 'system');
                } else if (nowMs - lastUiPaintRef.current > 80) {
                  setCalibrationProgress(pct);
                }
              }

              // Step 3: relative-to-baseline + 0.5 EMA smoothing
              const relBlink = Math.max(0, rawBlink - baselineRef.current.blink);
              const relBrow = Math.max(0, rawBrow - baselineRef.current.brow);
              const relJaw = Math.max(0, rawJaw - baselineRef.current.jaw);

              emaRef.current = {
                blink: EMA_ALPHA * relBlink + (1 - EMA_ALPHA) * emaRef.current.blink,
                brow: EMA_ALPHA * relBrow + (1 - EMA_ALPHA) * emaRef.current.brow,
                jaw: EMA_ALPHA * relJaw + (1 - EMA_ALPHA) * emaRef.current.jaw,
              };

              const smoothed = emaRef.current;

              // Per-gesture training capture (3 reps in 4 s, threshold = 60% of peak, min 0.08)
              const activeTrain = trainingRef.current;
              if (activeTrain) {
                const val = smoothed[activeTrain.key];
                if (val > activeTrain.peak) {
                  activeTrain.peak = val;
                }
                const elapsed = nowMs - activeTrain.startedAt;
                const remaining = Math.max(0, TRAIN_DURATION_MS - elapsed);
                if (remaining <= 0) {
                  const computed = Math.max(MIN_THRESHOLD, Number((activeTrain.peak * 0.6).toFixed(2)));
                  const updated: FaceGestureThresholds = {
                    ...thresholdsRef.current,
                    [activeTrain.key]: computed,
                  };
                  setThresholds(updated);
                  saveThresholds(updated);
                  trainingRef.current = null;
                  setTraining(null);
                  pushLogRef.current(
                    `Trained ${activeTrain.key} threshold: ${computed.toFixed(2)}`,
                    'system'
                  );
                } else if (nowMs - lastUiPaintRef.current > 80) {
                  setTraining({
                    key: activeTrain.key,
                    remainingMs: remaining,
                    peak: activeTrain.peak,
                  });
                }
              }

              // Gesture hold detection (ONLY active when face is GREEN AND calibrated AND not training)
              const progressOut: Record<GestureKey, number> = { blink: 0, brow: 0, jaw: 0 };
              const canDetect =
                isGood && calibratedRef.current && !trainingRef.current && wallNow >= cooldownUntilRef.current;

              const evaluateHold = (
                key: GestureKey,
                value: number,
                threshold: number,
                holdMs: number,
                onTrigger: () => void,
                skipTrigger = false
              ) => {
                if (!canDetect || skipTrigger) {
                  holdStartRef.current[key] = null;
                  holdActiveRef.current[key] = false;
                  progressOut[key] = 0;
                  return;
                }
                // Hysteresis: keep holding while above 70% of threshold
                const activeLimit = holdActiveRef.current[key]
                  ? threshold * HOLD_HYSTERESIS_RATIO
                  : threshold;

                if (value >= activeLimit) {
                  if (holdStartRef.current[key] === null) {
                    holdStartRef.current[key] = nowMs;
                    holdActiveRef.current[key] = true;
                  }
                  const heldMs = nowMs - (holdStartRef.current[key] || nowMs);
                  const pct = Math.min(1, heldMs / holdMs);
                  progressOut[key] = pct;
                  if (heldMs >= holdMs) {
                    holdStartRef.current = { blink: null, brow: null, jaw: null };
                    holdActiveRef.current = { blink: false, brow: false, jaw: false };
                    cooldownUntilRef.current = wallNow + GESTURE_COOLDOWN_MS;
                    onTrigger();
                  }
                } else {
                  holdStartRef.current[key] = null;
                  holdActiveRef.current[key] = false;
                  progressOut[key] = 0;
                }
              };

              const th = thresholdsRef.current;

              // Mouth wide open (1.5 s) = SOS
              evaluateHold(
                'jaw',
                smoothed.jaw,
                th.jaw,
                HOLD_MS.jaw,
                () => triggerSOSRef.current('mouth'),
                sosActiveRef.current
              );

              // Eyebrows up (1.0 s) = cancel SOS if countdown running, otherwise PAUSE/RESUME scan
              evaluateHold('brow', smoothed.brow, th.brow, HOLD_MS.brow, () => {
                if (sosActiveRef.current) {
                  pushLogRef.current('Eyebrows up — SOS countdown cancelled', 'cancel');
                  onCancelSOSRef.current();
                } else {
                  togglePauseRef.current('brow');
                }
              });

              // Slow blink (0.6 s) = SELECT highlighted card (ignored while paused or during SOS)
              evaluateHold(
                'blink',
                smoothed.blink,
                th.blink,
                HOLD_MS.blink,
                () => selectCardRef.current(scanIndexRef.current, 'blink'),
                isPausedRef.current || sosActiveRef.current
              );

              if (nowMs - lastUiPaintRef.current > 80) {
                lastUiPaintRef.current = nowMs;
                setAlignmentHint(framing.hint);
                setGestureValues({
                  blink: smoothed.blink,
                  brow: smoothed.brow,
                  jaw: smoothed.jaw,
                });
                setGestureProgress(progressOut);
              }
            }
          }
        }

        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    };

    void init();

    return () => {
      unmountedRef.current = true;
      stopEverything();
    };
  }, [cameraAttempt]);

  const highlightedCard = FACE_MODE_CARDS[scanIndex] || FACE_MODE_CARDS[0];
  const highlightedText = activeLang === 'te' ? highlightedCard.te : highlightedCard.en;

  const effectiveRate = speechEngine.getEffectiveRate(settings);
  const pauseSec = Number(((settings.phrasePauseMs ?? 0) / 1000).toFixed(1));

  // 3-step readiness guide status
  const step1Done = faceGood;
  const step2Done = calibrated;
  const step3Done = faceGood && calibrated;

  const gestureCards: {
    key: GestureKey;
    title: string;
    action: string;
    holdLabel: string;
    detail: string;
  }[] = useMemo(
    () => [
      {
        key: 'blink',
        title: 'Slow blink',
        action: isPaused ? 'Paused (ignored)' : 'Select highlighted card',
        holdLabel: '0.6 s hold',
        detail: 'Both eyes closed together',
      },
      {
        key: 'brow',
        title: 'Eyebrows up',
        action: isSosCountdownActive ? 'Cancel SOS countdown' : isPaused ? 'Resume scan' : 'Pause scan',
        holdLabel: '1.0 s hold',
        detail: 'Raise both eyebrows',
      },
      {
        key: 'jaw',
        title: 'Mouth wide open',
        action: 'Trigger SOS countdown',
        holdLabel: '1.5 s hold',
        detail: 'Wide open jaw',
      },
    ],
    [isPaused, isSosCountdownActive]
  );

  const handleRepeatLast = () => {
    const ok = speechEngine.repeatLast(settings, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onMissingTeluguVoice: () => setMissingTeluguNoteVisible(true),
      onUsingServerTts: (active) => setServerTtsActive(active),
      onFallbackShowLarge: (text, lang) => {
        setLargeFallback({
          text,
          isTelugu: lang === 'te',
        });
      },
    });
    if (ok) {
      pushLog('Repeated last spoken message', 'select');
    }
  };

  return (
    <div className="space-y-5 cv-animate-in">
      {/* Top Action & Bilingual Control Strip */}
      <section className="cv-surface rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold leading-tight">
              Face Gesture Mode
            </h2>
            <p className="text-xs sm:text-sm text-[var(--cv-ink-muted)] mt-0.5">
              On-device camera tracking · no video leaves this device
              {delegateLabel ? ` · ${delegateLabel}` : ''}
              {modelSourceLabel ? ` · ${modelSourceLabel}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language toggle: English / తెలుగు (saved in localStorage via settings) */}
            <div
              className="inline-flex items-center p-1 rounded-xl bg-[var(--cv-surface-muted)]"
              role="group"
              aria-label="Face mode language"
            >
              <button
                type="button"
                aria-pressed={activeLang === 'en'}
                onClick={() => onUpdateSettings({ appLanguage: 'en' })}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeLang === 'en'
                    ? 'bg-[var(--cv-surface)] text-[var(--cv-accent)] shadow-sm'
                    : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                aria-pressed={activeLang === 'te'}
                onClick={() => onUpdateSettings({ appLanguage: 'te' })}
                className={`font-telugu min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeLang === 'te'
                    ? 'bg-[var(--cv-surface)] text-[var(--cv-accent)] shadow-sm'
                    : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
                }`}
              >
                తెలుగు
              </button>
            </div>

            <button
              type="button"
              onClick={() => togglePause('button')}
              className="cv-btn-secondary min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPaused ? (
                <>
                  <Play className="w-4 h-4" aria-hidden="true" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4" aria-hidden="true" />
                  Pause
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRecalibrate}
              className="cv-btn-secondary min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Recalibrate
            </button>

            <button
              type="button"
              onClick={() => triggerSOS('button')}
              className="cv-btn-danger min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              SOS
            </button>
          </div>
        </div>

        {/* Highlighted now banner + You selected readout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[var(--cv-border)]">
          <div className="rounded-xl px-4 py-3 bg-amber-50 dark:bg-amber-950/35 border border-amber-400/70">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Highlighted now
            </p>
            <p className={`text-lg font-bold leading-snug mt-0.5 ${teFontClass}`}>
              {highlightedText}
            </p>
          </div>

          <div className="rounded-xl px-4 py-3 bg-[var(--cv-surface-muted)] border border-[var(--cv-border)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--cv-ink-muted)]">
                You selected
              </p>
              <p className={`text-lg font-bold leading-snug mt-0.5 truncate ${teFontClass}`}>
                {selectedCard
                  ? activeLang === 'te'
                    ? selectedCard.te
                    : selectedCard.en
                  : activeLang === 'te'
                  ? 'ఇంకా ఎంపిక చేయలేదు'
                  : 'None yet'}
              </p>
            </div>
            {selectedCard && (
              <button
                type="button"
                onClick={() =>
                  setLargeFallback({
                    text: activeLang === 'te' ? selectedCard.te : selectedCard.en,
                    subtitle: activeLang === 'te' ? selectedCard.en : selectedCard.te,
                    isTelugu: activeLang === 'te',
                  })
                }
                className="cv-btn-secondary min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                Show Large
              </button>
            )}
          </div>
        </div>

        {/* Visible note when device lacks local Telugu Web Speech voice */}
        {missingTeluguNoteVisible && activeLang === 'te' && (
          <div
            role="status"
            className="rounded-xl px-4 py-2.5 bg-[var(--cv-accent-soft)] border border-[var(--cv-accent)] text-sm flex flex-wrap items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--cv-accent)] shrink-0" aria-hidden="true" />
              <span>
                No Telugu voice is installed on this device.{' '}
                {serverTtsActive
                  ? 'Playing Telugu via server speech fallback…'
                  : navigator.onLine
                  ? 'Using server Telugu TTS fallback (or Show Large if unavailable).'
                  : 'Offline mode: messages will open in Show Large so they stay readable.'}
              </span>
            </span>
          </div>
        )}
      </section>

      {/* Main Split: Mirrored Camera Preview + 7 Bilingual Scan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Mirrored Front Camera + Alignment Oval + 3-Step Guide + Event Log */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <section className="cv-surface rounded-2xl p-4 space-y-3">
            {/* Explicit text alignment status (never relies on color alone) */}
            <div className="flex items-center justify-between gap-2">
              <div
                role="status"
                aria-live="polite"
                className={`text-sm font-bold inline-flex items-center gap-2 ${
                  cameraStatus !== 'ready'
                    ? 'text-[var(--cv-ink-muted)]'
                    : faceGood
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[var(--cv-danger)]'
                }`}
              >
                {cameraStatus === 'ready' ? (
                  faceGood ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )
                ) : (
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {cameraStatus === 'ready'
                    ? faceGood
                      ? 'GREEN · Face aligned'
                      : `RED · ${alignmentHint}`
                    : alignmentHint}
                </span>
              </div>
              <span className="text-xs font-mono-tabular text-[var(--cv-ink-muted)] whitespace-nowrap">
                {calibrated ? 'Calibrated' : `${Math.round(calibrationProgress * 100)}%`}
              </span>
            </div>

            {/* Mirrored video + dotted canvas overlay */}
            <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-black border border-[var(--cv-border)]">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />

              {(cameraStatus === 'denied' || cameraStatus === 'error') && (
                <div className="absolute inset-0 bg-neutral-950/92 text-white p-6 flex flex-col items-center justify-center text-center gap-3">
                  <CameraOff className="w-10 h-10 text-red-400" aria-hidden="true" />
                  <p className="text-sm leading-relaxed max-w-xs">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (!navigator.mediaDevices?.getUserMedia) {
                        setCameraAttempt((n) => n + 1);
                        return;
                      }
                      // Invoke getUserMedia directly inside the user click gesture so browsers show the permission prompt
                      navigator.mediaDevices
                        .getUserMedia({ video: true, audio: false })
                        .then((s) => {
                          if (unmountedRef.current) {
                            s.getTracks().forEach((t) => t.stop());
                            return;
                          }
                          preacquiredStreamRef.current = s;
                          setCameraAttempt((n) => n + 1);
                        })
                        .catch(() => {
                          setCameraAttempt((n) => n + 1);
                        });
                    }}
                    className="cv-btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    Allow Camera
                  </button>
                </div>
              )}

              {cameraStatus === 'loading' && (
                <div className="absolute inset-0 bg-neutral-950/80 text-white p-4 flex flex-col items-center justify-center text-center gap-2">
                  <Camera className="w-8 h-8 opacity-80" aria-hidden="true" />
                  <p className="text-sm font-medium">{alignmentHint}</p>
                </div>
              )}
            </div>

            {/* 3-Step Guide */}
            <ol className="grid grid-cols-3 gap-2 text-xs" aria-label="Setup guide">
              <li
                className={`rounded-xl p-2.5 border ${
                  step1Done
                    ? 'bg-emerald-500/10 border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
                    : 'bg-[var(--cv-surface-muted)] border-[var(--cv-border)] text-[var(--cv-ink)]'
                }`}
              >
                <span className="font-bold block">1. Align face</span>
                <span className="opacity-80">
                  {step1Done ? 'In oval (green)' : 'Place in oval'}
                </span>
              </li>
              <li
                className={`rounded-xl p-2.5 border ${
                  step2Done
                    ? 'bg-emerald-500/10 border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
                    : 'bg-[var(--cv-surface-muted)] border-[var(--cv-border)] text-[var(--cv-ink)]'
                }`}
              >
                <span className="font-bold block">2. Calibrate</span>
                <span className="opacity-80 font-mono-tabular">
                  {step2Done
                    ? '45/45 frames'
                    : `${Math.round(calibrationProgress * CALIBRATION_FRAMES)}/${CALIBRATION_FRAMES}`}
                </span>
              </li>
              <li
                className={`rounded-xl p-2.5 border ${
                  step3Done
                    ? 'bg-emerald-500/10 border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
                    : 'bg-[var(--cv-surface-muted)] border-[var(--cv-border)] text-[var(--cv-ink)]'
                }`}
              >
                <span className="font-bold block">3. Ready</span>
                <span className="opacity-80">
                  {step3Done ? 'Gestures active' : 'Waiting…'}
                </span>
              </li>
            </ol>

            {/* Keyboard fallback legend */}
            <p className="text-xs text-[var(--cv-ink-muted)] leading-relaxed">
              Keyboard fallback: <strong className="text-[var(--cv-ink)]">Space</strong> select ·{' '}
              <strong className="text-[var(--cv-ink)]">P</strong> pause/resume or cancel SOS ·{' '}
              <strong className="text-[var(--cv-ink)]">S</strong> SOS
            </p>
          </section>

          {/* Event Log (last 4 events) */}
          <section className="cv-surface rounded-2xl p-4 space-y-2.5" aria-label="Recent face gesture events">
            <h3 className="text-sm font-semibold">Recent events (last 4)</h3>
            {eventLog.length === 0 ? (
              <p className="text-xs text-[var(--cv-ink-muted)]">
                Gesture and scan events will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--cv-border)] text-xs">
                {eventLog.map((entry) => (
                  <li
                    key={entry.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <span
                      className={`min-w-0 truncate ${
                        entry.kind === 'sos'
                          ? 'text-[var(--cv-danger)] font-semibold'
                          : entry.kind === 'select'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : ''
                      }`}
                    >
                      {entry.label}
                    </span>
                    <span className="font-mono-tabular text-[var(--cv-ink-muted)] shrink-0">
                      {entry.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right: 7 Bilingual Scan Cards with orange highlight, green flash & PAUSED overlay */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <section className="cv-surface rounded-2xl p-4 sm:p-5 space-y-4 flex-1 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">Scan cards ({FACE_MODE_CARDS.length})</h3>
                <p className="text-xs text-[var(--cv-ink-muted)]">
                  Orange outline scans automatically · tap any card or blink slowly to speak
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <label htmlFor="face-scan-speed" className="text-xs font-medium whitespace-nowrap">
                  Scan speed
                </label>
                <input
                  id="face-scan-speed"
                  type="range"
                  min={1.0}
                  max={5.0}
                  step={0.5}
                  value={scanSpeedSec}
                  onChange={(e) => setScanSpeedSec(Number(e.target.value))}
                  className="w-28 accent-[var(--cv-accent)]"
                />
                <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)] min-w-[34px]">
                  {scanSpeedSec.toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="relative flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {FACE_MODE_CARDS.map((card, idx) => {
                  const isHighlighted = idx === scanIndex && !isPaused;
                  const isFlashing = flashCardId === card.id;
                  const meta = CATEGORY_COLOR_META[card.colorRole] || CATEGORY_COLOR_META.core;
                  const isDark = settings.themeMode === 'dark';
                  const isHC = settings.themeMode === 'high-contrast';

                  const bgColor = isFlashing
                    ? '#16A34A'
                    : isHC
                    ? card.isEmergency
                      ? '#2E0505'
                      : '#000000'
                    : isDark
                    ? meta.darkBg
                    : meta.lightBg;
                  const borderColor = isFlashing
                    ? '#15803D'
                    : isHC
                    ? card.isEmergency
                      ? '#FF6B6B'
                      : '#FFFFFF'
                    : isDark
                    ? meta.darkBorder
                    : meta.lightBorder;
                  const textColor = isFlashing
                    ? '#FFFFFF'
                    : isHC
                    ? '#FFFFFF'
                    : isDark
                    ? meta.darkText
                    : meta.lightText;

                  const displayLabel = activeLang === 'te' ? card.te : card.en;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        setScanIndex(idx);
                        selectCardAtIndex(idx, 'touch');
                      }}
                      style={{
                        backgroundColor: bgColor,
                        borderColor: borderColor,
                        color: textColor,
                        outline: isHighlighted ? '4px solid #F97316' : undefined,
                        outlineOffset: isHighlighted ? '2px' : undefined,
                      }}
                      className={`min-h-[96px] p-4 rounded-xl border-2 text-left flex items-center gap-3.5 cursor-pointer transition-colors duration-150 ${
                        card.isEmergency ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <span className="w-11 h-11 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center shrink-0">
                        <SymbolIcon name={card.icon} className="w-6 h-6" />
                      </span>
                      <span className="min-w-0 flex-1">
                        {card.isEmergency && (
                          <span className="block text-[11px] font-bold opacity-85">
                            SOS · Triggers countdown
                          </span>
                        )}
                        <span
                          className={`block text-base sm:text-lg font-bold leading-snug break-words ${teFontClass}`}
                        >
                          {displayLabel}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Full PAUSED overlay over the scan grid */}
              {isPaused && (
                <div
                  role="status"
                  aria-live="assertive"
                  className="absolute inset-0 rounded-xl bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-6 text-white gap-3"
                >
                  <Pause className="w-12 h-12" aria-hidden="true" />
                  <p className="text-3xl font-extrabold tracking-wide">PAUSED</p>
                  <p className="text-sm max-w-sm text-white/90">
                    {autoPausedByLoss
                      ? 'Face lost for 3 seconds. Look back at the camera to resume automatically.'
                      : 'Raise eyebrows for 1 second, press P, or tap Resume to continue scanning.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => togglePause('button')}
                    className="cv-btn-primary min-h-[46px] px-6 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer mt-1"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    Resume Scan
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* 3 Gesture Guide Cards with live values, progress bars & per-gesture Train button */}
      <section aria-label="Gesture controls and training" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Gesture guide & live training</h3>
          <button
            type="button"
            onClick={handleResetThresholds}
            className="text-xs font-medium text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset thresholds
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {gestureCards.map((g) => {
            const val = gestureValues[g.key];
            const prog = gestureProgress[g.key];
            const th = thresholds[g.key];
            const isTrainingThis = training?.key === g.key;
            const valuePct = Math.min(100, (val / Math.max(0.1, th * 1.4)) * 100);

            return (
              <div key={g.key} className="cv-surface rounded-2xl p-4 space-y-3 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-base font-bold leading-tight">{g.title}</h4>
                    <p className="text-xs text-[var(--cv-ink-muted)] mt-0.5">{g.action}</p>
                  </div>
                  <span className="text-xs font-mono-tabular text-[var(--cv-ink-muted)] whitespace-nowrap">
                    {g.holdLabel}
                  </span>
                </div>

                {/* Signal meter relative to threshold */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono-tabular">
                    <span>Value: {val.toFixed(2)}</span>
                    <span className="text-[var(--cv-ink-muted)]">Target: {th.toFixed(2)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--cv-surface-muted)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--cv-accent)] transition-all duration-75"
                      style={{ width: `${valuePct}%` }}
                    />
                  </div>
                </div>

                {/* Hold progress bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-[var(--cv-ink-muted)]">
                    <span>Hold progress</span>
                    <span className="font-mono-tabular">{Math.round(prog * 100)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--cv-surface-muted)] overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all duration-75"
                      style={{ width: `${Math.round(prog * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-auto pt-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--cv-ink-muted)]">{g.detail}</span>
                  <button
                    type="button"
                    onClick={() => startTraining(g.key)}
                    disabled={!calibrated || Boolean(training)}
                    className="cv-btn-secondary min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    {isTrainingThis
                      ? `${(training.remainingMs / 1000).toFixed(1)}s · Peak ${training.peak.toFixed(2)}`
                      : 'Train (3× / 4s)'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bilingual Speech Pacing Controls */}
      <section className="cv-surface rounded-2xl p-4 sm:p-5 space-y-4" aria-label="Speech pacing controls">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Speech pacing & audio cues</h3>
            <p className="text-xs text-[var(--cv-ink-muted)]">
              Queued speech never overlaps; selecting a new card cancels the queue
            </p>
          </div>
          <button
            type="button"
            onClick={handleRepeatLast}
            disabled={!hasLastSpoken}
            className="cv-btn-primary min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            <Repeat className="w-4 h-4" aria-hidden="true" />
            {isSpeaking ? 'Speaking…' : 'Repeat last message'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <div className="flex items-center justify-between text-sm mb-1.5">
              <label htmlFor="fm-rate" className="font-medium">
                Speed
              </label>
              <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)]">
                {effectiveRate.toFixed(1)}×{settings.speakSlowly ? ' (slow)' : ''}
              </span>
            </div>
            <input
              id="fm-rate"
              type="range"
              min={0.5}
              max={1.4}
              step={0.1}
              value={Math.min(1.4, Math.max(0.5, settings.speechRate))}
              onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
              className="w-full accent-[var(--cv-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm mb-1.5">
              <label htmlFor="fm-pause" className="font-medium">
                Pause between phrases
              </label>
              <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)]">
                {pauseSec.toFixed(1)} s
              </span>
            </div>
            <input
              id="fm-pause"
              type="range"
              min={0}
              max={3}
              step={0.5}
              value={pauseSec}
              onChange={(e) =>
                onUpdateSettings({ phrasePauseMs: Math.round(Number(e.target.value) * 1000) })
              }
              className="w-full accent-[var(--cv-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm mb-1.5">
              <label htmlFor="fm-volume" className="font-medium">
                Volume
              </label>
              <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)]">
                {Math.round(settings.speechVolume * 100)}%
              </span>
            </div>
            <input
              id="fm-volume"
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={settings.speechVolume}
              onChange={(e) => onUpdateSettings({ speechVolume: Number(e.target.value) })}
              className="w-full accent-[var(--cv-accent)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-[var(--cv-border)]">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={Boolean(settings.speakSlowly)}
              onChange={(e) => onUpdateSettings({ speakSlowly: e.target.checked })}
              className="w-5 h-5 accent-[var(--cv-accent)]"
            />
            Speak slowly
          </label>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={Boolean(settings.audioCuesEnabled)}
              onChange={(e) => onUpdateSettings({ audioCuesEnabled: e.target.checked })}
              className="w-5 h-5 accent-[var(--cv-accent)]"
            />
            <Volume2 className="w-4 h-4 text-[var(--cv-ink-muted)]" aria-hidden="true" />
            Audio cues (&ldquo;Selected&rdquo;, &ldquo;Paused&rdquo;, &ldquo;Resumed&rdquo;, &ldquo;Alert&rdquo;)
          </label>
        </div>
      </section>

      {/* Show Large fallback modal when both Web Speech Telugu voice and /api/tts fail */}
      {largeFallback && (
        <LargeDisplayModal
          message={largeFallback.text}
          subtitle={largeFallback.subtitle}
          isTelugu={largeFallback.isTelugu}
          isSpeaking={isSpeaking}
          onSpeak={() => {
            speechEngine.speakBilingual(
              largeFallback.text,
              largeFallback.isTelugu ? 'te' : 'en',
              settings,
              {
                onStart: () => setIsSpeaking(true),
                onEnd: () => setIsSpeaking(false),
              }
            );
          }}
          onClose={() => setLargeFallback(null)}
        />
      )}
    </div>
  );
};
