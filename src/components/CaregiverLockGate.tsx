import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, Unlock } from 'lucide-react';
import { AppSettings } from '../types';
import {
  clearPinLockout,
  hasConfiguredCaregiverPin,
  hashCaregiverPin,
  isValidPinFormat,
  readPinLockout,
  recordFailedPinAttempt,
  remainingPinAttempts,
  verifyCaregiverPin,
} from '../utils/security';

interface CaregiverLockGateProps {
  areaName: string;
  settings: AppSettings;
  onUnlocked: () => void;
  onSetupPin: (patch: Partial<AppSettings>) => void;
  onBackToBoard: () => void;
}

export const CaregiverLockGate: React.FC<CaregiverLockGateProps> = ({
  areaName,
  settings,
  onUnlocked,
  onSetupPin,
  onBackToBoard,
}) => {
  const isTelugu = settings.appLanguage === 'te';
  const pinConfigured = hasConfiguredCaregiverPin(settings);

  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [lockoutUntil, setLockoutUntil] = useState<number>(() => readPinLockout().lockedUntil);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const lockoutRemainingSec =
    lockoutUntil > nowMs ? Math.ceil((lockoutUntil - nowMs) / 1000) : 0;

  useEffect(() => {
    if (lockoutUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockoutUntil) {
        clearPinLockout();
        setLockoutUntil(0);
        setError('');
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [lockoutUntil]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutRemainingSec > 0) return;

    const clean = pinInput.trim();
    if (!clean) {
      setError(
        isTelugu ? 'దయచేసి మీ కేర్‌గివర్ PIN నమోదు చేయండి.' : 'Please enter your caregiver PIN.'
      );
      return;
    }

    setIsChecking(true);
    setError('');
    try {
      const valid = await verifyCaregiverPin(clean, settings);
      if (valid) {
        clearPinLockout();
        setPinInput('');
        onUnlocked();
        return;
      }
      const next = recordFailedPinAttempt();
      setPinInput('');
      if (next.lockedUntil > Date.now()) {
        setLockoutUntil(next.lockedUntil);
        setNowMs(Date.now());
        setError(
          isTelugu
            ? 'చాలా తప్పు ప్రయత్నాలు. భద్రత కోసం 60 సెకన్ల పాటు లాక్ చేయబడింది.'
            : 'Too many incorrect attempts. Locked for 60 seconds to protect caregiver controls.'
        );
      } else {
        const left = remainingPinAttempts(next);
        setError(
          isTelugu
            ? `తప్పు PIN. మరో ${left} ప్రయత్నాలు మిగిలి ఉన్నాయి.`
            : `Incorrect PIN. ${left} attempt${left === 1 ? '' : 's'} remaining before temporary lockout.`
        );
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleCreatePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    if (!isValidPinFormat(clean)) {
      setError(
        isTelugu ? 'PIN 4 నుండి 8 అంకెల సంఖ్యగా ఉండాలి.' : 'Choose a PIN with 4 to 8 digits.'
      );
      return;
    }
    if (clean !== confirmPinInput.trim()) {
      setError(
        isTelugu ? 'రెండు PINలు సరిపోలడం లేదు.' : 'Both PIN entries must match.'
      );
      return;
    }

    setIsChecking(true);
    setError('');
    try {
      const { hash, salt } = await hashCaregiverPin(clean);
      clearPinLockout();
      onSetupPin({
        caregiverPinEnabled: true,
        caregiverPin: '',
        caregiverPinHash: hash,
        caregiverPinSalt: salt,
      });
      setPinInput('');
      setConfirmPinInput('');
      onUnlocked();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save your PIN on this browser.'
      );
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10 sm:py-14">
      <div className="cv-surface rounded-2xl p-6 sm:p-8 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--cv-accent-soft)] flex items-center justify-center mb-4">
          {pinConfigured ? (
            <Lock className="w-6 h-6 text-[var(--cv-accent)]" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-6 h-6 text-[var(--cv-accent)]" aria-hidden="true" />
          )}
        </div>

        <h1 className={`text-2xl font-bold ${isTelugu ? 'font-telugu' : ''}`}>
          {pinConfigured
            ? isTelugu
              ? 'కేర్‌గివర్ లాక్'
              : 'Caregiver Lock'
            : isTelugu
            ? 'కేర్‌గివర్ PIN సెట్ చేయండి'
            : 'Set Up Caregiver PIN'}
        </h1>

        <p className={`mt-2 text-sm text-[var(--cv-ink-muted)] ${isTelugu ? 'font-telugu' : ''}`}>
          {pinConfigured
            ? isTelugu
              ? `${areaName} తెరవడానికి మీ PIN నమోదు చేయండి. కమ్యూనికేషన్ బోర్డ్ మరియు సహాయం కాల్ ఎల్లప్పుడూ తెరిచి ఉంటాయి.`
              : `Enter your caregiver PIN to open ${areaName}. The communication board, live voice chatboard, and Help Call remain unlocked at all times.`
            : 'Create a 4 to 8 digit PIN to protect editing, settings, contacts, and evaluation records.'}
        </p>

        {pinConfigured ? (
          <form className="mt-6 space-y-4" onSubmit={handleUnlockSubmit}>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              disabled={lockoutRemainingSec > 0 || isChecking}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder={lockoutRemainingSec > 0 ? `Wait ${lockoutRemainingSec}s` : 'Enter PIN'}
              className="cv-surface w-full min-h-[52px] px-4 rounded-xl text-center text-xl tracking-widest font-mono-tabular disabled:opacity-60"
              aria-label="Caregiver PIN"
            />
            {error && (
              <p className="text-sm text-[var(--cv-danger)]" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={lockoutRemainingSec > 0 || isChecking}
              className="cv-btn-primary w-full min-h-[52px] rounded-xl font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Unlock className="w-5 h-5" aria-hidden="true" />
              {lockoutRemainingSec > 0
                ? `Try again in ${lockoutRemainingSec}s`
                : isChecking
                ? 'Checking...'
                : isTelugu
                ? 'అన్‌లాక్ చేయండి'
                : 'Unlock Caregiver Area'}
            </button>
          </form>
        ) : (
          <form className="mt-6 space-y-3 text-left" onSubmit={handleCreatePinSubmit}>
            <div>
              <label htmlFor="setup-pin" className="block text-sm font-medium mb-1">
                New PIN (4–8 digits)
              </label>
              <input
                id="setup-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                className="cv-surface w-full min-h-[48px] px-4 rounded-xl text-center text-lg tracking-widest font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="setup-pin-confirm" className="block text-sm font-medium mb-1">
                Confirm PIN
              </label>
              <input
                id="setup-pin-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={confirmPinInput}
                onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                className="cv-surface w-full min-h-[48px] px-4 rounded-xl text-center text-lg tracking-widest font-mono-tabular"
              />
            </div>
            {error && (
              <p className="text-sm text-[var(--cv-danger)]" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={isChecking}
              className="cv-btn-primary w-full min-h-[52px] rounded-xl font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              {isChecking ? 'Saving...' : 'Save PIN & Unlock'}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={onBackToBoard}
          className="mt-4 text-sm font-medium text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)] cursor-pointer"
        >
          {isTelugu ? 'కమ్యూనికేషన్ బోర్డ్‌కు తిరిగి వెళ్ళండి' : 'Back to Communication Board'}
        </button>
      </div>
    </div>
  );
};
