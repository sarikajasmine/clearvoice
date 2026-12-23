import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  Camera,
  Check,
  Delete,
  History,
  Keyboard,
  Languages,
  LayoutGrid,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ActiveTaskTrial,
  AppLanguage,
  AppSettings,
  MessageHistoryItem,
  VocabCard,
  VocabCategory,
} from '../types';
import {
  getCardText,
  getCategoryLabel,
  t,
  UI_LABELS,
} from '../data/teluguTranslations';
import { speechEngine, type TeluguVoiceResult } from '../utils/audio';
import { MAX_HISTORY_ITEMS } from '../utils/storage';
import { AccessibleTile } from './AccessibleTile';
import { BodyMapPanel } from './BodyMapPanel';
import { FaceGestureMode } from './FaceGestureMode';
import { LargeDisplayModal } from './LargeDisplayModal';
import { SymbolIcon } from './SymbolIcon';

interface BoardViewProps {
  categories: VocabCategory[];
  cards: VocabCard[];
  settings: AppSettings;
  history: MessageHistoryItem[];
  onSaveToHistory: (
    text: string,
    teluguMeta?: { teluguText?: string; transliteration?: string }
  ) => void;
  onQuickSavePhrase: (text: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  activeTrial: ActiveTaskTrial | null;
  onTrialTap: () => void;
  onFinishTrial: (completed: boolean) => void;
  onSendToChatboard?: (text: string, overrideLanguage?: AppLanguage) => void;
  onStartSOS?: () => void;
  onCancelSOS?: () => void;
  isSosCountdownActive?: boolean;
}

export const BoardView: React.FC<BoardViewProps> = ({
  categories,
  cards,
  settings,
  history,
  onSaveToHistory,
  onQuickSavePhrase,
  onUpdateSettings,
  activeTrial,
  onTrialTap,
  onFinishTrial,
  onSendToChatboard,
  onStartSOS,
  onCancelSOS,
  isSosCountdownActive = false,
}) => {
  const appLanguage: AppLanguage = settings.appLanguage || 'bilingual';
  const teFontClass = appLanguage === 'te' ? 'font-telugu' : '';

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    sortedCategories[0]?.id || 'phrases'
  );
  const [inputMode, setInputMode] = useState<'symbols' | 'type' | 'body' | 'face'>('symbols');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [messageTiles, setMessageTiles] = useState<VocabCard[]>([]);
  const [typedText, setTypedText] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number | null>(null);
  const [showLargeModal, setShowLargeModal] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [scanIndex, setScanIndex] = useState<number>(0);
  const [trialElapsedSec, setTrialElapsedSec] = useState(0);
  const [teluguLoading, setTeluguLoading] = useState(false);
  const [teluguError, setTeluguError] = useState<string | null>(null);
  const [teluguResult, setTeluguResult] = useState<(TeluguVoiceResult & { sourceText: string }) | null>(null);
  const [largeDisplayTarget, setLargeDisplayTarget] = useState<'primary' | 'telugu'>('primary');
  const [sentToChatFeedback, setSentToChatFeedback] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Keep selected category valid if deleted in Personalize
  useEffect(() => {
    if (!sortedCategories.some((c) => c.id === selectedCategoryId) && sortedCategories[0]) {
      setSelectedCategoryId(sortedCategories[0].id);
    }
  }, [sortedCategories, selectedCategoryId]);

  // Live timer when a WHO usability evaluation trial is active
  useEffect(() => {
    if (!activeTrial) {
      setTrialElapsedSec(0);
      return;
    }
    const tick = () => {
      setTrialElapsedSec(Math.max(0, Math.round((Date.now() - activeTrial.startedAt) / 100) / 10));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [activeTrial]);

  const visibleCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const active = cards.filter((c) => !c.hidden);
    if (q) {
      return active
        .filter((c) => {
          const te = getCardText(c, 'te');
          return (
            c.label.toLowerCase().includes(q) ||
            c.spokenText.toLowerCase().includes(q) ||
            te.primary.toLowerCase().includes(q) ||
            (te.spokenTe || '').toLowerCase().includes(q)
          );
        })
        .sort((a, b) => a.order - b.order);
    }
    return active
      .filter((c) => c.categoryId === selectedCategoryId)
      .sort((a, b) => a.order - b.order);
  }, [cards, searchQuery, selectedCategoryId]);

