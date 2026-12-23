import { useCallback, useEffect, useRef, useState } from 'react';
import { AppLanguage } from '../types';

export type MicPermissionState = 'idle' | 'granted' | 'denied' | 'unsupported';

export interface UseVoiceListenerOptions {
  /** Always-on listening toggle */
  enabled: boolean;
  /** Temporary pause (e.g. while speakers are playing audio to avoid echo) */
  paused: boolean;
  /** Preferred language hint for live browser speech-to-text preview */
  language?: AppLanguage;
  /** Called with a recorded speech clip whenever an always-on phrase finishes */
  onAudioCaptured: (audioBase64: string, mimeType: string, wasManual: boolean) => void;
  /** Called with a recorded speech clip when user finishes explicit Mic-to-Text dictation */
  onDictationCaptured?: (audioBase64: string, mimeType: string) => void;
}

export interface VoiceListenerState {
  isSupported: boolean;
  isListening: boolean;
  isSpeechDetected: boolean;
  isAudioSuspended: boolean;
  isManualDictating: boolean;
  liveTranscript: string;
  audioLevel: number; // 0..1 live microphone level for visual confirmation
  permissionState: MicPermissionState;
  error: string | null;
  requestPermissionAndStart: () => Promise<void>;
  finishCurrentUtterance: () => void;
  toggleManualDictation: () => Promise<void>;
  cancelManualDictation: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

// Adaptive Voice Activity Detection tuning (tuned to catch soft & normal voices reliably)
const BASE_SPEECH_THRESHOLD = 0.011; // Sensitive baseline RMS for laptop/mobile mics with AGC
const MAX_ADAPTIVE_THRESHOLD = 0.045;
const SILENCE_END_MS = 1050; // Silence duration after speech to finish and send clip
const MIN_SPEECH_MS = 200; // Allow short words like "Hi", "Yes", "Water"
const MAX_UTTERANCE_MS = 15000; // Hard cap per utterance
const MAX_DICTATION_MS = 30000; // Generous cap when manually dictating into text box

/**
 * Dual-mode always-on microphone listener + explicit Mic-to-Text dictation:
 * 1) Always-on listening via getUserMedia + adaptive AudioContext VAD + MediaRecorder.
 * 2) Explicit Mic-to-Text dictation button that captures speech reliably even in quiet/noisy rooms
 *    and inserts the exact transcribed words directly into the chatboard input box.
 * 3) Optional live browser SpeechRecognition interim preview when supported (fails silently if unavailable).
 */
export function useVoiceListener({
  enabled,
  paused,
  language = 'bilingual',
  onAudioCaptured,
  onDictationCaptured,
}: UseVoiceListenerOptions): VoiceListenerState {
  const isSupported =
    typeof window !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const [isListening, setIsListening] = useState(false);
  const [isSpeechDetected, setIsSpeechDetected] = useState(false);
  const [isAudioSuspended, setIsAudioSuspended] = useState(false);
  const [isManualDictating, setIsManualDictating] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [permissionState, setPermissionState] = useState<MicPermissionState>(
    isSupported ? 'idle' : 'unsupported'
  );
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechStartedAtRef = useRef<number | null>(null);
  const lastVoiceAtRef = useRef<number>(0);
  const discardOnStopRef = useRef<boolean>(false);
  const manualStopFlagRef = useRef<boolean>(false);
  const currentSessionModeRef = useRef<'vad' | 'dictation'>('vad');
  const ambientNoiseRef = useRef<number>(0.004);
  const dictationTimeoutRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const pausedRef = useRef<boolean>(paused);
  const enabledRef = useRef<boolean>(enabled);
  const languageRef = useRef<AppLanguage>(language);
  const onAudioCapturedRef = useRef(onAudioCaptured);
  const onDictationCapturedRef = useRef(onDictationCaptured);
  const mimeTypeRef = useRef<string>('');
  const lastLevelEmitRef = useRef<number>(0);
  const isRecordingRef = useRef<boolean>(false);
  const isManualDictatingRef = useRef<boolean>(false);

  pausedRef.current = paused;
  enabledRef.current = enabled;
  languageRef.current = language;
  onAudioCapturedRef.current = onAudioCaptured;
  onDictationCapturedRef.current = onDictationCaptured;

  const stopLivePreview = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped recognition
      }
    }
  }, []);

  const startLivePreview = useCallback(() => {
    stopLivePreview();
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = languageRef.current === 'te' ? 'te-IN' : 'en-IN';
      recognition.onresult = (ev) => {
        let text = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          const item = ev.results[i];
          if (item && item[0]?.transcript) {
            text += item[0].transcript;
          }
        }
        setLiveTranscript(text.trim());
      };
      recognition.onerror = () => {
        // Live preview is optional; MediaRecorder + server STT remains primary
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
      };
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      recognitionRef.current = null;
    }
  }, [stopLivePreview]);

  const clearDictationTimer = useCallback(() => {
    if (dictationTimeoutRef.current !== null) {
      window.clearTimeout(dictationTimeoutRef.current);
      dictationTimeoutRef.current = null;
    }
  }, []);

  const stopRecorder = useCallback(
    (discard: boolean, wasManual = false) => {
      clearDictationTimer();
      stopLivePreview();
      const rec = recorderRef.current;
      if (!rec || rec.state === 'inactive') {
        isRecordingRef.current = false;
        isManualDictatingRef.current = false;
        speechStartedAtRef.current = null;
        setIsSpeechDetected(false);
        setIsManualDictating(false);
        setLiveTranscript('');
        return;
      }
      discardOnStopRef.current = discard;
      manualStopFlagRef.current = wasManual;
      try {
        rec.stop();
      } catch {
        recorderRef.current = null;
        isRecordingRef.current = false;
        isManualDictatingRef.current = false;
        speechStartedAtRef.current = null;
        setIsSpeechDetected(false);
        setIsManualDictating(false);
        setLiveTranscript('');
      }
    },
    [clearDictationTimer, stopLivePreview]
  );

  const startUtteranceRecording = useCallback(
    (mode: 'vad' | 'dictation') => {
      const stream = streamRef.current;
      if (!stream || isRecordingRef.current || recorderRef.current) return;

      const mimeType = mimeTypeRef.current;
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      } catch {
        return;
      }

      currentSessionModeRef.current = mode;
      chunksRef.current = [];
      discardOnStopRef.current = false;
      manualStopFlagRef.current = mode === 'dictation';
      speechStartedAtRef.current = Date.now();
      lastVoiceAtRef.current = Date.now();
      isRecordingRef.current = true;
      isManualDictatingRef.current = mode === 'dictation';
      recorderRef.current = recorder;
      setLiveTranscript('');
      setIsSpeechDetected(true);
      if (mode === 'dictation') {
        setIsManualDictating(true);
        dictationTimeoutRef.current = window.setTimeout(() => {
          stopRecorder(false, true);
        }, MAX_DICTATION_MS);
      }

      // Start optional browser live speech-to-text preview right alongside recording
      startLivePreview();

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const startedAt = speechStartedAtRef.current;
        const shouldDiscard = discardOnStopRef.current;
        const wasManual = manualStopFlagRef.current;
        const sessionMode = currentSessionModeRef.current;
        const chunks = chunksRef.current;
        const recMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];

        clearDictationTimer();
        stopLivePreview();
        recorderRef.current = null;
        isRecordingRef.current = false;
        isManualDictatingRef.current = false;
        speechStartedAtRef.current = null;
        chunksRef.current = [];
        discardOnStopRef.current = false;
        manualStopFlagRef.current = false;
        setIsSpeechDetected(false);
        setIsManualDictating(false);
        setLiveTranscript('');

        if (shouldDiscard || !startedAt) return;
        const durationMs = Date.now() - startedAt;
        if (!wasManual && durationMs < MIN_SPEECH_MS) return;
        if (chunks.length === 0) return;

        const blob = new Blob(chunks, { type: recMime });
        if (blob.size < 250) return;

        void blobToBase64(blob)
          .then((base64) => {
            if (!base64) return;
            if (sessionMode === 'dictation' && onDictationCapturedRef.current) {
              onDictationCapturedRef.current(base64, recMime);
            } else {
              onAudioCapturedRef.current(base64, recMime, wasManual);
            }
          })
          .catch(() => {
            // Ignore single failed blob read and keep listening
          });
      };

      try {
        recorder.start(150);
      } catch {
        clearDictationTimer();
        stopLivePreview();
        recorderRef.current = null;
        isRecordingRef.current = false;
        isManualDictatingRef.current = false;
        speechStartedAtRef.current = null;
        setIsSpeechDetected(false);
        setIsManualDictating(false);
      }
    },
    [clearDictationTimer, startLivePreview, stopRecorder]
  );

  const cleanupStream = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopRecorder(true);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      streamRef.current = null;
    }
    setIsListening(false);
    setIsAudioSuspended(false);
    setAudioLevel(0);
    setIsSpeechDetected(false);
    setIsManualDictating(false);
    setLiveTranscript('');
  }, [stopRecorder]);

  const startVadLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    const analyser = analyserRef.current;
    if (!analyser) return;

    const buffer = new Float32Array(analyser.fftSize);

    const tick = () => {
      rafRef.current = window.requestAnimationFrame(tick);
      if (!analyserRef.current || !enabledRef.current) return;

      const ctx = audioCtxRef.current;
      if (ctx && ctx.state === 'suspended') {
        setIsAudioSuspended(true);
        ctx.resume().catch(() => {});
        return;
      } else if (ctx && ctx.state === 'running') {
        setIsAudioSuspended((prev) => (prev ? false : prev));
      }

      // When manually dictating into text box, only drive the visual meter; user controls stop
      if (isManualDictatingRef.current) {
        analyser.getFloatTimeDomainData(buffer);
        let sumSquares = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          sumSquares += buffer[i] * buffer[i];
        }
        const rms = Math.sqrt(sumSquares / buffer.length);
        const now = Date.now();
        if (now - lastLevelEmitRef.current > 65) {
          lastLevelEmitRef.current = now;
          setAudioLevel(Math.min(1, rms / 0.1));
        }
        return;
      }

      if (pausedRef.current) {
        if (isRecordingRef.current) {
          stopRecorder(true);
        }
        const now = Date.now();
        if (now - lastLevelEmitRef.current > 120) {
          lastLevelEmitRef.current = now;
          setAudioLevel(0);
        }
        return;
      }

      analyser.getFloatTimeDomainData(buffer);
      let sumSquares = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        sumSquares += buffer[i] * buffer[i];
      }
      const rms = Math.sqrt(sumSquares / buffer.length);
      const now = Date.now();

      // Track quiet background noise floor smoothly when not recording
      if (!isRecordingRef.current && rms < 0.04) {
        ambientNoiseRef.current = ambientNoiseRef.current * 0.96 + rms * 0.04;
      }
      const dynamicThreshold = Math.min(
        MAX_ADAPTIVE_THRESHOLD,
        Math.max(BASE_SPEECH_THRESHOLD, ambientNoiseRef.current * 2.4)
      );

      // Throttle visual meter updates (~15 fps)
      if (now - lastLevelEmitRef.current > 65) {
        lastLevelEmitRef.current = now;
        const normalized = Math.min(1, rms / 0.1);
        setAudioLevel(normalized);
      }

      if (rms >= dynamicThreshold) {
        lastVoiceAtRef.current = now;
        if (!isRecordingRef.current) {
          startUtteranceRecording('vad');
        }
      }

      if (isRecordingRef.current && speechStartedAtRef.current !== null) {
        const silentFor = now - lastVoiceAtRef.current;
        const elapsed = now - speechStartedAtRef.current;
        if (silentFor >= SILENCE_END_MS || elapsed >= MAX_UTTERANCE_MS) {
          stopRecorder(false, false);
        }
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [startUtteranceRecording, stopRecorder]);

  const initMicrophone = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      setPermissionState('unsupported');
      return false;
    }

    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }

    if (streamRef.current) {
      const liveTrack = streamRef.current.getAudioTracks().some((t) => t.readyState === 'live');
      if (liveTrack) {
        setPermissionState('granted');
        setIsListening(true);
        setIsAudioSuspended(audioCtxRef.current?.state === 'suspended');
        setError(null);
        startVadLoop();
        return true;
      }
      cleanupStream();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          cleanupStream();
          setPermissionState('idle');
          setError('Microphone stopped. Tap Enable Microphone to start listening again.');
        };
      });

      streamRef.current = stream;
      mimeTypeRef.current = pickSupportedMimeType();
      ambientNoiseRef.current = 0.004;

      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        await ctx.resume().catch(() => {});
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        setIsAudioSuspended(ctx.state === 'suspended');
      }

      setPermissionState('granted');
      setIsListening(true);
      setError(null);
      startVadLoop();
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setPermissionState('denied');
        setError('Tap Enable Microphone once so your browser allows voice listening and mic-to-text.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setPermissionState('denied');
        setError('No microphone was found on this device.');
      } else {
        setPermissionState('denied');
        setError('Could not start microphone. Tap Enable Microphone to try again.');
      }
      setIsListening(false);
      return false;
    }
  }, [isSupported, startVadLoop, cleanupStream]);

  // Automatically attempt to start microphone listening when the project opens
  useEffect(() => {
    if (!enabled || !isSupported) return;
    void initMicrophone();
    return () => {
      cleanupStream();
    };
  }, [enabled, isSupported, initMicrophone, cleanupStream]);

  // Resume AudioContext seamlessly on first tap anywhere in the app
  useEffect(() => {
    const unlockAudioCtx = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current
          .resume()
          .then(() => setIsAudioSuspended(false))
          .catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlockAudioCtx, { passive: true });
    return () => window.removeEventListener('pointerdown', unlockAudioCtx);
  }, []);

  const finishCurrentUtterance = useCallback(() => {
    if (isRecordingRef.current) {
      stopRecorder(false, true);
    }
  }, [stopRecorder]);

  const toggleManualDictation = useCallback(async () => {
    if (isManualDictatingRef.current) {
      stopRecorder(false, true);
      return;
    }
    const ready = await initMicrophone();
    if (!ready) return;
    if (isRecordingRef.current) {
      stopRecorder(true);
      await new Promise((resolve) => window.setTimeout(resolve, 40));
    }
    startUtteranceRecording('dictation');
  }, [initMicrophone, startUtteranceRecording, stopRecorder]);

  const cancelManualDictation = useCallback(() => {
    if (isManualDictatingRef.current) {
      stopRecorder(true, false);
    }
  }, [stopRecorder]);

  return {
    isSupported,
    isListening,
    isSpeechDetected,
    isAudioSuspended,
    isManualDictating,
    liveTranscript,
    audioLevel,
    permissionState,
    error,
    requestPermissionAndStart: async () => {
      await initMicrophone();
    },
    finishCurrentUtterance,
    toggleManualDictation,
    cancelManualDictation,
  };
}
