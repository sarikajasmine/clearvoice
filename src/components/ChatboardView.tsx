import React, { useEffect, useRef, useState } from 'react';
import {
  Languages,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AppLanguage, AppSettings, ChatMessage } from '../types';
import { t, UI_LABELS } from '../data/teluguTranslations';
import type { MicPermissionState } from '../hooks/useVoiceListener';
import { LargeDisplayModal } from './LargeDisplayModal';

const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;

const TARGET_LANGUAGES = [
  { id: 'en', label: 'EN', cls: '' },
  { id: 'te', label: 'తెలుగు', cls: 'font-telugu' },
  { id: 'bilingual', label: 'Both', cls: '' },
] as const;

interface ChatboardViewProps {
  messages: ChatMessage[];
  settings: AppSettings;
  isListening: boolean;
  isSpeechDetected: boolean;
  isAudioSuspended: boolean;
  isManualDictating: boolean;
  isTranscribingDictation: boolean;
  liveTranscript: string;
  dictatedTextEvent: { id: number; text: string } | null;
  audioLevel: number;
  isSpeaking: boolean;
  isTranslating: boolean;
  permissionState: MicPermissionState;
  micError: string | null;
  onEnableMic: () => Promise<void>;
  onFinishSpeechNow: () => void;
  onToggleManualDictation: () => Promise<void>;
  onCancelManualDictation: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onSendMessage: (text: string) => void;
  onSpeakMessage: (message: ChatMessage) => void;
  onSpeakMessageTelugu: (message: ChatMessage) => Promise<void>;
  onStopSpeaking: () => void;
  onDeleteMessage: (id: string) => void;
  onClearMessages: () => void;
  teluguLoadingId: string | null;
  errorMessage: string | null;
  onDismissError: () => void;
}

