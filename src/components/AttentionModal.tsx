import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCircle2,
  HeartPulse,
  MessageSquare,
  Phone,
  Plus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AppSettings, EmergencyContact, HelpCallAlertLog } from '../types';
import { speechEngine } from '../utils/audio';
import {
  isValidPhoneInput,
  sanitizePhoneHref,
  sanitizeSmsGroupHref,
  sanitizeSmsHref,
} from '../utils/security';

const MIN_HELP_CALLS = 2;
const COUNTDOWN_SECONDS = 5;
const EMERGENCY_NUMBER = '108';
const EMERGENCY_108_SPEECH = 'Call emergency services (108) now';

interface SuddenSymptomOption {
  id: 'chest-breathing' | 'weakness-fainting';
  titleEn: string;
  titleTe: string;
  descEn: string;
  descTe: string;
}

const SUDDEN_SYMPTOMS: SuddenSymptomOption[] = [
  {
    id: 'chest-breathing',
    titleEn: 'Sudden chest pain or trouble breathing',
    titleTe: 'అకస్మాత్తుగా ఛాతీ నొప్పి లేదా శ్వాస ఇబ్బంది',
    descEn: 'Heart pain, choking, gasping, or severe shortness of breath',
    descTe: 'గుండె నొప్పి, ఊపిరాడకపోవడం లేదా తీవ్రమైన శ్వాస ఇబ్బంది',
  },
  {
    id: 'weakness-fainting',
    titleEn: 'Sudden weakness, fainting, or confusion',
    titleTe: 'అకస్మాత్తుగా బలహీనత, మూర్ఛ లేదా గందరగోళం',
    descEn: 'Face drooping, collapse, seizure, or sudden inability to move/speak',
    descTe: 'ముఖం వాలిపోవడం, స్పృహ తప్పడం, ఫిట్స్ లేదా కదలలేకపోవడం',
  },
];

type AlertStatus = 'countdown' | 'cancelled' | 'alerting' | 'answered' | 'emergency-108';

interface AttentionModalProps {
  settings: AppSettings;
  helpCallLogs: HelpCallAlertLog[];
  onClose: () => void;
  onSpeakEmergency: (text: string) => void;
  onOpenPersonalize: () => void;
  onQuickAddContact?: (contact: EmergencyContact) => void;
  onUpsertHelpCallLog: (log: HelpCallAlertLog) => void;
  cancelSignal?: number;
  onCountdownStateChange?: (active: boolean) => void;
}

