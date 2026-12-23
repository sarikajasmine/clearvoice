import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ClipboardCheck,
  MessageSquare,
  SlidersHorizontal,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { AttentionModal } from './components/AttentionModal';
import { BoardView } from './components/BoardView';
import { CaregiverLockGate } from './components/CaregiverLockGate';
import { ChatboardView } from './components/ChatboardView';
import { CompletedTaskResult, EvaluationView } from './components/EvaluationView';
import { PersonalizeView } from './components/PersonalizeView';
import { SettingsView } from './components/SettingsView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useVoiceListener } from './hooks/useVoiceListener';
import {
  ActiveTaskTrial,
  AppLanguage,
  AppSettings,
  BackupPayload,
  ChatMessage,
  EvaluationSession,
  FivePChecklist,
  FunctionalScreening,
  HelpCallAlertLog,
  MessageHistoryItem,
  ViewId,
  VocabCard,
  VocabCategory,
} from './types';
import { UI_LABELS, t } from './data/teluguTranslations';
import { speechEngine } from './utils/audio';
import { DEFAULT_CARDS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './data/defaultVocabulary';
import { hashCaregiverPin, isValidPinFormat } from './utils/security';
import {
  clearAllClearVoiceStorage,
  clearTranscriptStorage,
  DEFAULT_FIVE_P,
  DEFAULT_SCREENING,
  loadCards,
  loadCategories,
  loadChatMessages,
  loadEvaluations,
  loadFiveP,
  loadHelpCallLogs,
  loadHistory,
  MAX_HISTORY_ITEMS,
  loadScreening,
  loadSettings,
  saveCards,
  saveCategories,
  saveChatMessages,
  saveEvaluations,
  saveFiveP,
  saveHelpCallLogs,
  saveHistory,
  saveScreening,
  saveSettings,
} from './utils/storage';

const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;

const NAV_ITEMS: { id: ViewId; label: { en: string; te: string }; icon: typeof MessageSquare }[] = [
  { id: 'board', label: UI_LABELS.nav.board, icon: MessageSquare },
  { id: 'personalize', label: UI_LABELS.nav.personalize, icon: Wrench },
  { id: 'settings', label: UI_LABELS.nav.settings, icon: SlidersHorizontal },
  { id: 'evaluation', label: UI_LABELS.nav.evaluation, icon: ClipboardCheck },
];

export default function App() {
  const isOnline = useOnlineStatus();
  const [activeView, setActiveView] = useState<ViewId>('board');
  const [categories, setCategories] = useState<VocabCategory[]>(() => loadCategories());
  const [cards, setCards] = useState<VocabCard[]>(() => loadCards());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState<MessageHistoryItem[]>(() => loadHistory());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => loadChatMessages());
  const [evaluations, setEvaluations] = useState<EvaluationSession[]>(() => loadEvaluations());
  const [helpCallLogs, setHelpCallLogs] = useState<HelpCallAlertLog[]>(() => loadHelpCallLogs());
  const [screening, setScreening] = useState<FunctionalScreening>(() => loadScreening());
  const [fiveP, setFiveP] = useState<FivePChecklist>(() => loadFiveP());
  const [showAttentionModal, setShowAttentionModal] = useState(false);
  const [sosCancelSignal, setSosCancelSignal] = useState(0);
  const [isSosCountdownActive, setIsSosCountdownActive] = useState(false);
  // In-memory only caregiver session state (never stored in localStorage/sessionStorage)
  const [caregiverUnlocked, setCaregiverUnlocked] = useState(() => !loadSettings().caregiverPinEnabled);

  // Always-on Voice Chatboard state
  const [isChatSpeaking, setIsChatSpeaking] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isTranscribingDictation, setIsTranscribingDictation] = useState(false);
  const [dictatedTextEvent, setDictatedTextEvent] = useState<{ id: number; text: string } | null>(null);
  const [teluguLoadingId, setTeluguLoadingId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  // Live timed communication trial shared between Evaluation & Board
  const [activeTrial, setActiveTrial] = useState<ActiveTaskTrial | null>(null);
  const [pendingTaskResult, setPendingTaskResult] = useState<CompletedTaskResult | null>(null);

  // One-time migration: convert any legacy plaintext caregiver PIN into a salted PBKDF2 hash
  useEffect(() => {
    const legacyPin = settings.caregiverPin?.trim();
    if (!legacyPin || settings.caregiverPinHash) return;

    let cancelled = false;
    const migrate = async () => {
      if (isValidPinFormat(legacyPin)) {
        try {
          const { hash, salt } = await hashCaregiverPin(legacyPin);
          if (!cancelled) {
            setSettings((prev) => ({
              ...prev,
              caregiverPin: '',
              caregiverPinHash: hash,
              caregiverPinSalt: salt,
            }));
          }
          return;
        } catch {
          // Fall through to clearing legacy plaintext if crypto unavailable
        }
      }
      if (!cancelled) {
        setSettings((prev) => ({ ...prev, caregiverPin: '' }));
      }
    };
    void migrate();
    return () => {
      cancelled = true;
    };
  }, [settings.caregiverPin, settings.caregiverPinHash]);

  // Auto-lock caregiver screens after inactivity when lock protection is enabled
  useEffect(() => {
    const autoLockMin = settings.caregiverAutoLockMin ?? 5;
    if (!settings.caregiverPinEnabled || !caregiverUnlocked || autoLockMin <= 0) return;

    let timer: number | null = null;
    const resetTimer = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setCaregiverUnlocked(false);
      }, autoLockMin * 60_000);
    };

    resetTimer();
    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [settings.caregiverPinEnabled, caregiverUnlocked, settings.caregiverAutoLockMin]);

  // Safety guard: never allow isChatSpeaking to stay stuck true and mute the microphone forever
  useEffect(() => {
    if (!isChatSpeaking) return;
    const guard = window.setTimeout(() => {
      setIsChatSpeaking(false);
    }, 30_000);
    return () => window.clearTimeout(guard);
  }, [isChatSpeaking]);

  // Sync theme classes (Light / Dark / High Contrast) & reduced motion to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'high-contrast', 'cv-reduced-motion');
    if (settings.themeMode === 'dark') root.classList.add('dark');
    if (settings.themeMode === 'high-contrast') root.classList.add('high-contrast');
    if (settings.reducedMotion) root.classList.add('cv-reduced-motion');
  }, [settings.themeMode, settings.reducedMotion]);

  // Persist locally for full offline availability
  useEffect(() => {
    saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    saveCards(cards);
  }, [cards]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveChatMessages(chatMessages);
  }, [chatMessages]);

  useEffect(() => {
    saveEvaluations(evaluations);
  }, [evaluations]);

  useEffect(() => {
    saveScreening(screening);
  }, [screening]);

  useEffect(() => {
    saveFiveP(fiveP);
  }, [fiveP]);

  useEffect(() => {
    saveHelpCallLogs(helpCallLogs);
  }, [helpCallLogs]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSaveToHistory = useCallback(
    (text: string, teluguMeta?: { teluguText?: string; transliteration?: string }) => {
      const clean = text.trim();
      if (!clean) return;
      setHistory((prev) => {
        if (
          prev[0]?.text === clean &&
          prev[0]?.teluguText === teluguMeta?.teluguText
        ) {
          return prev;
        }
        return [
          {
            id: `h-${Date.now()}`,
            text: clean,
            teluguText: teluguMeta?.teluguText,
            transliteration: teluguMeta?.transliteration,
            timestamp: Date.now(),
          },
          ...prev,
        ].slice(0, MAX_HISTORY_ITEMS);
      });
    },
    []
  );

  const handleQuickSavePhrase = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setCards((prev) => {
      const targetCat = 'phrases';
      const count = prev.filter((c) => c.categoryId === targetCat).length;
      const newCard: VocabCard = {
        id: `saved-${Date.now()}`,
        categoryId: targetCat,
        label: clean.length > 26 ? `${clean.slice(0, 24)}…` : clean,
        spokenText: clean,
        colorRole: 'phrases',
        icon: 'message-circle',
        pinned: true,
        order: count,
      };
      return [...prev, newCard];
    });
  }, []);

  const handleRestoreBackup = useCallback((payload: BackupPayload) => {
    setCategories(payload.categories);
    setCards(payload.cards);
    // Preserve this device's caregiver lock & PIN so imported files cannot weaken protection
    setSettings((prev) => ({
      ...payload.settings,
      caregiverPinEnabled: prev.caregiverPinEnabled,
      caregiverPin: prev.caregiverPin,
      caregiverPinHash: prev.caregiverPinHash,
      caregiverPinSalt: prev.caregiverPinSalt,
      caregiverAutoLockMin: prev.caregiverAutoLockMin,
    }));
  }, []);

  const handleLockCaregiver = useCallback(() => {
    setCaregiverUnlocked(false);
    setActiveView('board');
  }, []);

  const handleClearTranscriptHistory = useCallback(() => {
    clearTranscriptStorage();
    setChatMessages([]);
    setHistory([]);
  }, []);

  const handleClearAllLocalData = useCallback(() => {
    clearAllClearVoiceStorage();
    setCategories(DEFAULT_CATEGORIES);
    setCards(DEFAULT_CARDS);
    setSettings(DEFAULT_SETTINGS);
    setHistory([]);
    setChatMessages([]);
    setEvaluations([]);
    setHelpCallLogs([]);
    setScreening(DEFAULT_SCREENING);
    setFiveP(DEFAULT_FIVE_P);
    setCaregiverUnlocked(true);
    setActiveView('board');
  }, []);

  const speakChatAloud = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      speechEngine.speakText(clean, settings, {
        onStart: () => setIsChatSpeaking(true),
        onEnd: () => setIsChatSpeaking(false),
      });
    },
    [settings]
  );

  const speakChatMessageInTelugu = useCallback(
    async (message: ChatMessage) => {
      setChatError(null);
      setTeluguLoadingId(message.id);
      try {
        const result = await speechEngine.convertToTeluguVoice(
          message.teluguText || message.text,
          settings.teluguVoice
        );
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === message.id
              ? {
                  ...m,
                  teluguText: result.teluguText || m.teluguText,
                  transliteration: result.transliteration || m.transliteration,
                }
              : m
          )
        );
        handleSaveToHistory(message.text, {
          teluguText: result.teluguText,
          transliteration: result.transliteration,
        });
        if (result.audioBase64) {
          speechEngine.playWavBase64(result.audioBase64, settings, {
            onStart: () => setIsChatSpeaking(true),
            onEnd: () => setIsChatSpeaking(false),
            onError: () => {
              setIsChatSpeaking(false);
              setChatError('Could not play Telugu audio on this device.');
            },
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to speak Telugu right now. Check your connection and try again.';
        setChatError(
          !navigator.onLine
            ? 'Internet is needed to speak Telugu audio. English speaker output remains ready.'
            : msg
        );
      } finally {
        setTeluguLoadingId(null);
      }
    },
    [settings, handleSaveToHistory]
  );

  const handleStopChatSpeech = useCallback(() => {
    speechEngine.stop();
    setIsChatSpeaking(false);
  }, []);

  /**
   * Takes either real microphone audio OR typed text, gets the exact user words,
   * outputs the exact same message in the user's chosen language (EN / Telugu / Both),
   * and speaks it aloud through the speakers.
   */
  const processVoiceOrTextRelay = useCallback(
    async (payload: {
      audioBase64?: string;
      mimeType?: string;
      text?: string;
      source: 'voice' | 'typed';
      overrideLanguage?: AppLanguage;
      wasManual?: boolean;
    }) => {
      const targetLanguage: AppLanguage = payload.overrideLanguage || settings.appLanguage || 'bilingual';
      setChatError(null);

      if (!navigator.onLine) {
        if (payload.text) {
          const clean = payload.text.trim();
          const msg: ChatMessage = {
            id: `u-${Date.now()}`,
            sender: 'user',
            text: clean,
            lang: 'en-IN',
            source: 'typed',
            timestamp: Date.now(),
          };
          setChatMessages((prev) => [...prev.slice(-99), msg]);
          speakChatAloud(clean);
        } else {
          setChatError('Internet is needed to transcribe and translate voice. Type below to speak offline.');
        }
        return;
      }

      setIsTranslating(true);
      try {
        const response = await fetch('/api/voice-translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: payload.audioBase64,
            mimeType: payload.mimeType,
            text: payload.text,
            language: targetLanguage,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === 'string'
              ? data.error
              : 'Could not transcribe or translate your voice right now.'
          );
        }

        // Silent clip / background noise — ignore quietly in auto mode, hint gently in manual mode
        if (data.empty || !data.originalText) {
          if (payload.wasManual) {
            setChatError(t(UI_LABELS.chatboard.noSpeechHeard, targetLanguage));
          }
          return;
        }

        const originalText = String(data.originalText).trim();
        const englishText = String(data.englishText || originalText).trim();
        const teluguText = String(data.teluguText || originalText).trim();
        const transliteration = String(data.transliteration || '').trim();
        const now = Date.now();

        const userMsg: ChatMessage = {
          id: `u-${now}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'user',
          text: originalText,
          lang: TELUGU_SCRIPT_RE.test(originalText) ? 'te-IN' : 'en-IN',
          source: payload.source,
          timestamp: now,
        };

        // Output the exact same message in the user's chosen language
        const outputPrimary = targetLanguage === 'te' ? teluguText : englishText;
        const outputTelugu =
          targetLanguage === 'en' ? undefined : teluguText;
        const outputTranslit =
          targetLanguage === 'en' ? undefined : transliteration || undefined;

        const outputMsg: ChatMessage = {
          id: `o-${now + 1}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'assistant',
          text: outputPrimary,
          teluguText: outputTelugu,
          transliteration: outputTranslit,
          lang: targetLanguage === 'te' ? 'te-IN' : 'en-IN',
          source: 'reply',
          timestamp: now + 1,
        };

        setChatMessages((prev) => [...prev.slice(-98), userMsg, outputMsg]);
        handleSaveToHistory(outputPrimary, {
          teluguText: outputTelugu,
          transliteration: outputTranslit,
        });

        // Speak the exact message aloud in the chosen language
        if (targetLanguage === 'te') {
          void speakChatMessageInTelugu(outputMsg);
        } else {
          speakChatAloud(englishText);
        }
      } catch (err) {
        setChatError(
          err instanceof Error
            ? err.message
            : 'Could not process your voice right now. Please try again.'
        );
      } finally {
        setIsTranslating(false);
      }
    },
    [settings.appLanguage, handleSaveToHistory, speakChatAloud, speakChatMessageInTelugu]
  );

  // Explicit Mic-to-Text handler: transcribes voice directly into the chatboard input box
  const handleDictationCaptured = useCallback(
    async (audioBase64: string, mimeType: string) => {
      const targetLanguage: AppLanguage = settings.appLanguage || 'bilingual';
      setChatError(null);
      if (!navigator.onLine) {
        setChatError('Internet is needed to convert microphone speech to text. You can type directly below.');
        return;
      }
      setIsTranscribingDictation(true);
      try {
        const response = await fetch('/api/voice-translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType,
            language: targetLanguage,
            transcribeOnly: true,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === 'string'
              ? data.error
              : 'Could not convert your speech to text right now.'
          );
        }
        const text = typeof data?.originalText === 'string' ? data.originalText.trim() : '';
        if (data?.empty || !text) {
          setChatError(t(UI_LABELS.chatboard.noSpeechHeard, targetLanguage));
          return;
        }
        setDictatedTextEvent({ id: Date.now(), text });
      } catch (err) {
        setChatError(
          err instanceof Error
            ? err.message
            : 'Could not convert your speech to text right now.'
        );
      } finally {
        setIsTranscribingDictation(false);
      }
    },
    [settings.appLanguage]
  );

  // Universal always-on microphone listener + explicit Mic-to-Text dictation
  const voiceListener = useVoiceListener({
    enabled: true,
    paused: isChatSpeaking,
    language: settings.appLanguage,
    onAudioCaptured: (audioBase64, mimeType, wasManual) => {
      void processVoiceOrTextRelay({ audioBase64, mimeType, source: 'voice', wasManual });
    },
    onDictationCaptured: (audioBase64, mimeType) => {
      void handleDictationCaptured(audioBase64, mimeType);
    },
  });

  const handleStartTaskOnBoard = useCallback((prompt: string) => {
    setActiveTrial({ prompt, startedAt: Date.now(), taps: 0 });
    setActiveView('board');
  }, []);

  const handleTrialTap = useCallback(() => {
    setActiveTrial((prev) => (prev ? { ...prev, taps: prev.taps + 1 } : null));
  }, []);

  const handleFinishTrial = useCallback(
    (completed: boolean) => {
      if (!activeTrial) return;
      const durationSec = Number(((Date.now() - activeTrial.startedAt) / 1000).toFixed(1));
      setPendingTaskResult({
        prompt: activeTrial.prompt,
        durationSec,
        taps: activeTrial.taps,
        completed,
      });
      setActiveTrial(null);
      setActiveView('evaluation');
    },
    [activeTrial]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cv-canvas)] text-[var(--cv-ink)]">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 h-14 sm:h-16 bg-[var(--cv-surface)] border-b border-[var(--cv-border)]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('board')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            ClearVoice
          </button>

          {/* Zone 2: 4 concise single-line text nav links (desktop/tablet) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                    active
                      ? 'text-[var(--cv-accent)] border-[var(--cv-accent)] font-semibold'
                      : 'text-[var(--cv-ink-muted)] border-transparent hover:text-[var(--cv-ink)]'
                  } ${settings.appLanguage === 'te' ? 'font-telugu' : ''}`}
                >
                  {t(item.label, settings.appLanguage)}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={() => setShowAttentionModal(true)}
            className={`cv-btn-danger min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              settings.appLanguage === 'te' ? 'font-telugu' : ''
            }`}
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.nav.helpCall, settings.appLanguage)}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10">
        {activeView === 'board' && (
          <div className="space-y-6">
            {/* Always-on Voice Chatboard right on the main screen */}
            <ChatboardView
              messages={chatMessages}
              settings={settings}
              isListening={voiceListener.isListening}
              isSpeechDetected={voiceListener.isSpeechDetected}
              isAudioSuspended={voiceListener.isAudioSuspended}
              isManualDictating={voiceListener.isManualDictating}
              isTranscribingDictation={isTranscribingDictation}
              liveTranscript={voiceListener.liveTranscript}
              dictatedTextEvent={dictatedTextEvent}
              audioLevel={voiceListener.audioLevel}
              isSpeaking={isChatSpeaking}
              isTranslating={isTranslating}
              permissionState={voiceListener.permissionState}
              micError={voiceListener.error}
              onEnableMic={voiceListener.requestPermissionAndStart}
              onFinishSpeechNow={voiceListener.finishCurrentUtterance}
              onToggleManualDictation={voiceListener.toggleManualDictation}
              onCancelManualDictation={voiceListener.cancelManualDictation}
              onChangeLanguage={(lang) => handleUpdateSettings({ appLanguage: lang })}
              onSendMessage={(text) => {
                void processVoiceOrTextRelay({ text, source: 'typed' });
              }}
              onSpeakMessage={(message) => {
                const isTelugu =
                  TELUGU_SCRIPT_RE.test(message.text) || message.lang.startsWith('te');
                if (isTelugu && navigator.onLine) {
                  void speakChatMessageInTelugu(message);
                } else {
                  speakChatAloud(message.text);
                }
              }}
              onSpeakMessageTelugu={speakChatMessageInTelugu}
              onStopSpeaking={handleStopChatSpeech}
              onDeleteMessage={(id) =>
                setChatMessages((prev) => prev.filter((item) => item.id !== id))
              }
              onClearMessages={() => setChatMessages([])}
              teluguLoadingId={teluguLoadingId}
              errorMessage={chatError}
              onDismissError={() => setChatError(null)}
            />

            <BoardView
              categories={categories}
              cards={cards}
              settings={settings}
              history={history}
              onSaveToHistory={handleSaveToHistory}
              onQuickSavePhrase={handleQuickSavePhrase}
              onUpdateSettings={handleUpdateSettings}
              activeTrial={activeTrial}
              onTrialTap={handleTrialTap}
              onFinishTrial={handleFinishTrial}
              onSendToChatboard={(text, overrideLanguage) => {
                void processVoiceOrTextRelay({ text, source: 'typed', overrideLanguage });
              }}
              onStartSOS={() => setShowAttentionModal(true)}
              onCancelSOS={() => setSosCancelSignal((n) => n + 1)}
              isSosCountdownActive={isSosCountdownActive}
            />
          </div>
        )}
        {activeView === 'personalize' &&
          (settings.caregiverPinEnabled && !caregiverUnlocked ? (
            <CaregiverLockGate
              areaName="Personalize"
              settings={settings}
              onUnlocked={() => setCaregiverUnlocked(true)}
              onSetupPin={handleUpdateSettings}
              onBackToBoard={() => setActiveView('board')}
            />
          ) : (
            <PersonalizeView
              categories={categories}
              cards={cards}
              settings={settings}
              onUpdateCategories={setCategories}
              onUpdateCards={setCards}
              onUpdateSettings={handleUpdateSettings}
              onRestoreBackup={handleRestoreBackup}
              onLockCaregiver={handleLockCaregiver}
            />
          ))}
        {activeView === 'settings' &&
          (settings.caregiverPinEnabled && !caregiverUnlocked ? (
            <CaregiverLockGate
              areaName="Settings"
              settings={settings}
              onUnlocked={() => setCaregiverUnlocked(true)}
              onSetupPin={handleUpdateSettings}
              onBackToBoard={() => setActiveView('board')}
            />
          ) : (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onLockCaregiver={handleLockCaregiver}
              onClearTranscriptHistory={handleClearTranscriptHistory}
              onClearAllLocalData={handleClearAllLocalData}
            />
          ))}
        {activeView === 'evaluation' &&
          (settings.caregiverPinEnabled && !caregiverUnlocked ? (
            <CaregiverLockGate
              areaName="ATA Toolkit"
              settings={settings}
              onUnlocked={() => setCaregiverUnlocked(true)}
              onSetupPin={handleUpdateSettings}
              onBackToBoard={() => setActiveView('board')}
            />
          ) : (
            <EvaluationView
              sessions={evaluations}
              settings={settings}
              screening={screening}
              fiveP={fiveP}
              onUpdateScreening={setScreening}
              onUpdateFiveP={setFiveP}
              onApplyRecommendedSettings={handleUpdateSettings}
              pendingTaskResult={pendingTaskResult}
              onClearPendingTask={() => setPendingTaskResult(null)}
              onAddSession={(session) => setEvaluations((prev) => [session, ...prev])}
              onDeleteSession={(id) =>
                setEvaluations((prev) => prev.filter((item) => item.id !== id))
              }
              onStartTaskOnBoard={handleStartTaskOnBoard}
            />
          ))}
      </main>

      {/* Mobile Bottom Tab Navigation (keeps total sticky height <= 15% on typical mobile viewports) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 h-15 bg-[var(--cv-surface)] border-t border-[var(--cv-border)] grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer ${
                active ? 'text-[var(--cv-accent)] font-semibold' : 'text-[var(--cv-ink-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
              <span
                className={`text-[11px] leading-none ${
                  settings.appLanguage === 'te' ? 'font-telugu' : ''
                }`}
              >
                {t(item.label, settings.appLanguage)}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Non-intrusive honest offline notice (appears only when actually offline) */}
      {!isOnline && (
        <div
          role="status"
          className="no-print fixed bottom-20 md:bottom-4 left-4 z-40 rounded-xl px-4 py-2.5 text-sm font-medium bg-[var(--cv-ink)] text-[var(--cv-surface)] shadow-lg inline-flex items-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          Offline — Your board and speech remain ready.
        </div>
      )}

      {showAttentionModal && (
        <AttentionModal
          settings={settings}
          helpCallLogs={helpCallLogs}
          cancelSignal={sosCancelSignal}
          onCountdownStateChange={setIsSosCountdownActive}
          onClose={() => {
            setShowAttentionModal(false);
            setIsSosCountdownActive(false);
          }}
          onSpeakEmergency={(text) => {
            speechEngine.speakText(text, settings);
            handleSaveToHistory(text);
          }}
          onOpenPersonalize={() => setActiveView('personalize')}
          onQuickAddContact={
            settings.caregiverPinEnabled
              ? undefined
              : (newContact) => {
                  setSettings((prev) => {
                    const existing = prev.emergencyContacts || [];
                    const nextList = [...existing, newContact];
                    const primary = nextList.find((c) => c.isPrimary) || nextList[0];
                    return {
                      ...prev,
                      emergencyContacts: nextList,
                      emergencyContactName: primary?.name || '',
                      emergencyContactPhone: primary?.phone || '',
                    };
                  });
                }
          }
          onUpsertHelpCallLog={(log) => {
            setHelpCallLogs((prev) => {
              const exists = prev.some((item) => item.id === log.id);
              if (exists) {
                return prev.map((item) => (item.id === log.id ? log : item));
              }
              return [log, ...prev].slice(0, 25);
            });
          }}
        />
      )}
    </div>
  );
}