export const ChatboardView: React.FC<ChatboardViewProps> = ({
  messages,
  settings,
  isListening,
  isSpeechDetected,
  isAudioSuspended,
  isManualDictating,
  isTranscribingDictation,
  liveTranscript,
  dictatedTextEvent,
  audioLevel,
  isSpeaking,
  isTranslating,
  permissionState,
  micError,
  onEnableMic,
  onFinishSpeechNow,
  onToggleManualDictation,
  onCancelManualDictation,
  onChangeLanguage,
  onSendMessage,
  onSpeakMessage,
  onSpeakMessageTelugu,
  onStopSpeaking,
  onDeleteMessage,
  onClearMessages,
  teluguLoadingId,
  errorMessage,
  onDismissError,
}) => {
  const appLanguage: AppLanguage = settings.appLanguage || 'bilingual';
  const teFontClass = appLanguage === 'te' ? 'font-telugu' : '';

  const [draft, setDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [largeMessage, setLargeMessage] = useState<{
    text: string;
    subtitle?: string;
    isTelugu: boolean;
    sourceMessage?: ChatMessage;
  } | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastDictationIdRef = useRef<number>(0);

  // Fill transcribed voice dictation directly into the chatboard text input box
  useEffect(() => {
    if (!dictatedTextEvent || dictatedTextEvent.id === lastDictationIdRef.current) return;
    lastDictationIdRef.current = dictatedTextEvent.id;
    const incoming = dictatedTextEvent.text.trim();
    if (!incoming) return;
    setDraft((prev) => (prev.trim() ? `${prev.trim()} ${incoming}` : incoming));
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [dictatedTextEvent]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({
      behavior: settings.reducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [messages.length, isSpeechDetected, liveTranscript, isTranslating, settings.reducedMotion]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSendMessage(clean);
    setDraft('');
  };

  // Compute 5 crisp bar heights from live audioLevel (0..1)
  const barFactors = [0.55, 0.85, 1.0, 0.85, 0.55];

  return (
    <section
      aria-label="Live Voice Chatboard"
      className="cv-surface rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      {/* Top Row: Title + Live Mic Meter + Chosen Output Language + Clear */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h2 className={`text-lg sm:text-xl font-bold tracking-tight ${teFontClass}`}>
            {t(UI_LABELS.chatboard.title, appLanguage)}
          </h2>

          {permissionState === 'granted' && (
            <span
              aria-live="polite"
              className={`inline-flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                isSpeaking
                  ? 'text-[var(--cv-accent)]'
                  : isSpeechDetected
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : isListening
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[var(--cv-ink-muted)]'
              } ${teFontClass}`}
            >
              {/* Live 5-bar microphone input meter */}
              <span className="inline-flex items-end gap-[2px] h-4 shrink-0" aria-hidden="true">
                {barFactors.map((factor, idx) => {
                  const pct = isSpeaking
                    ? 25
                    : Math.max(20, Math.round(audioLevel * factor * 100));
                  return (
                    <span
                      key={idx}
                      className={`w-[3px] rounded-full transition-[height] duration-75 ${
                        isSpeaking
                          ? 'bg-[var(--cv-accent)]'
                          : isSpeechDetected
                          ? 'bg-emerald-500'
                          : 'bg-emerald-500/75'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  );
                })}
              </span>

              <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {isSpeaking
                ? t(UI_LABELS.chatboard.speakingReply, appLanguage)
                : isTranslating
                ? t(UI_LABELS.chatboard.thinking, appLanguage)
                : isSpeechDetected
                ? t(UI_LABELS.chatboard.hearingSpeech, appLanguage)
                : t(UI_LABELS.chatboard.alwaysListening, appLanguage)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpeechDetected && !isSpeaking && (
            <button
              type="button"
              onClick={onFinishSpeechNow}
              className={`cv-btn-primary min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${teFontClass}`}
            >
              <Send className="w-3 h-3" aria-hidden="true" />
              {t(UI_LABELS.chatboard.sendNow, appLanguage)}
            </button>
          )}

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className={`cv-btn-danger min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${teFontClass}`}
            >
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              {t(UI_LABELS.chatboard.stopSpeaking, appLanguage)}
            </button>
          )}

          {/* Chosen Output Language Switcher */}
          <div
            className="inline-flex items-center p-0.5 rounded-xl bg-[var(--cv-surface-muted)]"
            role="group"
            aria-label="Output language"
          >
            {TARGET_LANGUAGES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={appLanguage === opt.id}
                onClick={() => onChangeLanguage(opt.id)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${opt.cls} ${
                  appLanguage === opt.id
                    ? 'bg-[var(--cv-surface)] text-[var(--cv-accent)] shadow-sm'
                    : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {messages.length > 0 &&
            (!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className={`cv-btn-secondary min-h-[38px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${teFontClass}`}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                {t(UI_LABELS.chatboard.clearChat, appLanguage)}
              </button>
            ) : (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onClearMessages();
                    setConfirmClear(false);
                  }}
                  className={`cv-btn-danger min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${teFontClass}`}
                >
                  {t(UI_LABELS.chatboard.confirmClear, appLanguage)}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className={`cv-btn-secondary min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${teFontClass}`}
                >
                  {t(UI_LABELS.chatboard.cancel, appLanguage)}
                </button>
              </div>
            ))}
        </div>
      </div>

      {/* Permission / Unsupported / Mic Error banners */}
      {permissionState === 'unsupported' && (
        <div className="rounded-xl px-3.5 py-2.5 text-sm bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border border-[var(--cv-border)]">
          {t(UI_LABELS.chatboard.micUnsupported, appLanguage)}
        </div>
      )}

      {(permissionState === 'denied' ||
        (permissionState === 'idle' && !isListening) ||
        micError ||
        (permissionState === 'granted' && isAudioSuspended)) &&
        permissionState !== 'unsupported' && (
          <div
            role="status"
            className="rounded-xl px-3.5 py-2.5 text-sm bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border border-[var(--cv-border)] flex flex-wrap items-center justify-between gap-3"
          >
            <span>
              {micError ||
                (isAudioSuspended
                  ? t(UI_LABELS.chatboard.micSuspended, appLanguage)
                  : t(UI_LABELS.chatboard.micDeniedHint, appLanguage))}
            </span>
            <button
              type="button"
              onClick={() => void onEnableMic()}
              className="cv-btn-primary min-h-[38px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
            >
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              {isAudioSuspended
                ? t(UI_LABELS.chatboard.resumeListening, appLanguage)
                : t(UI_LABELS.chatboard.enableMic, appLanguage)}
            </button>
          </div>
        )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl px-3.5 py-2.5 text-sm bg-[var(--cv-danger-soft)] text-[var(--cv-ink)] border border-[var(--cv-danger)] flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg hover:bg-black/10 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Conversation Thread: Your Exact Talk → Same Message in Chosen Language */}
      <div
        aria-live="polite"
        className="rounded-xl bg-[var(--cv-canvas)] border border-[var(--cv-border)] p-3 sm:p-4 max-h-[260px] min-h-[120px] overflow-y-auto scrollbar-thin space-y-2.5"
      >
        {messages.length === 0 && !isSpeechDetected && !isTranslating ? (
          <div className="py-5 text-center space-y-1">
            <p className={`text-sm sm:text-base font-semibold ${teFontClass}`}>
              {t(UI_LABELS.chatboard.emptyTitle, appLanguage)}
            </p>
            <p className={`text-xs sm:text-sm text-[var(--cv-ink-muted)] max-w-lg mx-auto ${teFontClass}`}>
              {t(UI_LABELS.chatboard.emptyBody, appLanguage)}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.sender === 'user';
            const isTeluguPrimary = TELUGU_SCRIPT_RE.test(msg.text) || msg.lang.startsWith('te');
            const isTranslatingThis = teluguLoadingId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-3.5 py-2.5 border space-y-1.5 ${
                    isUser
                      ? 'bg-[var(--cv-accent-soft)] border-[var(--cv-accent)]/35'
                      : 'bg-[var(--cv-surface)] border-[var(--cv-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--cv-ink-muted)]">
                    <span className={`font-semibold inline-flex items-center gap-1 ${teFontClass}`}>
                      {isUser && msg.source === 'voice' && (
                        <Mic className="w-3 h-3 text-[var(--cv-accent)]" aria-hidden="true" />
                      )}
                      {isUser
                        ? t(UI_LABELS.chatboard.you, appLanguage)
                        : t(UI_LABELS.chatboard.assistant, appLanguage)}
                    </span>
                    <span className="font-mono-tabular whitespace-nowrap">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p
                    className={`text-sm sm:text-base font-medium leading-snug break-words ${
                      isTeluguPrimary ? 'font-telugu' : ''
                    }`}
                  >
                    {msg.text}
                  </p>

                  {msg.teluguText && msg.teluguText !== msg.text && (
                    <div className="pt-1 border-t border-[var(--cv-border)]/70">
                      <p className="font-telugu text-sm font-semibold text-[var(--cv-accent)] break-words">
                        {msg.teluguText}
                      </p>
                      {msg.transliteration && (
                        <p className="text-xs text-[var(--cv-ink-muted)]">{msg.transliteration}</p>
                      )}
                    </div>
                  )}

                  {!isUser && isTeluguPrimary && msg.transliteration && (
                    <p className="text-xs text-[var(--cv-ink-muted)]">{msg.transliteration}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg)}
                      className={`cv-btn-secondary min-h-[32px] px-2.5 py-0.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${teFontClass}`}
                    >
                      <Volume2 className="w-3 h-3" aria-hidden="true" />
                      {t(UI_LABELS.chatboard.speak, appLanguage)}
                    </button>

                    {!isTeluguPrimary && (
                      <button
                        type="button"
                        disabled={isTranslatingThis}
                        onClick={() => void onSpeakMessageTelugu(msg)}
                        className={`cv-btn-secondary min-h-[32px] px-2.5 py-0.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${teFontClass}`}
                      >
                        {isTranslatingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Languages className="w-3 h-3" aria-hidden="true" />
                        )}
                        {t(UI_LABELS.chatboard.telugu, appLanguage)}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setLargeMessage({
                          text: msg.teluguText || msg.text,
                          subtitle:
                            msg.teluguText && msg.teluguText !== msg.text ? msg.text : undefined,
                          isTelugu: isTeluguPrimary || Boolean(msg.teluguText),
                          sourceMessage: msg,
                        })
                      }
                      className={`cv-btn-secondary min-h-[32px] px-2.5 py-0.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${teFontClass}`}
                    >
                      <Maximize2 className="w-3 h-3" aria-hidden="true" />
                      {t(UI_LABELS.chatboard.large, appLanguage)}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteMessage(msg.id)}
                      className="min-h-[32px] min-w-[32px] ml-auto inline-flex items-center justify-center rounded-lg text-[var(--cv-ink-muted)] hover:bg-[var(--cv-surface-muted)] hover:text-[var(--cv-danger)] cursor-pointer"
                      aria-label="Delete message"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Active speech capture bubble (shows live words when available) */}
        {(isSpeechDetected || liveTranscript) && !isManualDictating && (
          <div className="flex flex-col items-end">
            <div className="max-w-[92%] sm:max-w-[82%] rounded-2xl px-3.5 py-2 border border-dashed border-[var(--cv-accent)] bg-[var(--cv-surface)] inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--cv-accent)]">
              <Mic className="w-3.5 h-3.5 animate-pulse shrink-0" aria-hidden="true" />
              <span className={`${teFontClass} break-words`}>
                {liveTranscript || t(UI_LABELS.chatboard.hearingSpeech, appLanguage)}
              </span>
            </div>
          </div>
        )}

        {/* Translating indicator */}
        {isTranslating && (
          <div className="flex flex-col items-start">
            <div className="rounded-2xl px-3.5 py-2.5 border border-[var(--cv-border)] bg-[var(--cv-surface)] inline-flex items-center gap-2 text-xs sm:text-sm text-[var(--cv-ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--cv-accent)]" aria-hidden="true" />
              <span className={teFontClass}>{t(UI_LABELS.chatboard.thinking, appLanguage)}</span>
            </div>
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Type input + explicit Microphone-to-Text dictation button */}
      <form onSubmit={handleSubmit} className="space-y-2">
        {isManualDictating && (
          <div
            role="status"
            className="rounded-xl px-3.5 py-2 text-xs sm:text-sm bg-[var(--cv-accent-soft)] border border-[var(--cv-accent)]/40 flex flex-wrap items-center justify-between gap-2"
          >
            <span className={`inline-flex items-center gap-2 font-medium text-[var(--cv-ink)] ${teFontClass}`}>
              <Mic className="w-4 h-4 text-[var(--cv-danger)] animate-pulse shrink-0" aria-hidden="true" />
              {liveTranscript
                ? liveTranscript
                : t(UI_LABELS.chatboard.hearingSpeech, appLanguage)}
            </span>
            <button
              type="button"
              onClick={onCancelManualDictation}
              className={`text-xs font-medium text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)] cursor-pointer ${teFontClass}`}
            >
              {t(UI_LABELS.chatboard.cancel, appLanguage)}
            </button>
          </div>
        )}

        {isTranscribingDictation && (
          <p
            role="status"
            className={`text-xs sm:text-sm text-[var(--cv-accent)] font-medium inline-flex items-center gap-2 ${teFontClass}`}
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            {t(UI_LABELS.chatboard.transcribingText, appLanguage)}
          </p>
        )}

        <div className="flex items-center gap-2">
          <label htmlFor="chatboard-input" className="sr-only">
            Speak into your microphone or type a message
          </label>
          <input
            ref={inputRef}
            id="chatboard-input"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              isManualDictating
                ? t(UI_LABELS.chatboard.hearingSpeech, appLanguage)
                : t(UI_LABELS.chatboard.placeholder, appLanguage)
            }
            className={`cv-surface flex-1 min-w-0 min-h-[46px] px-4 rounded-xl text-sm sm:text-base focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--cv-focus)] ${teFontClass}`}
          />

          {permissionState !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void onToggleManualDictation()}
              disabled={isTranscribingDictation}
              aria-pressed={isManualDictating}
              aria-label={
                isManualDictating
                  ? t(UI_LABELS.chatboard.stopDictating, appLanguage)
                  : t(UI_LABELS.chatboard.dictateToText, appLanguage)
              }
              title={
                isManualDictating
                  ? t(UI_LABELS.chatboard.stopDictating, appLanguage)
                  : t(UI_LABELS.chatboard.dictateToText, appLanguage)
              }
              className={`min-h-[46px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${teFontClass} ${
                isManualDictating ? 'cv-btn-danger' : 'cv-btn-secondary'
              }`}
            >
              {isTranscribingDictation ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : isManualDictating ? (
                <MicOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Mic className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isManualDictating
                  ? t(UI_LABELS.chatboard.stopDictating, appLanguage)
                  : t(UI_LABELS.chatboard.dictateToText, appLanguage)}
              </span>
            </button>
          )}

          <button
            type="submit"
            disabled={!draft.trim() || isTranslating}
            className={`cv-btn-primary min-h-[46px] px-5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${teFontClass}`}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {t(UI_LABELS.chatboard.send, appLanguage)}
          </button>
        </div>
      </form>

      {largeMessage && (
        <LargeDisplayModal
          message={largeMessage.text}
          subtitle={largeMessage.subtitle}
          isTelugu={largeMessage.isTelugu}
          speakLabel={
            largeMessage.isTelugu ? UI_LABELS.board.speakTelugu.te : 'Speak Aloud'
          }
          isSpeaking={isSpeaking}
          onSpeak={() => {
            if (largeMessage.sourceMessage) {
              if (largeMessage.isTelugu) {
                void onSpeakMessageTelugu(largeMessage.sourceMessage);
              } else {
                onSpeakMessage(largeMessage.sourceMessage);
              }
            }
          }}
          onClose={() => setLargeMessage(null)}
        />
      )}
    </section>
  );
};
