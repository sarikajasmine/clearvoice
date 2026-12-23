import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, Trash2, Volume2, Wifi, WifiOff } from 'lucide-react';
import { TELUGU_VOICE_OPTIONS } from '../data/defaultVocabulary';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  AppLanguage,
  AppSettings,
  AutoSpeakMode,
  CardVisualStyle,
  GridDensity,
  ScanMode,
  TeluguVoiceName,
  TextScale,
  ThemeMode,
} from '../types';
import { speechEngine } from '../utils/audio';
import {
  clearPinLockout,
  hasConfiguredCaregiverPin,
  hashCaregiverPin,
  isValidPinFormat,
  verifyCaregiverPin,
} from '../utils/security';
import { estimateStorageKB } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onLockCaregiver?: () => void;
  onClearTranscriptHistory?: () => void;
  onClearAllLocalData?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onLockCaregiver,
  onClearTranscriptHistory,
  onClearAllLocalData,
}) => {
  const isOnline = useOnlineStatus();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testingVoice, setTestingVoice] = useState(false);

  // Caregiver PIN management state (masked, never stored in plaintext)
  const pinConfigured = hasConfiguredCaregiverPin(settings);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [confirmDisableLock, setConfirmDisableLock] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [privacyFeedback, setPrivacyFeedback] = useState<string | null>(null);

  useEffect(() => {
    const loadVoices = () => setVoices(speechEngine.getVoices());
    loadVoices();
    if (speechEngine.isSupported()) {
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
  }, []);

  const speechSupported = speechEngine.isSupported();
  const storageKB = estimateStorageKB();

  const handleTestVoice = () => {
    setTestingVoice(true);
    speechEngine.speakText(
      'Hello. This is how ClearVoice will speak your messages.',
      settings,
      { onEnd: () => setTestingVoice(false) }
    );
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinFeedback(null);

    if (pinConfigured) {
      const ok = await verifyCaregiverPin(currentPin, settings);
      if (!ok) {
        setPinFeedback({ type: 'error', text: 'Current PIN is incorrect.' });
        return;
      }
    }

    if (!isValidPinFormat(newPin)) {
      setPinFeedback({ type: 'error', text: 'New PIN must be 4 to 8 digits.' });
      return;
    }
    if (newPin !== confirmPin) {
      setPinFeedback({ type: 'error', text: 'New PIN and confirmation do not match.' });
      return;
    }

    setPinSaving(true);
    try {
      const { hash, salt } = await hashCaregiverPin(newPin);
      clearPinLockout();
      onUpdateSettings({
        caregiverPinEnabled: true,
        caregiverPin: '',
        caregiverPinHash: hash,
        caregiverPinSalt: salt,
      });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinFeedback({
        type: 'ok',
        text: pinConfigured
          ? 'Caregiver PIN updated and lock protection is active.'
          : 'Caregiver PIN saved and lock protection is now enabled.',
      });
    } catch (err) {
      setPinFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save PIN on this browser.',
      });
    } finally {
      setPinSaving(false);
    }
  };

  const handleDisableLock = async () => {
    setPinFeedback(null);
    if (pinConfigured) {
      const ok = await verifyCaregiverPin(currentPin, settings);
      if (!ok) {
        setPinFeedback({ type: 'error', text: 'Enter your current PIN to turn off caregiver lock.' });
        return;
      }
    }
    clearPinLockout();
    onUpdateSettings({
      caregiverPinEnabled: false,
      caregiverPin: '',
      caregiverPinHash: undefined,
      caregiverPinSalt: undefined,
    });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setConfirmDisableLock(false);
    setPinFeedback({ type: 'ok', text: 'Caregiver PIN lock has been turned off.' });
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Accessibility & Speech Settings</h1>
        <p className="mt-1 text-base text-[var(--cv-ink-muted)]">
          Adjust display size, contrast, interaction methods, and clear speech pacing to fit individual communication needs.
        </p>
      </div>

      {/* 1. Language, Display, Sizing & Contrast */}
      <section className="cv-surface rounded-2xl p-6 space-y-6">
        <h2 className="text-xl font-semibold">Language, Display & Sizing</h2>

        <div>
          <p className="text-sm font-medium mb-2.5">Communication language</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'en', label: 'English', desc: 'English symbols & speech' },
                { id: 'te', label: 'తెలుగు (Telugu)', desc: 'Telugu labels & voice' },
                { id: 'bilingual', label: 'Both (EN + తెలుగు)', desc: 'Show English & Telugu together' },
              ] as { id: AppLanguage; label: string; desc: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ appLanguage: opt.id })}
                className={`min-h-[64px] p-3.5 rounded-xl text-left cursor-pointer border transition-colors ${
                  settings.appLanguage === opt.id
                    ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                    : 'bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border-[var(--cv-border)]'
                }`}
              >
                <p className={`font-semibold text-base ${opt.id === 'te' ? 'font-telugu' : ''}`}>
                  {opt.label}
                </p>
                <p
                  className={`text-xs mt-0.5 ${
                    settings.appLanguage === opt.id ? 'opacity-90' : 'text-[var(--cv-ink-muted)]'
                  }`}
                >
                  {opt.desc}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-medium mb-2.5">Visual theme</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'light', label: 'Light', desc: 'Calm daylight canvas' },
                { id: 'dark', label: 'Dark', desc: 'Low glare for rest' },
                { id: 'high-contrast', label: 'High Contrast', desc: 'Strong black & yellow' },
              ] as { id: ThemeMode; label: string; desc: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ themeMode: opt.id })}
                className={`min-h-[64px] p-3.5 rounded-xl text-left cursor-pointer border transition-colors ${
                  settings.themeMode === opt.id
                    ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                    : 'bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border-[var(--cv-border)]'
                }`}
              >
                <p className="font-semibold text-base">{opt.label}</p>
                <p className={`text-xs mt-0.5 ${settings.themeMode === opt.id ? 'opacity-90' : 'text-[var(--cv-ink-muted)]'}`}>
                  {opt.desc}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-sm font-medium mb-2.5">Button size & grid density</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'xl', label: 'Extra Large' },
                  { id: 'lg', label: 'Large' },
                  { id: 'md', label: 'Standard' },
                  { id: 'sm', label: 'Compact' },
                ] as { id: GridDensity; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ gridDensity: opt.id })}
                  className={`min-h-[46px] px-3 rounded-xl text-sm font-medium cursor-pointer border ${
                    settings.gridDensity === opt.id
                      ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                      : 'cv-btn-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium mb-2.5">Label text size</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'normal', label: 'Standard' },
                  { id: 'large', label: 'Large' },
                  { id: 'xlarge', label: 'Largest' },
                ] as { id: TextScale; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ textScale: opt.id })}
                  className={`min-h-[46px] px-3 rounded-xl text-sm font-medium cursor-pointer border ${
                    settings.textScale === opt.id
                      ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                      : 'cv-btn-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <p className="text-sm font-medium mb-2.5">Tile style</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'symbol-text', label: 'Symbols & Text' },
                { id: 'symbol-prominent', label: 'Larger Symbols' },
                { id: 'text-only', label: 'Text Only' },
              ] as { id: CardVisualStyle; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ cardVisualStyle: opt.id })}
                className={`min-h-[48px] px-4 rounded-xl text-sm font-medium cursor-pointer border ${
                  settings.cardVisualStyle === opt.id
                    ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                    : 'cv-btn-secondary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--cv-border)] cursor-pointer">
          <span>
            <span className="block text-base font-medium">Reduce motion</span>
            <span className="block text-sm text-[var(--cv-ink-muted)]">
              Turns off transitions and animations for visual comfort.
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
            className="w-5 h-5 accent-[var(--cv-accent)] shrink-0"
          />
        </label>
      </section>

      {/* 2. Interaction Methods (Dwell, Tremor Delay, Switch Scanning) */}
      <section className="cv-surface rounded-2xl p-6 space-y-6">
        <h2 className="text-xl font-semibold">Interaction Methods</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="dwell-select" className="text-sm font-medium">
                Hold / dwell activation
              </label>
              <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)]">
                {settings.dwellMs === 0 ? 'Off' : `${(settings.dwellMs / 1000).toFixed(1)}s`}
              </span>
            </div>
            <select
              id="dwell-select"
              value={settings.dwellMs}
              onChange={(e) => onUpdateSettings({ dwellMs: Number(e.target.value) })}
              className="cv-surface w-full min-h-[48px] px-3.5 rounded-xl text-sm"
            >
              <option value={0}>Off (immediate tap or click)</option>
              <option value={450}>0.45 seconds (fast dwell)</option>
              <option value={800}>0.8 seconds (moderate dwell)</option>
              <option value={1200}>1.2 seconds (head / eye pointer)</option>
              <option value={1800}>1.8 seconds (deliberate dwell)</option>
            </select>
            <p className="mt-1.5 text-xs text-[var(--cv-ink-muted)]">
              Hovering or resting a pointer on a tile fills a progress bar before activating it.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="tap-delay" className="text-sm font-medium">
                Double-tap guard (tremor filter)
              </label>
              <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)]">
                {settings.tapDelayMs === 0 ? 'Off' : `${settings.tapDelayMs}ms`}
              </span>
            </div>
            <select
              id="tap-delay"
              value={settings.tapDelayMs}
              onChange={(e) => onUpdateSettings({ tapDelayMs: Number(e.target.value) })}
              className="cv-surface w-full min-h-[48px] px-3.5 rounded-xl text-sm"
            >
              <option value={0}>Off</option>
              <option value={300}>300 ms</option>
              <option value={600}>600 ms</option>
              <option value={1000}>1000 ms</option>
            </select>
            <p className="mt-1.5 text-xs text-[var(--cv-ink-muted)]">
              Ignores accidental repeat taps on the same tile right after selecting it.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--cv-border)] space-y-4">
          <div>
            <p className="text-sm font-medium mb-2.5">Switch scanning mode</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'off', label: 'Off', desc: 'Direct touch or pointer' },
                  { id: 'manual', label: '2-Switch Manual', desc: 'Space moves · Enter selects' },
                ] as { id: ScanMode; label: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ scanMode: opt.id })}
                  className={`min-h-[64px] p-3.5 rounded-xl text-left cursor-pointer border ${
                    settings.scanMode === opt.id
                      ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                      : 'bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border-[var(--cv-border)]'
                  }`}
                >
                  <p className="font-semibold text-sm">{opt.label}</p>
                  <p className={`text-xs mt-0.5 ${settings.scanMode === opt.id ? 'opacity-90' : 'text-[var(--cv-ink-muted)]'}`}>
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {settings.scanMode === 'manual' && (
            <div className="pt-1">
              <label className="flex items-center gap-3 cursor-pointer text-sm font-medium">
                <input
                  type="checkbox"
                  checked={settings.scanAudioCue}
                  onChange={(e) => onUpdateSettings({ scanAudioCue: e.target.checked })}
                  className="w-5 h-5 accent-[var(--cv-accent)]"
                />
                Play gentle tick sound when highlight moves
              </label>
            </div>
          )}
        </div>
      </section>

      {/* 3. Clear Speech Output & Pacing */}
      <section className="cv-surface rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Speech Output & Pacing</h2>
            {!speechSupported && (
              <p className="text-sm text-[var(--cv-danger)] mt-1">
                Speech synthesis is not available in this browser. Visual word-by-word highlighting remains active.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                speechEngine.repeatLast(settings, {
                  onStart: () => setTestingVoice(true),
                  onEnd: () => setTestingVoice(false),
                });
              }}
              className="cv-btn-secondary min-h-[46px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              Repeat Last
            </button>
            <button
              type="button"
              onClick={handleTestVoice}
              className="cv-btn-primary min-h-[46px] px-5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              {testingVoice ? 'Playing...' : 'Test Voice'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="voice-select" className="block text-sm font-medium mb-2">
              Device voice (English / offline)
            </label>
            <select
              id="voice-select"
              value={settings.voiceURI}
              onChange={(e) => onUpdateSettings({ voiceURI: e.target.value })}
              className="cv-surface w-full min-h-[48px] px-3.5 rounded-xl text-sm"
            >
              <option value="">Default offline-ready voice</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang}){v.localService ? ' · Offline' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="telugu-voice-select" className="block text-sm font-medium mb-2">
              Telugu voice (translation playback)
            </label>
            <select
              id="telugu-voice-select"
              value={settings.teluguVoice}
              onChange={(e) =>
                onUpdateSettings({ teluguVoice: e.target.value as TeluguVoiceName })
              }
              className="cv-surface w-full min-h-[48px] px-3.5 rounded-xl text-sm"
            >
              {TELUGU_VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <p className="text-sm font-medium mb-2">When tapping a symbol</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'both', label: 'Word + Speak' },
                { id: 'sentence', label: 'Build Only' },
                { id: 'word', label: 'Word Only' },
              ] as { id: AutoSpeakMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ autoSpeakMode: opt.id })}
                className={`min-h-[46px] px-2.5 rounded-xl text-xs sm:text-sm font-medium cursor-pointer border ${
                  settings.autoSpeakMode === opt.id
                    ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                    : 'cv-btn-secondary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2">
          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <label htmlFor="rate-slider" className="font-medium">
                Speed (pacing)
              </label>
              <span className="font-mono-tabular text-[var(--cv-ink-muted)]">
                {speechEngine.getEffectiveRate(settings).toFixed(1)}×
              </span>
            </div>
            <input
              id="rate-slider"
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
            <div className="flex items-center justify-between text-sm mb-2">
              <label htmlFor="phrase-pause-slider" className="font-medium">
                Pause between phrases
              </label>
              <span className="font-mono-tabular text-[var(--cv-ink-muted)]">
                {((settings.phrasePauseMs ?? 0) / 1000).toFixed(1)}s
              </span>
            </div>
            <input
              id="phrase-pause-slider"
              type="range"
              min={0}
              max={3}
              step={0.5}
              value={(settings.phrasePauseMs ?? 0) / 1000}
              onChange={(e) =>
                onUpdateSettings({ phrasePauseMs: Math.round(Number(e.target.value) * 1000) })
              }
              className="w-full accent-[var(--cv-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <label htmlFor="pitch-slider" className="font-medium">
                Pitch
              </label>
              <span className="font-mono-tabular text-[var(--cv-ink-muted)]">
                {settings.speechPitch.toFixed(1)}
              </span>
            </div>
            <input
              id="pitch-slider"
              type="range"
              min={0.7}
              max={1.4}
              step={0.1}
              value={settings.speechPitch}
              onChange={(e) => onUpdateSettings({ speechPitch: Number(e.target.value) })}
              className="w-full accent-[var(--cv-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <label htmlFor="vol-slider" className="font-medium">
                Volume
              </label>
              <span className="font-mono-tabular text-[var(--cv-ink-muted)]">
                {Math.round(settings.speechVolume * 100)}%
              </span>
            </div>
            <input
              id="vol-slider"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--cv-border)]">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>
              <span className="block text-sm font-medium">Speak slowly</span>
              <span className="block text-xs text-[var(--cv-ink-muted)]">
                Caps playback speed gently for extra clarity.
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(settings.speakSlowly)}
              onChange={(e) => onUpdateSettings({ speakSlowly: e.target.checked })}
              className="w-5 h-5 accent-[var(--cv-accent)] shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>
              <span className="block text-sm font-medium">Audio cues</span>
              <span className="block text-xs text-[var(--cv-ink-muted)]">
                Speaks &ldquo;Selected&rdquo;, &ldquo;Paused&rdquo;, &ldquo;Resumed&rdquo;, and &ldquo;Alert&rdquo; (off by default).
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(settings.audioCuesEnabled)}
              onChange={(e) => onUpdateSettings({ audioCuesEnabled: e.target.checked })}
              className="w-5 h-5 accent-[var(--cv-accent)] shrink-0"
            />
          </label>
        </div>

        <div className="max-w-xs">
          <div className="flex items-center justify-between text-sm mb-2">
            <label htmlFor="pause-slider" className="font-medium">
              Pause between words
            </label>
            <span className="font-mono-tabular text-[var(--cv-ink-muted)]">
              {settings.wordPauseMs === 0 ? 'None' : `${settings.wordPauseMs}ms`}
            </span>
          </div>
          <select
            id="pause-slider"
            value={settings.wordPauseMs}
            onChange={(e) => onUpdateSettings({ wordPauseMs: Number(e.target.value) })}
            className="cv-surface w-full min-h-[42px] px-2.5 rounded-lg text-sm"
          >
            <option value={0}>Natural flow</option>
            <option value={250}>Short pause (250ms)</option>
            <option value={500}>Clear pause (500ms)</option>
            <option value={900}>Extra slow (900ms)</option>
          </select>
        </div>
      </section>

      {/* 4. Caregiver Profile & Lock */}
      <section className="cv-surface rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Profile & Caregiver Protection</h2>
            <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
              Protect Personalize, Settings, contacts, and ATA Toolkit with a salted caregiver PIN. The Board, Live Voice Chatboard, and Help Call always stay unlocked.
            </p>
          </div>
          {settings.caregiverPinEnabled && onLockCaregiver && (
            <button
              type="button"
              onClick={onLockCaregiver}
              className="cv-btn-secondary min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              Lock Caregiver Now
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="display-name" className="block text-sm font-medium mb-1">
              Communicator name (optional)
            </label>
            <input
              id="display-name"
              type="text"
              maxLength={80}
              value={settings.userDisplayName}
              onChange={(e) => onUpdateSettings({ userDisplayName: e.target.value })}
              placeholder="Used on printable paper boards"
              className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm"
            />
          </div>

          <div>
            <label htmlFor="auto-lock-select" className="block text-sm font-medium mb-1">
              Auto-lock after inactivity
            </label>
            <select
              id="auto-lock-select"
              value={settings.caregiverAutoLockMin ?? 5}
              onChange={(e) =>
                onUpdateSettings({ caregiverAutoLockMin: Number(e.target.value) })
              }
              className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm"
            >
              <option value={1}>1 minute</option>
              <option value={5}>5 minutes (Recommended)</option>
              <option value={15}>15 minutes</option>
              <option value={0}>Manual lock only</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleSavePin} className="pt-4 border-t border-[var(--cv-border)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--cv-accent)]" aria-hidden="true" />
              {settings.caregiverPinEnabled
                ? 'Caregiver PIN lock is active (stored as a secure hash)'
                : 'Enable caregiver PIN lock'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {pinConfigured && (
              <div>
                <label htmlFor="pin-current" className="block text-xs font-medium mb-1">
                  Current PIN
                </label>
                <input
                  id="pin-current"
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  maxLength={8}
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="••••"
                  className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm font-mono-tabular tracking-widest"
                />
              </div>
            )}
            <div>
              <label htmlFor="pin-new" className="block text-xs font-medium mb-1">
                {pinConfigured ? 'New PIN (4–8 digits)' : 'Set PIN (4–8 digits)'}
              </label>
              <input
                id="pin-new"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="••••"
                className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm font-mono-tabular tracking-widest"
              />
            </div>
            <div>
              <label htmlFor="pin-confirm" className="block text-xs font-medium mb-1">
                Confirm PIN
              </label>
              <input
                id="pin-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="••••"
                className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm font-mono-tabular tracking-widest"
              />
            </div>
          </div>

          {pinFeedback && (
            <p
              role={pinFeedback.type === 'error' ? 'alert' : 'status'}
              className={`text-sm font-medium ${
                pinFeedback.type === 'error' ? 'text-[var(--cv-danger)]' : 'text-[var(--cv-accent)]'
              }`}
            >
              {pinFeedback.text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pinSaving}
              className="cv-btn-primary min-h-[44px] px-5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {pinSaving
                ? 'Saving...'
                : pinConfigured
                ? 'Update PIN'
                : 'Save PIN & Turn On Lock'}
            </button>

            {settings.caregiverPinEnabled && !confirmDisableLock && (
              <button
                type="button"
                onClick={() => setConfirmDisableLock(true)}
                className="text-sm font-medium text-[var(--cv-danger)] hover:underline cursor-pointer"
              >
                Turn off caregiver lock
              </button>
            )}

            {settings.caregiverPinEnabled && confirmDisableLock && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDisableLock}
                  className="cv-btn-danger min-h-[40px] px-3.5 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Confirm Turn Off
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDisableLock(false)}
                  className="cv-btn-secondary min-h-[40px] px-3.5 rounded-lg text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </form>
      </section>

      {/* 5. Privacy & Local Data Controls */}
      <section className="cv-surface rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Privacy & Local Data</h2>
          <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
            Clear conversation transcripts on shared devices or erase all locally saved data.
          </p>
        </div>

        {privacyFeedback && (
          <p role="status" className="text-sm font-medium text-[var(--cv-accent)]">
            {privacyFeedback}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {onClearTranscriptHistory &&
            (!confirmClearHistory ? (
              <button
                type="button"
                onClick={() => {
                  setConfirmClearHistory(true);
                  setConfirmClearAll(false);
                }}
                className="cv-btn-secondary min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Clear Voice & Chat History
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">Clear saved transcripts?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearTranscriptHistory();
                    setConfirmClearHistory(false);
                    setPrivacyFeedback('Voice chat and spoken history cleared.');
                  }}
                  className="cv-btn-danger min-h-[40px] px-3.5 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearHistory(false)}
                  className="cv-btn-secondary min-h-[40px] px-3.5 rounded-lg text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ))}

          {onClearAllLocalData &&
            (!confirmClearAll ? (
              <button
                type="button"
                onClick={() => {
                  setConfirmClearAll(true);
                  setConfirmClearHistory(false);
                }}
                className="text-sm font-medium text-[var(--cv-danger)] hover:underline cursor-pointer px-2"
              >
                Erase all local app data
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-[var(--cv-danger)] font-medium">
                  Erase custom cards, contacts, evaluations, and settings?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllLocalData();
                    setConfirmClearAll(false);
                  }}
                  className="cv-btn-danger min-h-[40px] px-3.5 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Erase Everything
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="cv-btn-secondary min-h-[40px] px-3.5 rounded-lg text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ))}
        </div>
      </section>

      {/* 5. Offline Readiness & Install App */}
      <section className="cv-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Offline Readiness</h2>
            <p className="mt-1 text-sm text-[var(--cv-ink-muted)] inline-flex items-center gap-2">
              {isOnline ? (
                <>
                  <Wifi className="w-4 h-4 text-[var(--cv-accent)]" aria-hidden="true" />
                  Connected · Local storage used: <span className="font-mono-tabular">{storageKB} KB</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4" aria-hidden="true" />
                  Offline mode · All core communication features remain active
                </>
              )}
            </p>
          </div>
          <PWAInstallButton />
        </div>
      </section>
    </div>
  );
};