  // Reset scan cursor when category or cards change
  useEffect(() => {
    setScanIndex(0);
  }, [selectedCategoryId, searchQuery, visibleCards.length]);

  const fullMessageText = useMemo(() => {
    if (inputMode === 'type' || inputMode === 'body') return typedText.trim();
    return messageTiles.map((t) => t.spokenText.trim()).filter(Boolean).join(' ');
  }, [inputMode, typedText, messageTiles]);

  const fullMessageTeluguText = useMemo(() => {
    if (inputMode === 'type' || inputMode === 'body') {
      return teluguResult?.sourceText === typedText.trim()
        ? teluguResult.teluguText
        : typedText.trim();
    }
    return messageTiles
      .map((tile) => getCardText(tile, 'te').spokenTe || tile.spokenText)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' ');
  }, [inputMode, typedText, messageTiles, teluguResult]);

  // Offline vocabulary prediction chips when typing
  const typingSuggestions = useMemo(() => {
    if (inputMode !== 'type') return [];
    const tokens = typedText.split(/\s+/);
    const lastWord = (tokens[tokens.length - 1] || '').toLowerCase();
    const active = cards.filter((c) => !c.hidden);
    if (!lastWord) {
      return active.filter((c) => c.pinned || c.categoryId === 'phrases').slice(0, 6);
    }
    return active
      .filter((c) => {
        const te = getCardText(c, 'te');
        return (
          c.label.toLowerCase().includes(lastWord) ||
          c.spokenText.toLowerCase().includes(lastWord) ||
          te.primary.toLowerCase().includes(lastWord)
        );
      })
      .slice(0, 6);
  }, [inputMode, typedText, cards]);

  const sendTypedToChatboard = useCallback(
    (overrideText?: string, overrideLanguage?: AppLanguage) => {
      const clean = (overrideText ?? typedText).trim();
      if (!clean || !onSendToChatboard) return false;
      onSendToChatboard(clean, overrideLanguage);
      if (overrideText === undefined) {
        setTypedText('');
      }
      setSentToChatFeedback(true);
      window.setTimeout(() => setSentToChatFeedback(false), 2000);
      return true;
    },
    [typedText, onSendToChatboard]
  );

  const speakCurrentMessage = useCallback(() => {
    if (inputMode === 'type') {
      const clean = typedText.trim();
      if (!clean) return;
      if (sendTypedToChatboard(undefined, appLanguage)) {
        return;
      }
      onSaveToHistory(clean);
      const words = settings.wordPauseMs > 0 ? clean.split(/\s+/).filter(Boolean) : [clean];
      speechEngine.speakSegments(words, settings, {
        onStart: () => {
          setIsSpeaking(true);
          setIsPaused(false);
        },
        onSegmentStart: (idx) => setActiveSegmentIndex(idx),
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveSegmentIndex(null);
        },
      });
      return;
    }

    if (messageTiles.length === 0) return;
    const segments = messageTiles.map((t) => t.spokenText);
    const joined = segments.join(' ').trim();
    if (joined) onSaveToHistory(joined);
    speechEngine.speakSegments(segments, settings, {
      onStart: () => {
        setIsSpeaking(true);
        setIsPaused(false);
      },
      onSegmentStart: (idx) => setActiveSegmentIndex(idx),
      onEnd: () => {
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveSegmentIndex(null);
      },
    });
  }, [inputMode, typedText, messageTiles, settings, onSaveToHistory, sendTypedToChatboard, appLanguage]);

  const handleStopSpeech = () => {
    speechEngine.stop();
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveSegmentIndex(null);
  };

  const handleTogglePauseSpeech = () => {
    if (isPaused) {
      speechEngine.resume();
      setIsPaused(false);
    } else {
      speechEngine.pause();
      setIsPaused(true);
    }
  };

  const handleTileActivate = useCallback(
    (card: VocabCard) => {
      if (activeTrial) onTrialTap();
      setMessageTiles((prev) => [...prev, card]);

      if (card.isEmergency) {
        speechEngine.playAttentionChime(true);
        window.setTimeout(() => {
          speechEngine.speakText(card.spokenText, settings, {
            onStart: () => {
              setIsSpeaking(true);
              setIsPaused(false);
            },
            onEnd: () => {
              setIsSpeaking(false);
              setIsPaused(false);
            },
          });
        }, 250);
        onSaveToHistory(card.spokenText);
        return;
      }

      if (settings.autoSpeakMode === 'word' || settings.autoSpeakMode === 'both') {
        const textToSpeak =
          appLanguage === 'te' ? getCardText(card, 'te').spokenTe || card.spokenText : card.spokenText;
        speechEngine.speakText(textToSpeak, settings, {
          onStart: () => {
            setIsSpeaking(true);
            setIsPaused(false);
          },
          onEnd: () => {
            setIsSpeaking(false);
            setIsPaused(false);
          },
        });
      }
    },
    [activeTrial, onTrialTap, settings, onSaveToHistory, appLanguage]
  );

  // Manual 2-switch scanning keyboard controls
  useEffect(() => {
    if (settings.scanMode !== 'manual' || inputMode !== 'symbols' || showLargeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space' || e.code === 'ArrowRight') {
        e.preventDefault();
        setScanIndex((prev) => {
          const next = visibleCards.length ? (prev + 1) % visibleCards.length : 0;
          if (settings.scanAudioCue) speechEngine.playScanCue();
          return next;
        });
      } else if (e.code === 'Enter') {
        e.preventDefault();
        const card = visibleCards[scanIndex];
        if (card) handleTileActivate(card);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.scanMode, settings.scanAudioCue, inputMode, visibleCards, scanIndex, handleTileActivate, showLargeModal]);

  const handleSavePhrase = () => {
    if (!fullMessageText) return;
    onQuickSavePhrase(fullMessageText);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const playTeluguAudio = useCallback(
    (result: TeluguVoiceResult) => {
      if (!result.audioBase64) return;
      speechEngine.playWavBase64(result.audioBase64, settings, {
        onStart: () => {
          setIsSpeaking(true);
          setIsPaused(false);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
        },
        onError: () => {
          setIsSpeaking(false);
          setIsPaused(false);
          setTeluguError('Could not play Telugu audio on this device.');
        },
      });
    },
    [settings]
  );

  const handleSpeakTelugu = useCallback(
    async (overrideText?: string) => {
      const source = (overrideText ?? fullMessageText).trim();
      if (!source || teluguLoading) return;

      if (inputMode === 'type' && onSendToChatboard) {
        onSendToChatboard(source, 'te');
        if (overrideText === undefined) {
          setTypedText('');
        }
        setSentToChatFeedback(true);
        window.setTimeout(() => setSentToChatFeedback(false), 2000);
        return;
      }

      setTeluguError(null);
      setTeluguLoading(true);
      speechEngine.stop();
      setIsSpeaking(false);
      setIsPaused(false);

      try {
        const result = await speechEngine.convertToTeluguVoice(source, settings.teluguVoice);
        setTeluguResult({ ...result, sourceText: source });
        onSaveToHistory(source, {
          teluguText: result.teluguText,
          transliteration: result.transliteration,
        });
        playTeluguAudio(result);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to convert to Telugu voice. Check your connection and try again.';
        setTeluguError(
          !navigator.onLine
            ? 'Internet is needed to convert new text into Telugu voice. Your offline English voice remains ready.'
            : msg
        );
      } finally {
        setTeluguLoading(false);
      }
    },
    [fullMessageText, teluguLoading, settings.teluguVoice, onSaveToHistory, playTeluguAudio, inputMode, onSendToChatboard]
  );

  const handleReplayHistoryItem = (item: MessageHistoryItem) => {
    setShowHistory(false);
    if (item.teluguText) {
      if (inputMode === 'type') setTypedText(item.text);
      void handleSpeakTelugu(item.text);
      return;
    }
    speechEngine.speakText(item.text, settings, {
      onStart: () => {
        setIsSpeaking(true);
        setIsPaused(false);
      },
      onEnd: () => {
        setIsSpeaking(false);
        setIsPaused(false);
      },
    });
  };

  const applySuggestion = (card: VocabCard) => {
    const hasTrailingSpace = typedText === '' || typedText.endsWith(' ');
    if (hasTrailingSpace) {
      setTypedText((prev) => `${prev}${card.spokenText} `);
    } else {
      const parts = typedText.split(/\s+/);
      parts.pop();
      setTypedText([...parts, card.spokenText].join(' ') + ' ');
    }
    textareaRef.current?.focus();
    if (activeTrial) onTrialTap();
  };

  const gridClass =
    settings.gridDensity === 'xl'
      ? 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4'
      : settings.gridDensity === 'lg'
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5'
      : settings.gridDensity === 'md'
      ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3'
      : 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2.5';

  const tileMinHeight =
    settings.gridDensity === 'xl'
      ? 'min-h-[144px] sm:min-h-[164px]'
      : settings.gridDensity === 'lg'
      ? 'min-h-[120px] sm:min-h-[136px]'
      : settings.gridDensity === 'md'
      ? 'min-h-[104px] sm:min-h-[116px]'
      : 'min-h-[92px] sm:min-h-[102px]';

  const speechRateLabel = `${settings.speechRate.toFixed(1)}×`;

  return (
    <div className="space-y-5">
      {/* Active Usability Evaluation Task Bar */}
      {activeTrial && (
        <div className="cv-surface rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-[var(--cv-accent)]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--cv-accent)]">
              Timed evaluation task
            </p>
            <p className="text-base sm:text-lg font-semibold mt-0.5">{activeTrial.prompt}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-mono-tabular text-sm text-[var(--cv-ink-muted)]">
              {trialElapsedSec.toFixed(1)}s · {activeTrial.taps} taps
            </span>
            <button
              type="button"
              onClick={() => onFinishTrial(true)}
              className="cv-btn-primary min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-2"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              Finish Task
            </button>
          </div>
        </div>
      )}

      {/* Message Strip (hidden in Face Gesture Mode for distraction-free camera & scan cards) */}
      {inputMode !== 'face' && (
      <section aria-label="Message builder" className="cv-surface rounded-2xl p-4 sm:p-5">
        {inputMode === 'symbols' ? (
          <div
            className="min-h-[68px] sm:min-h-[76px] flex flex-wrap items-center gap-2 pb-4 border-b border-[var(--cv-border)]"
            aria-live="polite"
          >
            {messageTiles.length === 0 ? (
              <p className={`text-base sm:text-lg text-[var(--cv-ink-muted)] px-1 ${teFontClass}`}>
                {t(UI_LABELS.board.placeholderTiles, appLanguage)}
              </p>
            ) : (
              messageTiles.map((tile, idx) => {
                const isActive = activeSegmentIndex === idx && isSpeaking;
                const tileText = getCardText(tile, appLanguage);
                return (
                  <button
                    key={`${tile.id}-${idx}`}
                    type="button"
                    onClick={() =>
                      setMessageTiles((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className={`inline-flex items-center gap-2 min-h-[46px] px-3.5 py-2 rounded-xl font-medium text-base cursor-pointer transition-colors border ${
                      isActive
                        ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                        : 'bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border-[var(--cv-border)] hover:border-[var(--cv-border-strong)]'
                    }`}
                    title="Tap to remove"
                    aria-label={`Remove ${tileText.primary}`}
                  >
                    {settings.cardVisualStyle !== 'text-only' && (
                      <SymbolIcon name={tile.icon} className="w-5 h-5 shrink-0" />
                    )}
                    <span className={teFontClass}>
                      {appLanguage === 'te' ? tileText.primary : tile.spokenText}
                    </span>
                    <X className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="pb-4 border-b border-[var(--cv-border)]">
            <label htmlFor="type-to-speak-input" className="sr-only">
              Type your message to speak aloud
            </label>
            <textarea
              ref={textareaRef}
              id="type-to-speak-input"
              rows={2}
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendTypedToChatboard();
                }
              }}
              placeholder={t(UI_LABELS.board.placeholderType, appLanguage)}
              className={`w-full resize-none bg-transparent text-xl sm:text-2xl font-medium leading-snug placeholder:text-[var(--cv-ink-muted)]/70 focus:outline-none min-h-[76px] ${teFontClass}`}
            />
            {sentToChatFeedback && (
              <p
                role="status"
                className={`mt-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--cv-accent)] ${teFontClass}`}
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                {t(UI_LABELS.chatboard.sentToChatboard, appLanguage)}
              </p>
            )}
            {typingSuggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {typingSuggestions.map((s) => {
                  const sText = getCardText(s, appLanguage);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => applySuggestion(s)}
                      className={`cv-btn-secondary min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${teFontClass}`}
                    >
                      {sText.primary}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Playback & Message Action Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {!isSpeaking ? (
              appLanguage === 'te' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleSpeakTelugu()}
                    disabled={!fullMessageText || teluguLoading}
                    className="cv-btn-primary font-telugu min-h-[50px] px-6 py-2.5 rounded-xl font-semibold text-base inline-flex items-center gap-2.5 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Translate and speak message aloud in Telugu"
                  >
                    {teluguLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        అనువదిస్తోంది…
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-5 h-5" aria-hidden="true" />
                        {UI_LABELS.board.speak.te}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={speakCurrentMessage}
                    disabled={!fullMessageText || teluguLoading}
                    className="cv-btn-secondary min-h-[50px] px-4 py-2.5 rounded-xl font-semibold text-sm sm:text-base inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    EN
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={speakCurrentMessage}
                    disabled={!fullMessageText || teluguLoading}
                    className="cv-btn-primary min-h-[50px] px-6 py-2.5 rounded-xl font-semibold text-base inline-flex items-center gap-2.5 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                    {t(UI_LABELS.board.speak, appLanguage)}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSpeakTelugu()}
                    disabled={!fullMessageText || teluguLoading}
                    className="cv-btn-accent-outline min-h-[50px] px-5 py-2.5 rounded-xl font-semibold text-sm sm:text-base inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Translate English message and speak aloud in Telugu"
                  >
                    {teluguLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Translating…
                      </>
                    ) : (
                      <>
                        <Languages className="w-4 h-4" aria-hidden="true" />
                        {t(UI_LABELS.board.speakTelugu, appLanguage)}
                      </>
                    )}
                  </button>
                </>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTogglePauseSpeech}
                  className="cv-btn-primary min-h-[50px] px-5 py-2.5 rounded-xl font-semibold text-base inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-5 h-5" aria-hidden="true" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-5 h-5" aria-hidden="true" />
                      Pause
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStopSpeech}
                  className="cv-btn-danger min-h-[50px] px-4 py-2.5 rounded-xl font-semibold text-base inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                  Stop
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setLargeDisplayTarget(appLanguage === 'te' ? 'telugu' : 'primary');
                setShowLargeModal(true);
              }}
              disabled={!fullMessageText}
              className={`cv-btn-secondary min-h-[50px] px-4 py-2.5 rounded-xl text-sm sm:text-base font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-40 ${teFontClass}`}
            >
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
              {t(UI_LABELS.board.showLarge, appLanguage)}
            </button>

            {inputMode === 'type' && onSendToChatboard && (
              <button
                type="button"
                onClick={() => sendTypedToChatboard()}
                disabled={!typedText.trim()}
                className={`cv-btn-secondary min-h-[50px] px-4 py-2.5 rounded-xl text-sm sm:text-base font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${teFontClass}`}
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {t(UI_LABELS.chatboard.sendToChatboard, appLanguage)}
              </button>
            )}

            <button
              type="button"
              onClick={handleSavePhrase}
              disabled={!fullMessageText}
              className={`cv-btn-secondary min-h-[50px] px-4 py-2.5 rounded-xl text-sm sm:text-base font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-40 ${teFontClass}`}
            >
              {savedFeedback ? (
                <>
                  <Check className="w-4 h-4 text-[var(--cv-accent)]" aria-hidden="true" />
                  {t(UI_LABELS.board.saved, appLanguage)}
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  {t(UI_LABELS.board.savePhrase, appLanguage)}
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Pacing Controls directly on the strip */}
            <div
              className="hidden sm:flex items-center gap-1 pr-2 mr-1 border-r border-[var(--cv-border)]"
              role="group"
              aria-label="Speech speed"
            >
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    speechRate: Math.max(0.5, Number((settings.speechRate - 0.1).toFixed(1))),
                  })
                }
                className="min-h-[40px] min-w-[36px] rounded-lg hover:bg-[var(--cv-surface-muted)] font-semibold text-base cursor-pointer"
                aria-label="Slower speech"
              >
                −
              </button>
              <span
                className="font-mono-tabular text-xs text-[var(--cv-ink-muted)] px-1 min-w-[38px] text-center"
                title="Current speech pacing"
              >
                {speechRateLabel}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    speechRate: Math.min(1.8, Number((settings.speechRate + 0.1).toFixed(1))),
                  })
                }
                className="min-h-[40px] min-w-[36px] rounded-lg hover:bg-[var(--cv-surface-muted)] font-semibold text-base cursor-pointer"
                aria-label="Faster speech"
              >
                +
              </button>
            </div>

            {inputMode === 'symbols' && (
              <button
                type="button"
                onClick={() => setMessageTiles((prev) => prev.slice(0, -1))}
                disabled={messageTiles.length === 0}
                className="cv-btn-secondary min-h-[48px] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap cursor-pointer disabled:opacity-40"
                aria-label="Remove last word"
              >
                <Delete className="w-4 h-4" aria-hidden="true" />
                <span className={`hidden md:inline ${teFontClass}`}>
                  {t(UI_LABELS.board.undo, appLanguage)}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (inputMode === 'type') setTypedText('');
                else setMessageTiles([]);
                setTeluguResult(null);
                setTeluguError(null);
                handleStopSpeech();
              }}
              disabled={!fullMessageText && messageTiles.length === 0 && !teluguResult}
              className="cv-btn-secondary min-h-[48px] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap cursor-pointer disabled:opacity-40"
              aria-label="Clear message"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span className={`hidden md:inline ${teFontClass}`}>
                {t(UI_LABELS.board.clear, appLanguage)}
              </span>
            </button>
          </div>
        </div>

        {/* Telugu Translation & Voice Output */}
        {(teluguResult || teluguError) && (
          <div
            className="mt-4 pt-4 border-t border-[var(--cv-border)] cv-animate-in"
            aria-live="polite"
          >
            {teluguError && (
              <div className="flex items-start justify-between gap-3 text-sm text-[var(--cv-danger)]">
                <p>{teluguError}</p>
                <button
                  type="button"
                  onClick={() => setTeluguError(null)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer shrink-0"
                  aria-label="Dismiss message"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {teluguResult && !teluguError && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs text-[var(--cv-ink-muted)]">
                    Telugu voice · {teluguResult.voice}
                  </p>
                  <p className="font-telugu text-xl sm:text-2xl font-semibold leading-snug break-words">
                    {teluguResult.teluguText}
                  </p>
                  {teluguResult.transliteration && (
                    <p className="text-sm text-[var(--cv-ink-muted)]">
                      {teluguResult.transliteration}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => playTeluguAudio(teluguResult)}
                    disabled={!teluguResult.audioBase64}
                    className="cv-btn-primary min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-40"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    Replay Telugu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLargeDisplayTarget('telugu');
                      setShowLargeModal(true);
                    }}
                    className="cv-btn-secondary min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    Show Telugu
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeluguResult(null)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl hover:bg-[var(--cv-surface-muted)] cursor-pointer"
                    aria-label="Hide Telugu translation"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Workspace Toolbar: Symbols vs Type, Language Switcher, Search, History */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[var(--cv-surface-muted)]"
          role="tablist"
          aria-label="Communication input mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'symbols'}
            onClick={() => setInputMode('symbols')}
            className={`min-h-[42px] px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${teFontClass} ${
              inputMode === 'symbols'
                ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm'
                : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.board.symbols, appLanguage)}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'type'}
            onClick={() => {
              setInputMode('type');
              window.setTimeout(() => textareaRef.current?.focus(), 60);
            }}
            className={`min-h-[42px] px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${teFontClass} ${
              inputMode === 'type'
                ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm'
                : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
            }`}
          >
            <Keyboard className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.board.typeToSpeak, appLanguage)}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'body'}
            onClick={() => setInputMode('body')}
            className={`min-h-[42px] px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${teFontClass} ${
              inputMode === 'body'
                ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm'
                : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
            }`}
          >
            <Activity className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.board.bodyMap, appLanguage)}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'face'}
            onClick={() => {
              handleStopSpeech();
              setInputMode('face');
            }}
            className={`min-h-[42px] px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${teFontClass} ${
              inputMode === 'face'
                ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm'
                : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
            }`}
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.board.faceMode, appLanguage)}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Language Switcher */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[var(--cv-surface-muted)]"
            role="group"
            aria-label="Display language"
          >
            {(
              [
                { id: 'en', label: 'EN', cls: '' },
                { id: 'te', label: 'తెలుగు', cls: 'font-telugu' },
                { id: 'bilingual', label: 'Both', cls: '' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={appLanguage === opt.id}
                onClick={() => onUpdateSettings({ appLanguage: opt.id })}
                className={`min-h-[38px] px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${opt.cls} ${
                  appLanguage === opt.id
                    ? 'bg-[var(--cv-surface)] text-[var(--cv-accent)] shadow-sm'
                    : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {inputMode === 'symbols' && (
            <button
              type="button"
              onClick={() => {
                setSearchOpen((o) => !o);
                if (searchOpen) setSearchQuery('');
              }}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${teFontClass} ${
                searchOpen ? 'cv-btn-primary' : 'cv-btn-secondary'
              }`}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              {t(UI_LABELS.board.search, appLanguage)}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHistory((h) => !h)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${teFontClass} ${
              showHistory ? 'cv-btn-primary' : 'cv-btn-secondary'
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.board.history, appLanguage)}
            {history.length > 0 ? ` (${history.length})` : ''}
          </button>
        </div>
      </div>

      {/* Collapsible Recent Messages Drawer */}
      {showHistory && (
        <section className="cv-surface rounded-2xl p-4 sm:p-5 cv-animate-in" aria-label="Recent spoken messages">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-base font-semibold">
              Recent messages
              {history.length > 0 ? ` (${history.length}/${MAX_HISTORY_ITEMS})` : ''}
            </h2>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer"
              aria-label="Close recent messages"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-[var(--cv-ink-muted)]">
              Messages you speak will appear here for quick one-tap replay (up to {MAX_HISTORY_ITEMS}).
            </p>
          ) : (
            <div className="divide-y divide-[var(--cv-border)] max-h-60 overflow-y-auto scrollbar-thin">
              {history.slice(0, MAX_HISTORY_ITEMS).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleReplayHistoryItem(item)}
                  className="w-full py-3 px-2 flex items-center justify-between gap-4 text-left hover:bg-[var(--cv-surface-muted)] rounded-lg transition-colors cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="block text-base font-medium truncate">{item.text}</span>
                    {item.teluguText && (
                      <span className="block font-telugu text-sm text-[var(--cv-accent)] truncate">
                        {item.teluguText}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-[var(--cv-ink-muted)] font-mono-tabular whitespace-nowrap shrink-0">
                    {new Date(item.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Search Bar */}
      {searchOpen && inputMode === 'symbols' && (
        <div className="relative">
          <Search
            className="w-5 h-5 text-[var(--cv-ink-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search words or phrases across all categories..."
            autoFocus
            className="cv-surface w-full min-h-[52px] pl-12 pr-12 rounded-xl text-base focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--cv-focus)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Category Tabs + Symbol Grid */}
      {inputMode === 'symbols' && (
        <>
          {!searchQuery && (
            <nav
              aria-label="Vocabulary categories"
              className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin"
            >
              {sortedCategories.map((cat) => {
                const isSelected = cat.id === selectedCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`min-h-[46px] px-4 py-2 rounded-xl text-sm sm:text-base font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${teFontClass} ${
                      isSelected ? 'cv-btn-primary' : 'cv-btn-secondary'
                    }`}
                  >
                    <SymbolIcon name={cat.icon} className="w-4 h-4 shrink-0" />
                    {getCategoryLabel(cat, appLanguage)}
                  </button>
                );
              })}
            </nav>
          )}

          {visibleCards.length === 0 ? (
            <div className="cv-surface rounded-2xl p-10 text-center">
              <p className={`text-lg font-medium ${teFontClass}`}>
                {t(UI_LABELS.board.noCards, appLanguage)}
              </p>
              <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
                Try another search term, or add new vocabulary in Personalize.
              </p>
            </div>
          ) : (
            <div className={`grid ${gridClass}`} role="region" aria-label="Communication symbols">
              {visibleCards.map((card, idx) => (
                <AccessibleTile
                  key={card.id}
                  card={card}
                  themeMode={settings.themeMode}
                  textScale={settings.textScale}
                  cardVisualStyle={settings.cardVisualStyle}
                  appLanguage={appLanguage}
                  dwellMs={settings.dwellMs}
                  tapDelayMs={settings.tapDelayMs}
                  isScanned={settings.scanMode === 'manual' && idx === scanIndex}
                  minHeightClass={tileMinHeight}
                  onActivate={handleTileActivate}
                />
              ))}
            </div>
          )}

          {/* Switch Scan Control Bar (visible only when manual 2-switch scanning is enabled) */}
          {settings.scanMode === 'manual' && visibleCards.length > 0 && (
            <div className="cv-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-[var(--cv-ink-muted)]">
                <strong className="text-[var(--cv-ink)]">Manual 2-switch scan</strong>
                {' · '}
                Press Space to advance · Enter to select
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScanIndex((prev) => (prev + 1) % visibleCards.length);
                    if (settings.scanAudioCue) speechEngine.playScanCue();
                  }}
                  className="cv-btn-secondary min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
                >
                  Next Tile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const card = visibleCards[scanIndex];
                    if (card) handleTileActivate(card);
                  }}
                  className="cv-btn-primary min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
                >
                  Select Tile
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Quick Phrase Shortcuts inside Type mode for fast hybrid communication */}
      {inputMode === 'type' && (
        <section aria-label="Pinned quick phrases">
          <h2 className="text-sm font-medium text-[var(--cv-ink-muted)] mb-3">
            Quick phrases
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cards
              .filter((c) => !c.hidden && (c.pinned || c.categoryId === 'phrases'))
              .slice(0, 6)
              .map((phrase) => {
                const pText = getCardText(phrase, appLanguage);
                return (
                  <button
                    key={phrase.id}
                    type="button"
                    onClick={() => {
                      if (activeTrial) onTrialTap();
                      if (onSendToChatboard) {
                        sendTypedToChatboard(phrase.spokenText);
                        return;
                      }
                      setTypedText(phrase.spokenText);
                      if (appLanguage === 'te') {
                        void handleSpeakTelugu(phrase.spokenText);
                      } else {
                        speechEngine.speakText(phrase.spokenText, settings, {
                          onStart: () => {
                            setIsSpeaking(true);
                            setIsPaused(false);
                          },
                          onEnd: () => {
                            setIsSpeaking(false);
                            setIsPaused(false);
                          },
                        });
                        onSaveToHistory(phrase.spokenText);
                      }
                    }}
                    className="cv-btn-secondary min-h-[56px] px-4 py-3 rounded-xl text-left flex items-center gap-3 cursor-pointer"
                  >
                    <SymbolIcon name={phrase.icon} className="w-5 h-5 shrink-0 text-[var(--cv-accent)]" />
                    <span className="min-w-0">
                      <span className={`block text-base font-medium truncate ${teFontClass}`}>
                        {pText.primary}
                      </span>
                      {pText.secondary && (
                        <span className="block font-telugu text-xs text-[var(--cv-ink-muted)] truncate">
                          {pText.secondary}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Interactive Pain & Body Map Mode */}
      {inputMode === 'body' && (
        <BodyMapPanel
          appLanguage={appLanguage}
          teluguLoading={teluguLoading}
          onUseMessage={(text) => setTypedText(text)}
          onSpeakEnglish={(text) => {
            onSaveToHistory(text);
            speechEngine.speakText(text, settings, {
              onStart: () => {
                setIsSpeaking(true);
                setIsPaused(false);
              },
              onEnd: () => {
                setIsSpeaking(false);
                setIsPaused(false);
              },
            });
          }}
          onSpeakTelugu={(text) => {
            void handleSpeakTelugu(text);
          }}
          onShowLarge={(text) => {
            setTypedText(text);
            setLargeDisplayTarget(appLanguage === 'te' ? 'telugu' : 'primary');
            setShowLargeModal(true);
          }}
        />
      )}

      {/* Face Gesture Mode (on-device MediaPipe tracking + bilingual auto-scan) */}
      {inputMode === 'face' && (
        <FaceGestureMode
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onStartSOS={() => onStartSOS?.()}
          onCancelSOS={() => onCancelSOS?.()}
          isSosCountdownActive={isSosCountdownActive}
          onSaveToHistory={onSaveToHistory}
        />
      )}

      {showLargeModal && (
        <LargeDisplayModal
          message={
            largeDisplayTarget === 'telugu'
              ? teluguResult?.teluguText || fullMessageTeluguText
              : fullMessageText
          }
          subtitle={
            largeDisplayTarget === 'telugu'
              ? [teluguResult?.transliteration, teluguResult?.sourceText || fullMessageText]
                  .filter(Boolean)
                  .join(' · ')
              : appLanguage === 'bilingual' && fullMessageTeluguText && fullMessageTeluguText !== fullMessageText
              ? fullMessageTeluguText
              : undefined
          }
          isTelugu={largeDisplayTarget === 'telugu'}
          speakLabel={
            largeDisplayTarget === 'telugu'
              ? UI_LABELS.board.speakTelugu.te
              : 'Speak Aloud'
          }
          isSpeaking={isSpeaking}
          onSpeak={() => {
            if (largeDisplayTarget === 'telugu') {
              if (teluguResult && teluguResult.sourceText === fullMessageText) {
                playTeluguAudio(teluguResult);
              } else {
                void handleSpeakTelugu(fullMessageText);
              }
            } else {
              speakCurrentMessage();
            }
          }}
          onClose={() => setShowLargeModal(false)}
        />
      )}
    </div>
  );
};
