import React from 'react';
import { Volume2, X } from 'lucide-react';

interface LargeDisplayModalProps {
  message: string;
  subtitle?: string;
  isTelugu?: boolean;
  speakLabel?: string;
  onClose: () => void;
  onSpeak: () => void;
  isSpeaking: boolean;
}

export const LargeDisplayModal: React.FC<LargeDisplayModalProps> = ({
  message,
  subtitle,
  isTelugu = false,
  speakLabel,
  onClose,
  onSpeak,
  isSpeaking,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between p-6 sm:p-10 bg-[var(--cv-surface)] text-[var(--cv-ink)] cv-animate-in"
      role="dialog"
      aria-modal="true"
      aria-label="Full screen message card"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-[var(--cv-ink-muted)]">
          Full-screen display card
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cv-btn-secondary inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl text-base font-medium cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
          Close
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center py-8 px-2 gap-4">
        <p
          className={`font-bold text-center text-balance leading-tight tracking-tight break-words max-w-5xl text-[clamp(2.25rem,8vw,5.75rem)] ${
            isTelugu ? 'font-telugu' : 'font-display'
          }`}
        >
          {message || 'No message yet'}
        </p>
        {subtitle && (
          <p className="text-center text-lg sm:text-2xl text-[var(--cv-ink-muted)] max-w-3xl text-balance">
            {subtitle}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={onSpeak}
          disabled={!message.trim()}
          className="cv-btn-primary inline-flex items-center justify-center gap-3 min-h-[60px] px-10 py-3 rounded-2xl text-lg font-semibold cursor-pointer disabled:opacity-40"
        >
          <Volume2 className="w-6 h-6" aria-hidden="true" />
          {isSpeaking ? 'Speaking...' : speakLabel || 'Speak Aloud'}
        </button>
      </div>
    </div>
  );
};
