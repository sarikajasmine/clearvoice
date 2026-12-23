import { AppSettings, TeluguVoiceName } from '../types';

export interface SpeakCallbacks {
  onSegmentStart?: (index: number) => void;
  onStart?: () => void;
  onEnd?: () => void;
}

export interface TeluguVoiceResult {
  teluguText: string;
  transliteration: string;
  audioBase64: string | null;
  mimeType: string | null;
  voice: string;
}

export interface BilingualSpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onMissingTeluguVoice?: () => void;
  onUsingServerTts?: (active: boolean) => void;
  onFallbackShowLarge?: (text: string, lang: 'en' | 'te') => void;
}

interface QueuedSpeechItem {
  text: string;
  lang: 'en' | 'te';
  settings: AppSettings;
  callbacks?: BilingualSpeakCallbacks;
  isCue?: boolean;
}

class SpeechEngine {
  private cancelled = false;
  private pauseTimer: number | null = null;
  private queueTimer: number | null = null;
  private audioCtx: AudioContext | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private htmlAudioUrl: string | null = null;
  private teluguCache = new Map<string, TeluguVoiceResult>();
  private ttsFallbackCache = new Map<string, string>();
  private queue: QueuedSpeechItem[] = [];
  private processingQueue = false;
  private queueRunId = 0;
  private lastSpoken: { text: string; lang: 'en' | 'te' } | null = null;

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    try {
      return window.speechSynthesis.getVoices();
    } catch {
      return [];
    }
  }

  /**
   * Returns true if the browser exposes a Web Speech voice matching the language prefix ("en" or "te").
   */
  public hasVoiceForLang(lang: 'en' | 'te'): boolean {
    const prefix = lang.toLowerCase();
    return this.getVoices().some((v) => v.lang.toLowerCase().startsWith(prefix));
  }

  public hasTeluguVoice(): boolean {
    return this.hasVoiceForLang('te');
  }

  public getLastSpoken(): { text: string; lang: 'en' | 'te' } | null {
    return this.lastSpoken;
  }

  public getEffectiveRate(settings: AppSettings): number {
    const base = Math.min(1.8, Math.max(0.5, settings.speechRate || 0.9));
    return settings.speakSlowly ? Math.min(base, 0.65) : base;
  }

  public cancelQueue(): void {
    this.queueRunId += 1;
    this.queue = [];
    this.processingQueue = false;
    if (this.queueTimer !== null) {
      window.clearTimeout(this.queueTimer);
      this.queueTimer = null;
    }
  }

  public stop(): void {
    this.cancelled = true;
    this.cancelQueue();
    if (this.pauseTimer !== null) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.currentTime = 0;
      this.htmlAudio = null;
    }
    if (this.htmlAudioUrl) {
      URL.revokeObjectURL(this.htmlAudioUrl);
      this.htmlAudioUrl = null;
    }
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech cancel errors
      }
    }
  }

  public pause(): void {
    if (this.htmlAudio && !this.htmlAudio.paused) {
      this.htmlAudio.pause();
      return;
    }
    if (this.isSupported() && window.speechSynthesis.speaking) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
  }

  public resume(): void {
    if (this.htmlAudio && this.htmlAudio.paused && this.htmlAudio.currentTime > 0) {
      this.htmlAudio.play().catch(() => {});
      return;
    }
    if (this.isSupported() && window.speechSynthesis.paused) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }
  }

  public isPaused(): boolean {
    if (this.htmlAudio) return this.htmlAudio.paused && this.htmlAudio.currentTime > 0;
    return this.isSupported() && window.speechSynthesis.paused;
  }

  public isSpeaking(): boolean {
    if (this.htmlAudio && !this.htmlAudio.ended) return true;
    return this.isSupported() && window.speechSynthesis.speaking;
  }

  /**
   * Finds the best Web Speech voice for the requested language ("en" -> en-IN preferred, "te" -> te-IN).
   */
  private findVoiceForLang(lang: 'en' | 'te', preferredURI?: string): SpeechSynthesisVoice | null {
    const voices = this.getVoices();
    if (!voices.length) return null;

    const prefix = lang === 'te' ? 'te' : 'en';
    const targetLocale = lang === 'te' ? 'te-in' : 'en-in';

    if (preferredURI && lang === 'en') {
      const exact = voices.find(
        (v) => v.voiceURI === preferredURI && v.lang.toLowerCase().startsWith(prefix)
      );
      if (exact) return exact;
    }

    const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matching.length === 0) return null;

    // Prefer exact regional locale (en-IN / te-IN), then offline local service
    const exactLocal = matching.find(
      (v) => v.lang.toLowerCase() === targetLocale && v.localService
    );
    if (exactLocal) return exactLocal;
    const exactLocale = matching.find((v) => v.lang.toLowerCase() === targetLocale);
    if (exactLocale) return exactLocale;
    const anyLocal = matching.find((v) => v.localService);
    if (anyLocal) return anyLocal;
    return matching[0];
  }

  /**
   * Calls POST /api/tts for direct Telugu (or English) audio synthesis when no device voice is installed.
   */
  private async fetchServerTtsAudio(
    text: string,
    lang: 'en' | 'te',
    voice: TeluguVoiceName
  ): Promise<string> {
    const key = `${lang}::${voice}::${text.trim()}`;
    const cached = this.ttsFallbackCache.get(key);
    if (cached) return cached;

    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.trim(), lang, voice }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data?.audioBase64 !== 'string' || !data.audioBase64) {
      throw new Error(
        typeof data?.error === 'string' ? data.error : 'Server TTS fallback unavailable.'
      );
    }
    if (this.ttsFallbackCache.size >= 25) {
      const firstKey = this.ttsFallbackCache.keys().next().value;
      if (firstKey) this.ttsFallbackCache.delete(firstKey);
    }
    this.ttsFallbackCache.set(key, data.audioBase64);
    return data.audioBase64;
  }

  /**
   * Speaks a message in English or Telugu using a non-overlapping queue.
   * When replaceQueue=true (default for new card selection), cancels any running/queued speech immediately.
   * If Telugu is requested and no browser voice starts with "te", calls onMissingTeluguVoice, falls back
   * to POST /api/tts, and if that also fails invokes onFallbackShowLarge so the text remains readable.
   */
  public speakBilingual(
    text: string,
    lang: 'en' | 'te',
    settings: AppSettings,
    callbacks?: BilingualSpeakCallbacks,
    options?: { replaceQueue?: boolean; isCue?: boolean }
  ): void {
    const clean = text.trim();
    if (!clean) {
      callbacks?.onEnd?.();
      return;
    }

    const replaceQueue = options?.replaceQueue ?? true;
    if (replaceQueue) {
      this.stop();
    }

    if (!options?.isCue) {
      this.lastSpoken = { text: clean, lang };
    }

    this.cancelled = false;
    this.queue.push({
      text: clean,
      lang,
      settings,
      callbacks,
      isCue: options?.isCue,
    });

    if (!this.processingQueue) {
      void this.drainQueue(this.queueRunId);
    }
  }

  /**
   * Optional short audio cue ("Selected", "Paused", "Resumed", "Alert") — default OFF.
   */
  public speakCue(
    cue: 'Selected' | 'Paused' | 'Resumed' | 'Alert',
    settings: AppSettings
  ): void {
    if (!settings.audioCuesEnabled) return;
    // Queue without wiping out an active primary message if currently silent, or speak promptly
    const replace = !this.isSpeaking();
    this.speakBilingual(cue, 'en', settings, undefined, {
      replaceQueue: replace,
      isCue: true,
    });
  }

  /**
   * Repeats the most recently spoken message in the same language and current pacing settings.
   */
  public repeatLast(
    settings: AppSettings,
    callbacks?: BilingualSpeakCallbacks
  ): boolean {
    if (!this.lastSpoken) return false;
    this.speakBilingual(this.lastSpoken.text, this.lastSpoken.lang, settings, callbacks, {
      replaceQueue: true,
    });
    return true;
  }

  private async drainQueue(runId: number): Promise<void> {
    if (runId !== this.queueRunId) return;
    const item = this.queue.shift();
    if (!item) {
      this.processingQueue = false;
      return;
    }

    this.processingQueue = true;
    const { text, lang, settings, callbacks, isCue } = item;
    const rate = this.getEffectiveRate(settings);
    const volume = Math.min(1, Math.max(0, settings.speechVolume));
    const phrasePauseMs = Math.min(3000, Math.max(0, settings.phrasePauseMs ?? 0));

    const playSingleItem = async (): Promise<void> => {
      // Check for a matching Web Speech voice first
      const matchingVoice = this.isSupported()
        ? this.findVoiceForLang(lang, settings.voiceURI)
        : null;

      if (matchingVoice) {
        await new Promise<void>((resolve) => {
          let settled = false;
          let watchdog: number | null = null;
          const done = () => {
            if (settled) return;
            settled = true;
            if (watchdog !== null) {
              window.clearTimeout(watchdog);
              watchdog = null;
            }
            callbacks?.onEnd?.();
            resolve();
          };

          try {
            const utter = new SpeechSynthesisUtterance(text);
            utter.voice = matchingVoice;
            utter.lang = matchingVoice.lang || (lang === 'te' ? 'te-IN' : 'en-IN');
            utter.rate = Math.min(1.4, Math.max(0.5, rate));
            utter.pitch = Math.min(1.8, Math.max(0.5, settings.speechPitch));
            utter.volume = volume;
            utter.onstart = () => callbacks?.onStart?.();
            utter.onend = done;
            utter.onerror = done;
            callbacks?.onStart?.();
            watchdog = window.setTimeout(
              done,
              Math.min(25_000, Math.max(4_000, text.length * 220))
            );
            window.speechSynthesis.speak(utter);
          } catch {
            done();
          }
        });
        return;
      }

      // No matching Telugu voice installed -> notify UI & fall back to server POST /api/tts
      if (lang === 'te') {
        callbacks?.onMissingTeluguVoice?.();
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          try {
            callbacks?.onUsingServerTts?.(true);
            const audioBase64 = await this.fetchServerTtsAudio(
              text,
              'te',
              settings.teluguVoice
            );
            if (runId !== this.queueRunId || this.cancelled) {
              callbacks?.onUsingServerTts?.(false);
              return;
            }
            await new Promise<void>((resolve) => {
              this.playWavBase64(audioBase64, { ...settings, speechRate: rate }, {
                onStart: () => {
                  callbacks?.onStart?.();
                },
                onEnd: () => {
                  callbacks?.onUsingServerTts?.(false);
                  callbacks?.onEnd?.();
                  resolve();
                },
                onError: () => {
                  callbacks?.onUsingServerTts?.(false);
                  callbacks?.onFallbackShowLarge?.(text, 'te');
                  callbacks?.onEnd?.();
                  resolve();
                },
              }, true);
            });
            return;
          } catch {
            callbacks?.onUsingServerTts?.(false);
            if (!isCue) {
              callbacks?.onFallbackShowLarge?.(text, 'te');
            }
            callbacks?.onEnd?.();
            return;
          }
        } else {
          // Offline and no Telugu voice installed -> Show Large fallback
          if (!isCue) {
            callbacks?.onFallbackShowLarge?.(text, 'te');
          }
          callbacks?.onEnd?.();
          return;
        }
      }

      // English fallback if no voice explicitly starts with "en"
      if (this.isSupported()) {
        await new Promise<void>((resolve) => {
          let settled = false;
          let watchdog: number | null = null;
          const done = () => {
            if (settled) return;
            settled = true;
            if (watchdog !== null) {
              window.clearTimeout(watchdog);
              watchdog = null;
            }
            callbacks?.onEnd?.();
            resolve();
          };
          try {
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = 'en-IN';
            utter.rate = Math.min(1.4, Math.max(0.5, rate));
            utter.volume = volume;
            utter.onend = done;
            utter.onerror = done;
            callbacks?.onStart?.();
            watchdog = window.setTimeout(
              done,
              Math.min(20_000, Math.max(3_500, text.length * 200))
            );
            window.speechSynthesis.speak(utter);
          } catch {
            if (!isCue) callbacks?.onFallbackShowLarge?.(text, 'en');
            done();
          }
        });
      } else if (!isCue) {
        callbacks?.onFallbackShowLarge?.(text, lang);
        callbacks?.onEnd?.();
      }
    };

    try {
      await playSingleItem();
    } catch {
      callbacks?.onEnd?.();
    }

    if (runId !== this.queueRunId || this.cancelled) {
      this.processingQueue = false;
      return;
    }

    if (this.queue.length > 0 && phrasePauseMs > 0) {
      this.queueTimer = window.setTimeout(() => {
        this.queueTimer = null;
        void this.drainQueue(runId);
      }, phrasePauseMs);
    } else if (this.queue.length > 0) {
      void this.drainQueue(runId);
    } else {
      this.processingQueue = false;
    }
  }

  /**
   * Translates English text to Telugu script and generates natural Telugu WAV speech
   * via the server-side /api/telugu-voice endpoint. Results are cached in memory per session.
   */
  public async convertToTeluguVoice(
    text: string,
    voice: TeluguVoiceName
  ): Promise<TeluguVoiceResult> {
    const clean = text.trim();
    const cacheKey = `${voice}::${clean.toLowerCase()}`;
    const cached = this.teluguCache.get(cacheKey);
    if (cached && cached.audioBase64) {
      return cached;
    }

    const response = await fetch('/api/telugu-voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: clean,
        voice,
        includeAudio: true,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data?.error === 'string'
          ? data.error
          : 'Could not convert message to Telugu voice.'
      );
    }

    const result: TeluguVoiceResult = {
      teluguText: data.teluguText || '',
      transliteration: data.transliteration || '',
      audioBase64: data.audioBase64 || null,
      mimeType: data.mimeType || 'audio/wav',
      voice: data.voice || voice,
    };

    if (result.audioBase64) {
      // Bound in-memory audio cache to the latest 25 phrases
      if (this.teluguCache.size >= 25) {
        const firstKey = this.teluguCache.keys().next().value;
        if (firstKey) this.teluguCache.delete(firstKey);
      }
      this.teluguCache.set(cacheKey, result);
    }

    return result;
  }

  /**
   * Plays a base64-encoded WAV audio clip using the user's pacing rate and volume.
   */
  public playWavBase64(
    base64: string,
    settings: AppSettings,
    callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void },
    keepQueue = false
  ): void {
    if (!keepQueue) {
      this.stop();
    } else if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.currentTime = 0;
      this.htmlAudio = null;
      if (this.htmlAudioUrl) {
        URL.revokeObjectURL(this.htmlAudioUrl);
        this.htmlAudioUrl = null;
      }
    }
    try {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = Math.min(1, Math.max(0, settings.speechVolume));
      audio.playbackRate = Math.min(1.8, Math.max(0.5, this.getEffectiveRate(settings)));

      this.htmlAudio = audio;
      this.htmlAudioUrl = url;

      const cleanup = () => {
        if (this.htmlAudio === audio) {
          this.htmlAudio = null;
        }
        if (this.htmlAudioUrl === url) {
          URL.revokeObjectURL(url);
          this.htmlAudioUrl = null;
        }
      };

      audio.onended = () => {
        cleanup();
        callbacks?.onEnd?.();
      };
      audio.onerror = () => {
        cleanup();
        callbacks?.onError?.();
      };

      callbacks?.onStart?.();
      audio.play().catch(() => {
        cleanup();
        callbacks?.onError?.();
      });
    } catch {
      callbacks?.onError?.();
    }
  }

  private getVoice(voiceURI: string): SpeechSynthesisVoice | null {
    const voices = this.getVoices();
    if (!voices.length) return null;
    if (voiceURI) {
      const exact = voices.find((v) => v.voiceURI === voiceURI);
      if (exact) return exact;
    }
    // Prefer local/offline English voice or first local voice
    const localEng = voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en'));
    if (localEng) return localEng;
    const anyLocal = voices.find((v) => v.localService);
    if (anyLocal) return anyLocal;
    return voices[0];
  }

  /**
   * Speaks a single text string immediately using user-controlled pacing settings.
   */
  public speakText(text: string, settings: AppSettings, callbacks?: SpeakCallbacks): void {
    const clean = text.trim();
    if (!clean) {
      callbacks?.onEnd?.();
      return;
    }
    const isTelugu = /[\u0C00-\u0C7F]/.test(clean);
    this.lastSpoken = { text: clean, lang: isTelugu ? 'te' : 'en' };
    const segments = settings.wordPauseMs > 0 ? clean.split(/\s+/).filter(Boolean) : [clean];
    this.speakSegments(segments, settings, callbacks);
  }

  /**
   * Speaks an ordered list of words/phrases with optional user-controlled inter-word pause
   * and live index highlight callback for visual comprehension.
   */
  public speakSegments(
    segments: string[],
    settings: AppSettings,
    callbacks?: SpeakCallbacks
  ): void {
    this.stop();
    const cleanSegments = segments.map((s) => s.trim()).filter(Boolean);
    if (cleanSegments.length === 0) {
      callbacks?.onEnd?.();
      return;
    }

    this.lastSpoken = {
      text: cleanSegments.join(' '),
      lang: /[\u0C00-\u0C7F]/.test(cleanSegments[0]) ? 'te' : 'en',
    };

    this.cancelled = false;
    callbacks?.onStart?.();

    const rate = this.getEffectiveRate(settings);
    const interGapMs = Math.max(0, settings.wordPauseMs > 0 ? settings.wordPauseMs : settings.phrasePauseMs ?? 0);

    // Graceful visual-only pacing fallback when Web Speech API is unavailable
    if (!this.isSupported()) {
      let i = 0;
      const stepMs = Math.max(450, 700 / Math.max(0.5, rate) + interGapMs);
      const runVisual = () => {
        if (this.cancelled || i >= cleanSegments.length) {
          callbacks?.onEnd?.();
          return;
        }
        callbacks?.onSegmentStart?.(i);
        i += 1;
        this.pauseTimer = window.setTimeout(runVisual, stepMs);
      };
      runVisual();
      return;
    }

    const voice = this.getVoice(settings.voiceURI);
    let index = 0;

    const speakNext = () => {
      if (this.cancelled || index >= cleanSegments.length) {
        callbacks?.onEnd?.();
        return;
      }

      const currentIndex = index;
      const utterance = new SpeechSynthesisUtterance(cleanSegments[currentIndex]);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = Math.min(2, Math.max(0.5, rate));
      utterance.pitch = Math.min(1.8, Math.max(0.5, settings.speechPitch));
      utterance.volume = Math.min(1, Math.max(0, settings.speechVolume));

      callbacks?.onSegmentStart?.(currentIndex);

      let segmentFinished = false;
      let watchdogTimer: number | null = null;

      const finishSegment = () => {
        if (segmentFinished) return;
        segmentFinished = true;
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
        if (this.cancelled) return;
        index += 1;
        if (index >= cleanSegments.length) {
          callbacks?.onEnd?.();
          return;
        }
        if (interGapMs > 0) {
          this.pauseTimer = window.setTimeout(speakNext, interGapMs);
        } else {
          speakNext();
        }
      };

      // Guard against browsers/iframes where speechSynthesis hangs without firing onend
      const maxDurationMs = Math.min(25_000, Math.max(4_000, cleanSegments[currentIndex].length * 180));
      watchdogTimer = window.setTimeout(finishSegment, maxDurationMs);

      utterance.onend = finishSegment;
      utterance.onerror = () => {
        finishSegment();
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        finishSegment();
      }
    };

    speakNext();
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Plays a gentle scan tick cue for switch-scanning accessibility users.
   */
  public playScanCue(): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.065);
    } catch {
      // Ignore AudioContext errors
    }
  }

  /**
   * Plays a clear two-tone attention bell using Web Audio API (100% offline).
   */
  public playAttentionChime(urgent = false): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const notes = urgent ? [880, 660, 880, 660] : [523.25, 659.25];
      notes.forEach((freq, idx) => {
        const start = ctx.currentTime + idx * (urgent ? 0.16 : 0.18);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = urgent ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(urgent ? 0.22 : 0.14, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + (urgent ? 0.15 : 0.35));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + (urgent ? 0.16 : 0.36));
      });
    } catch {
      // Ignore AudioContext errors
    }
  }
}

export const speechEngine = new SpeechEngine();