export const AttentionModal: React.FC<AttentionModalProps> = ({
  settings,
  helpCallLogs,
  onClose,
  onSpeakEmergency,
  onOpenPersonalize,
  onQuickAddContact,
  onUpsertHelpCallLog,
  cancelSignal,
  onCountdownStateChange,
}) => {
  const isTelugu = settings.appLanguage === 'te';

  const contacts = useMemo<EmergencyContact[]>(() => {
    const list = settings.emergencyContacts || [];
    if (list.length > 0) {
      return list;
    }
    if (settings.emergencyContactName || settings.emergencyContactPhone) {
      return [
        {
          id: 'legacy-primary',
          name: settings.emergencyContactName || 'Caregiver',
          phone: settings.emergencyContactPhone || '',
          isPrimary: true,
        },
      ];
    }
    return [];
  }, [settings.emergencyContacts, settings.emergencyContactName, settings.emergencyContactPhone]);

  // Immediately enter a 5-second cancel countdown when Help Call is opened
  const [alertStatus, setAlertStatus] = useState<AlertStatus>('countdown');
  const [countdownSec, setCountdownSec] = useState<number>(COUNTDOWN_SECONDS);
  const [activeSymptom, setActiveSymptom] = useState<SuddenSymptomOption | null>(null);

  const [activeLogId, setActiveLogId] = useState<string | null>(null);
  const [alertStartedAt, setAlertStartedAt] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [responder, setResponder] = useState<EmergencyContact | null>(null);
  const [answeredAt, setAnsweredAt] = useState<number | null>(null);

  // Quick-add state shown only when fewer than 2 contacts exist and caregiver lock is off
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickRelation, setQuickRelation] = useState('');
  const [quickError, setQuickError] = useState('');

  const speechTimeoutRef = useRef<number | null>(null);

  const clearPendingSpeech = useCallback(() => {
    if (speechTimeoutRef.current !== null) {
      window.clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
  }, []);

  const missingCount = Math.max(0, MIN_HELP_CALLS - contacts.length);
  const displayName = settings.userDisplayName?.trim();
  const baseMessage =
    settings.emergencyMessage?.trim() || 'I need assistance right away. Please come help me.';
  const emergency108Href = useMemo(() => sanitizePhoneHref(EMERGENCY_NUMBER), []);

  const alertSmsBody = useMemo(() => {
    const who = displayName ? `${displayName} needs help` : 'ClearVoice Help Call Alert';
    const symptomNote = activeSymptom ? ` Sudden symptom: ${activeSymptom.titleEn}. ${EMERGENCY_108_SPEECH}.` : '';
    return `${who}: ${baseMessage}${symptomNote} If you pick up first, please reply or call immediately so the other contacts know you are responding.`;
  }, [displayName, baseMessage, activeSymptom]);

  const groupSmsHref = useMemo(
    () => sanitizeSmsGroupHref(contacts.map((c) => c.phone), alertSmsBody),
    [contacts, alertSmsBody]
  );

  const triggerAlertAll = useCallback(() => {
    clearPendingSpeech();
    const now = Date.now();
    const logId = `hc-${now}`;
    setActiveLogId(logId);
    setAlertStatus('alerting');
    setAlertStartedAt(now);
    setResponder(null);
    setAnsweredAt(null);
    setActiveSymptom(null);

    speechEngine.playAttentionChime(true);
    speechTimeoutRef.current = window.setTimeout(() => {
      speechTimeoutRef.current = null;
      onSpeakEmergency(baseMessage);
    }, 280);

    onUpsertHelpCallLog({
      id: logId,
      triggeredAt: now,
      message: baseMessage,
      alertedContacts: contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
      status: 'alerting',
    });
  }, [baseMessage, clearPendingSpeech, contacts, onSpeakEmergency, onUpsertHelpCallLog]);

  const triggerAlertAllRef = useRef(triggerAlertAll);
  triggerAlertAllRef.current = triggerAlertAll;

  // 5-second cancel countdown effect (runs automatically when modal opens or restarted)
  useEffect(() => {
    if (alertStatus !== 'countdown') return;
    if (countdownSec <= 0) {
      triggerAlertAllRef.current();
      return;
    }
    const id = window.setTimeout(() => {
      setCountdownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [alertStatus, countdownSec]);

  // Elapsed timer while waiting for the first contact to pick up
  useEffect(() => {
    if ((alertStatus !== 'alerting' && alertStatus !== 'emergency-108') || !alertStartedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => setElapsedSec(Math.floor((Date.now() - alertStartedAt) / 1000));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [alertStatus, alertStartedAt]);

  // Cleanup any queued speech timeout on unmount
  useEffect(() => {
    return () => {
      clearPendingSpeech();
    };
  }, [clearPendingSpeech]);

  const handleCancelAlert = useCallback(() => {
    clearPendingSpeech();
    speechEngine.stop();

    const now = Date.now();
    if (alertStatus === 'countdown') {
      onUpsertHelpCallLog({
        id: activeLogId || `hc-cancel-${now}`,
        triggeredAt: now,
        message: 'Help Call cancelled during 5-second countdown',
        alertedContacts: contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
        status: 'cancelled',
      });
    } else if (activeLogId && (alertStatus === 'alerting' || alertStatus === 'emergency-108')) {
      onUpsertHelpCallLog({
        id: activeLogId,
        triggeredAt: alertStartedAt || now,
        message: activeSymptom ? `${EMERGENCY_108_SPEECH} (${activeSymptom.titleEn})` : baseMessage,
        alertedContacts: contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
        status: 'cancelled',
      });
    }

    setAlertStatus('cancelled');
    setCountdownSec(COUNTDOWN_SECONDS);
    setActiveLogId(null);
    setAlertStartedAt(null);
    setResponder(null);
    setAnsweredAt(null);
    setActiveSymptom(null);
  }, [
    activeLogId,
    activeSymptom,
    alertStartedAt,
    alertStatus,
    baseMessage,
    clearPendingSpeech,
    contacts,
    onUpsertHelpCallLog,
  ]);

  // Notify parent (including Face Gesture Mode) when the 5-second SOS countdown is active
  useEffect(() => {
    onCountdownStateChange?.(alertStatus === 'countdown');
  }, [alertStatus, onCountdownStateChange]);

  useEffect(() => {
    return () => {
      onCountdownStateChange?.(false);
    };
  }, [onCountdownStateChange]);

  // Allow external face gesture (eyebrows up) to cancel an active SOS countdown
  const lastCancelSignalRef = useRef(cancelSignal ?? 0);
  useEffect(() => {
    if (cancelSignal === undefined || cancelSignal === lastCancelSignalRef.current) return;
    lastCancelSignalRef.current = cancelSignal;
    if (alertStatus === 'countdown') {
      handleCancelAlert();
    }
  }, [cancelSignal, alertStatus, handleCancelAlert]);

  // Allow Escape key to cancel active countdown or close dialog
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (alertStatus === 'countdown') {
        e.preventDefault();
        handleCancelAlert();
      } else {
        clearPendingSpeech();
        speechEngine.stop();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [alertStatus, clearPendingSpeech, handleCancelAlert, onClose]);

  const handleSuddenSymptomAlert = (symptom: SuddenSymptomOption) => {
    clearPendingSpeech();
    const now = Date.now();
    const logId = `hc-108-${now}`;

    setActiveSymptom(symptom);
    setAlertStatus('emergency-108');
    setActiveLogId(logId);
    setAlertStartedAt(now);
    setResponder(null);
    setAnsweredAt(null);

    // Speak immediately inside the click gesture for reliable autoplay support
    onSpeakEmergency(EMERGENCY_108_SPEECH);

    onUpsertHelpCallLog({
      id: logId,
      triggeredAt: now,
      message: `${EMERGENCY_108_SPEECH} — ${symptom.titleEn}`,
      alertedContacts: contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
      status: 'alerting',
    });
  };

  const handleRestartCountdown = () => {
    clearPendingSpeech();
    speechEngine.stop();
    setActiveSymptom(null);
    setActiveLogId(null);
    setAlertStartedAt(null);
    setResponder(null);
    setAnsweredAt(null);
    setCountdownSec(COUNTDOWN_SECONDS);
    setAlertStatus('countdown');
  };

  const handleFirstResponderPickUp = (contact: EmergencyContact) => {
    clearPendingSpeech();
    const now = Date.now();
    setResponder(contact);
    setAnsweredAt(now);
    setAlertStatus('answered');

    const confirmationText = isTelugu
      ? `${contact.name} ముందుగా స్పందించారు. మిగిలిన కాల్స్ అలర్ట్ ఆపబడింది.`
      : `${contact.name} picked up first. Alert stopped for all other contacts.`;
    onSpeakEmergency(confirmationText);

    const logId = activeLogId || `hc-${now}`;
    onUpsertHelpCallLog({
      id: logId,
      triggeredAt: alertStartedAt || now,
      message: activeSymptom ? `${EMERGENCY_108_SPEECH} — ${activeSymptom.titleEn}` : baseMessage,
      alertedContacts: contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
      responderId: contact.id,
      responderName: contact.name,
      responderPhone: contact.phone,
      answeredAt: now,
      status: 'answered',
    });
  };

  const handleCloseModal = () => {
    clearPendingSpeech();
    if (alertStatus === 'countdown') {
      speechEngine.stop();
      const now = Date.now();
      onUpsertHelpCallLog({
        id: `hc-cancel-${now}`,
        triggeredAt: now,
        message: 'Help Call cancelled during 5-second countdown',
        alertedContacts: contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
        status: 'cancelled',
      });
    }
    onClose();
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickAddContact) return;
    const cleanName = quickName.trim();
    const cleanPhone = quickPhone.trim();
    if (!cleanName || !cleanPhone) {
      setQuickError('Enter both a name and a mobile number.');
      return;
    }
    if (!isValidPhoneInput(cleanPhone)) {
      setQuickError('Enter a valid mobile number (digits, spaces, +, -, or parentheses).');
      return;
    }
    setQuickError('');
    onQuickAddContact({
      id: `contact-${Date.now()}`,
      name: cleanName,
      phone: cleanPhone,
      relation: quickRelation.trim() || undefined,
      isPrimary: contacts.length === 0,
    });
    setQuickName('');
    setQuickPhone('');
    setQuickRelation('');
  };

  const otherContacts = responder
    ? contacts.filter((c) => c.id !== responder.id)
    : [];

  const cancelOthersSmsHref =
    responder && otherContacts.length > 0
      ? sanitizeSmsGroupHref(
          otherContacts.map((c) => c.phone),
          `Help Call handled: ${responder.name} (${responder.phone}) picked up first. No action needed now.`
        )
      : '';

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  const countdownProgress = Math.max(0, Math.min(100, (countdownSec / COUNTDOWN_SECONDS) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 cv-animate-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-call-title"
    >
      <div className="cv-surface w-full max-w-2xl max-h-[92vh] overflow-y-auto scrollbar-thin rounded-2xl p-5 sm:p-7 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="help-call-title"
              className={`text-2xl font-bold text-[var(--cv-danger)] ${isTelugu ? 'font-telugu' : ''}`}
            >
              {isTelugu ? 'సహాయం కాల్ అలర్ట్' : 'Help Call Alert'}
            </h2>
            <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
              Starts with a 5-second cancel countdown, then alerts all saved contacts together. For sudden life-threatening symptoms, tap an alert below for 108.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-xl hover:bg-[var(--cv-surface-muted)] cursor-pointer shrink-0"
            aria-label="Close help call dialog"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* 1. Immediate 5-Second Cancel Countdown Banner */}
        {alertStatus === 'countdown' && (
          <section
            role="alert"
            aria-live="assertive"
            className="rounded-2xl p-5 bg-[var(--cv-danger-soft)] border-2 border-[var(--cv-danger-border)] space-y-4"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--cv-danger)]">
                  {isTelugu ? '5-సెకన్ల రద్దు కౌంట్‌డౌన్' : '5-second cancel countdown'}
                </p>
                <p className="text-lg sm:text-xl font-bold mt-1 text-[var(--cv-ink)]">
                  {isTelugu
                    ? `${countdownSec} సెకన్లలో సహాయం కాల్ అలర్ట్ పంపబడుతుంది...`
                    : `Sending Help Call alert in ${countdownSec} second${countdownSec === 1 ? '' : 's'}...`}
                </p>
              </div>
              <div
                aria-label={`${countdownSec} seconds remaining`}
                className="w-16 h-16 rounded-2xl bg-[#A61E22] text-white flex items-center justify-center text-3xl font-extrabold font-mono-tabular shrink-0 shadow-md"
              >
                {countdownSec}
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#A61E22] transition-all duration-1000 ease-linear"
                style={{ width: `${countdownProgress}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCancelAlert}
                className="min-h-[54px] px-5 py-3 rounded-xl font-bold text-base bg-[var(--cv-surface)] text-[var(--cv-ink)] border-2 border-[var(--cv-border-strong)] hover:bg-[var(--cv-surface-muted)] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                {isTelugu ? 'అలర్ట్ రద్దు చేయండి (Cancel)' : 'Cancel Alert'}
              </button>
              <button
                type="button"
                onClick={triggerAlertAll}
                className="min-h-[54px] px-5 py-3 rounded-xl font-semibold text-base text-white bg-[#A61E22] hover:bg-[#8A181C] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Volume2 className="w-5 h-5" aria-hidden="true" />
                {isTelugu ? 'ఇప్పుడే పంపండి' : 'Alert All Now'}
              </button>
            </div>
          </section>
        )}

        {/* Cancelled Confirmation Banner */}
        {alertStatus === 'cancelled' && (
          <section
            role="status"
            className="rounded-xl p-4 bg-[var(--cv-surface-muted)] border border-[var(--cv-border-strong)] flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-base font-bold text-[var(--cv-ink)]">
                {isTelugu ? 'సహాయం కాల్ రద్దు చేయబడింది' : 'Help Call cancelled'}
              </p>
              <p className="text-xs text-[var(--cv-ink-muted)] mt-0.5">
                {isTelugu
                  ? 'ఎటువంటి అలర్ట్ పంపబడలేదు. కావాలంటే మళ్ళీ ప్రారంభించవచ్చు.'
                  : 'No alert was sent. You can safely close this window or start the alert again.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRestartCountdown}
                className="cv-btn-primary min-h-[42px] px-4 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Start Alert Again
              </button>
              <button
                type="button"
                onClick={handleCloseModal}
                className="cv-btn-secondary min-h-[42px] px-4 rounded-xl text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </section>
        )}

        {/* 2. Emergency Services (108) Active Alert Banner — shown immediately when either sudden symptom is tapped */}
        {alertStatus === 'emergency-108' && (
          <section
            role="alert"
            aria-live="assertive"
            className="rounded-2xl p-5 bg-[#A61E22] text-white shadow-lg space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertOctagon className="w-7 h-7 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                {activeSymptom && (
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/85">
                    {isTelugu ? activeSymptom.titleTe : activeSymptom.titleEn}
                  </p>
                )}
                <p className="text-2xl sm:text-3xl font-extrabold leading-tight mt-0.5">
                  Call emergency services (108) now
                </p>
                {isTelugu && (
                  <p className="font-telugu text-base font-semibold mt-1 text-white/95">
                    వెంటనే అత్యవసర సేవలకు (108) కాల్ చేయండి
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={emergency108Href || 'tel:108'}
                className="min-h-[58px] px-5 py-3 rounded-xl font-extrabold text-lg bg-white text-[#A61E22] hover:bg-neutral-100 inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors"
              >
                <Phone className="w-6 h-6" aria-hidden="true" />
                Call 108 Now
              </a>
              <button
                type="button"
                onClick={() => onSpeakEmergency(EMERGENCY_108_SPEECH)}
                className="min-h-[58px] px-5 py-3 rounded-xl font-semibold text-base bg-white/15 hover:bg-white/25 text-white border border-white/40 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Volume2 className="w-5 h-5" aria-hidden="true" />
                Speak 108 Alert Again
              </button>
            </div>
          </section>
        )}

        {/* Two Sudden-Symptom Emergency Alerts (always accessible with one tap) */}
        <section
          aria-label="Sudden symptom emergency alerts"
          className="rounded-2xl p-4 bg-[var(--cv-canvas)] border border-[var(--cv-border-strong)] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--cv-danger)]">
              {isTelugu
                ? 'ఆకస్మిక లక్షణాల అలర్ట్‌లు (108)'
                : 'Sudden-Symptom Alerts (108 Emergency)'}
            </p>
            <a
              href={emergency108Href || 'tel:108'}
              className="text-xs font-bold text-[var(--cv-danger)] underline underline-offset-2 inline-flex items-center gap-1"
            >
              <Phone className="w-3.5 h-3.5" aria-hidden="true" />
              Call 108 Now
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SUDDEN_SYMPTOMS.map((symptom, index) => {
              const isSelected = alertStatus === 'emergency-108' && activeSymptom?.id === symptom.id;
              const Icon = index === 0 ? HeartPulse : AlertOctagon;
              return (
                <button
                  key={symptom.id}
                  type="button"
                  onClick={() => handleSuddenSymptomAlert(symptom)}
                  className={`min-h-[84px] p-4 rounded-xl text-left border-2 transition-colors cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? 'bg-[#A61E22] text-white border-[#A61E22]'
                      : 'bg-[var(--cv-danger-soft)] text-[var(--cv-ink)] border-[var(--cv-danger-border)] hover:border-[#A61E22]'
                  }`}
                >
                  <Icon
                    className={`w-6 h-6 shrink-0 mt-0.5 ${
                      isSelected ? 'text-white' : 'text-[var(--cv-danger)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span
                      className={`block text-sm sm:text-base font-bold leading-snug ${
                        isTelugu ? 'font-telugu' : ''
                      }`}
                    >
                      {isTelugu ? symptom.titleTe : symptom.titleEn}
                    </span>
                    <span
                      className={`block text-xs mt-1 leading-snug ${
                        isSelected ? 'text-white/90' : 'text-[var(--cv-ink-muted)]'
                      } ${isTelugu ? 'font-telugu' : ''}`}
                    >
                      {isTelugu ? symptom.descTe : symptom.descEn}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Urgent Message Banner */}
        {alertStatus !== 'emergency-108' && (
          <div className="rounded-xl p-4 sm:p-5 bg-[var(--cv-surface-muted)] border border-[var(--cv-border)]">
            <p className="text-xs font-semibold text-[var(--cv-ink-muted)] mb-1">
              {isTelugu ? 'సహాయం సందేశం' : 'Help Call message'}
            </p>
            <p className="text-base sm:text-lg font-bold leading-snug text-[var(--cv-ink)]">
              {baseMessage}
            </p>
          </div>
        )}

        {/* Minimum 2 Help Call Contacts Readiness Notice */}
        {missingCount > 0 && (
          <div
            role="status"
            className="rounded-xl p-4 bg-[var(--cv-surface-muted)] border border-[var(--cv-border-strong)] space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">
                    Minimum 2 Help Call contacts needed ({contacts.length} of {MIN_HELP_CALLS} added)
                  </p>
                  <p className="text-xs text-[var(--cv-ink-muted)] mt-0.5">
                    Add {missingCount} more trusted {missingCount === 1 ? 'person' : 'people'} so Help Call can alert both contacts at the same time. You can add more anytime.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleCloseModal();
                  onOpenPersonalize();
                }}
                className="cv-btn-secondary min-h-[40px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Open Contacts
              </button>
            </div>

            {onQuickAddContact && !settings.caregiverPinEnabled && (
              <form onSubmit={handleQuickAdd} className="pt-2 border-t border-[var(--cv-border)] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder={`Help Call ${contacts.length + 1} name`}
                    className="cv-surface min-h-[42px] px-3 rounded-lg text-sm"
                    aria-label="Contact name"
                  />
                  <input
                    type="tel"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    placeholder="Mobile number"
                    className="cv-surface min-h-[42px] px-3 rounded-lg text-sm"
                    aria-label="Mobile number"
                  />
                  <input
                    type="text"
                    value={quickRelation}
                    onChange={(e) => setQuickRelation(e.target.value)}
                    placeholder="Relation (optional)"
                    className="cv-surface min-h-[42px] px-3 rounded-lg text-sm"
                    aria-label="Relationship"
                  />
                </div>
                {quickError && (
                  <p role="alert" className="text-xs text-[var(--cv-danger)]">
                    {quickError}
                  </p>
                )}
                <button
                  type="submit"
                  className="cv-btn-primary min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add Help Call {contacts.length + 1}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Primary Action Row (when not in countdown) */}
        {alertStatus !== 'countdown' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {alertStatus === 'alerting' || alertStatus === 'emergency-108' ? (
              <button
                type="button"
                onClick={handleCancelAlert}
                className="cv-btn-secondary min-h-[54px] px-5 py-3 rounded-xl font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                Stop Alert ({formatTimer(elapsedSec)})
              </button>
            ) : (
              <button
                type="button"
                onClick={triggerAlertAll}
                className="min-h-[54px] px-5 py-3 rounded-xl font-semibold text-white bg-[#A61E22] hover:bg-[#8A181C] inline-flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
              >
                <Volume2 className="w-5 h-5" aria-hidden="true" />
                {contacts.length >= 2
                  ? `Alert All (${contacts.length}) & Speak`
                  : 'Alert & Speak Now'}
              </button>
            )}

            {groupSmsHref && contacts.length >= 2 ? (
              <a
                href={groupSmsHref}
                className="cv-btn-accent-outline min-h-[54px] px-5 py-3 rounded-xl font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
                SMS Both / All ({contacts.length})
              </a>
            ) : (
              <button
                type="button"
                onClick={() => speechEngine.playAttentionChime(false)}
                className="cv-btn-secondary min-h-[54px] px-5 py-3 rounded-xl font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                Gentle Chime
              </button>
            )}
          </div>
        )}

        {/* Answered First Confirmation Banner */}
        {alertStatus === 'answered' && responder && (
          <div
            role="status"
            className="rounded-xl p-4 bg-emerald-500/10 border border-emerald-600/40 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold text-emerald-800 dark:text-emerald-300">
                  {responder.name} picked up first
                </p>
                <p className="text-sm text-[var(--cv-ink)] mt-0.5">
                  Alert connected to <strong className="font-mono-tabular">{responder.phone}</strong>
                  {answeredAt
                    ? ` at ${new Date(answeredAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}`
                    : ''}
                  . All other pending Help Call alerts are stopped.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {sanitizePhoneHref(responder.phone) && (
                <a
                  href={sanitizePhoneHref(responder.phone)}
                  className="cv-btn-primary min-h-[42px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  Call {responder.name}
                </a>
              )}
              {cancelOthersSmsHref && (
                <a
                  href={cancelOthersSmsHref}
                  className="cv-btn-secondary min-h-[42px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  SMS Others: Handled
                </a>
              )}
              <button
                type="button"
                onClick={handleCancelAlert}
                className="text-sm font-medium text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)] px-2 cursor-pointer"
              >
                Reset Alert
              </button>
            </div>
          </div>
        )}

        {/* Saved Help Call Contacts Queue */}
        {contacts.length > 0 && (
          <div className="pt-3 border-t border-[var(--cv-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--cv-ink-muted)] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                Saved Help Call contacts ({contacts.length})
              </p>
              {(alertStatus === 'alerting' || alertStatus === 'emergency-108') && (
                <span className="text-xs font-semibold text-[var(--cv-danger)] font-mono-tabular">
                  Alerting all · Waiting for first pickup ({formatTimer(elapsedSec)})
                </span>
              )}
            </div>

            <ul className="space-y-2.5">
              {contacts.map((contact, idx) => {
                const isWinner = alertStatus === 'answered' && responder?.id === contact.id;
                const isStopped = alertStatus === 'answered' && responder?.id !== contact.id;
                const isAlertingNow = alertStatus === 'alerting' || alertStatus === 'emergency-108';
                const telHref = sanitizePhoneHref(contact.phone);
                const smsHref = sanitizeSmsHref(contact.phone, alertSmsBody);

                return (
                  <li
                    key={contact.id}
                    className={`rounded-xl p-3.5 border transition-colors ${
                      isWinner
                        ? 'bg-emerald-500/10 border-emerald-600/50'
                        : isAlertingNow
                        ? 'bg-[var(--cv-danger-soft)] border-[var(--cv-danger-border)]'
                        : 'bg-[var(--cv-canvas)] border-[var(--cv-border)]'
                    } ${isStopped ? 'opacity-60' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--cv-ink-muted)]">
                          Help Call {idx + 1}
                          {contact.isPrimary ? ' · Primary' : ''}
                          {isAlertingNow && (
                            <span className="ml-2 text-[var(--cv-danger)] animate-pulse">
                              Alerting…
                            </span>
                          )}
                          {isWinner && (
                            <span className="ml-2 text-emerald-700 dark:text-emerald-400">
                              Picked up first
                            </span>
                          )}
                          {isStopped && <span className="ml-2">Alert stopped</span>}
                        </p>
                        <p className="text-base font-bold truncate mt-0.5">
                          {contact.name}
                          {contact.relation ? (
                            <span className="text-sm font-normal text-[var(--cv-ink-muted)]">
                              {' · '}
                              {contact.relation}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-sm font-mono-tabular text-[var(--cv-ink-muted)]">
                          {contact.phone}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {telHref && (
                          <a
                            href={telHref}
                            className="cv-btn-secondary min-h-[42px] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold"
                          >
                            <Phone className="w-4 h-4" aria-hidden="true" />
                            Call
                          </a>
                        )}
                        {smsHref && (
                          <a
                            href={smsHref}
                            className="cv-btn-secondary min-h-[42px] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium"
                          >
                            <MessageSquare className="w-4 h-4" aria-hidden="true" />
                            SMS
                          </a>
                        )}
                        {alertStatus !== 'answered' && (
                          <button
                            type="button"
                            onClick={() => handleFirstResponderPickUp(contact)}
                            className="cv-btn-primary min-h-[42px] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            Picked Up
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Recent Help Call Alert Logs */}
        {helpCallLogs.length > 0 && (
          <div className="pt-3 border-t border-[var(--cv-border)] space-y-2">
            <p className="text-xs font-semibold text-[var(--cv-ink-muted)]">
              Recent Help Call alerts
            </p>
            <ul className="divide-y divide-[var(--cv-border)] max-h-36 overflow-y-auto scrollbar-thin">
              {helpCallLogs.slice(0, 5).map((log) => (
                <li key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="min-w-0">
                    {log.status === 'answered' && log.responderName ? (
                      <>
                        <strong>{log.responderName}</strong> ({log.responderPhone}) picked up first
                      </>
                    ) : log.status === 'cancelled' ? (
                      <span className="text-[var(--cv-ink-muted)]">
                        {log.message.includes('countdown')
                          ? 'Cancelled during 5-second countdown'
                          : `Alert stopped (${log.alertedContacts.length} contacts notified)`}
                      </span>
                    ) : (
                      <span className="text-[var(--cv-danger)] font-medium">
                        {log.message.includes('108')
                          ? '108 Emergency alert triggered'
                          : `Alert sent to ${log.alertedContacts.length} contacts`}
                      </span>
                    )}
                  </span>
                  <span className="font-mono-tabular text-[var(--cv-ink-muted)] shrink-0">
                    {new Date(log.triggeredAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Clear honest platform note */}
        <p className="text-[11px] leading-relaxed text-[var(--cv-ink-muted)] pt-1 border-t border-[var(--cv-border)]">
          Browser apps cannot place carrier phone calls automatically without an external telephony service. Help Call gives you a 5-second cancel countdown before alerting your device contacts, and tapping either sudden-symptom alert immediately shows and speaks <strong>&ldquo;Call emergency services (108) now&rdquo;</strong> with a one-tap <strong>Call 108 Now</strong> button.
        </p>
      </div>
    </div>
  );
};
