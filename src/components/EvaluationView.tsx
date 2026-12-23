import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileJson,
  Play,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { EVALUATION_TASK_PROMPTS } from '../data/defaultVocabulary';
import {
  AppSettings,
  DifficultyLevel,
  EvaluationRatings,
  EvaluationSession,
  FivePChecklist,
  FunctionalScreening,
  ParticipationScores,
} from '../types';
import { exportATAReportJSON, exportEvaluationsCSV } from '../utils/storage';
import { PentagonChart, type PentagonDatum } from './PentagonChart';

export interface CompletedTaskResult {
  prompt: string;
  durationSec: number;
  taps: number;
  completed: boolean;
}

interface EvaluationViewProps {
  sessions: EvaluationSession[];
  settings: AppSettings;
  screening: FunctionalScreening;
  fiveP: FivePChecklist;
  onUpdateScreening: (next: FunctionalScreening) => void;
  onUpdateFiveP: (next: FivePChecklist) => void;
  onApplyRecommendedSettings: (patch: Partial<AppSettings>) => void;
  pendingTaskResult: CompletedTaskResult | null;
  onClearPendingTask: () => void;
  onAddSession: (session: EvaluationSession) => void;
  onDeleteSession: (id: string) => void;
  onStartTaskOnBoard: (prompt: string) => void;
}

type ToolkitTab = 'screening' | 'impact' | 'fivep' | 'insights';

const DIFFICULTY_OPTIONS: { id: DifficultyLevel; label: string }[] = [
  { id: 'none', label: 'No difficulty' },
  { id: 'some', label: 'Some difficulty' },
  { id: 'lot', label: 'A lot of difficulty' },
  { id: 'cannot', label: 'Cannot do at all' },
];

const SCREENING_DOMAINS: {
  key: 'seeing' | 'hearing' | 'communicating' | 'cognition' | 'fineMotor';
  label: string;
  question: string;
}[] = [
  {
    key: 'seeing',
    label: 'Seeing',
    question: 'Difficulty seeing text or symbols, even with glasses?',
  },
  {
    key: 'hearing',
    label: 'Hearing',
    question: 'Difficulty hearing spoken voice output?',
  },
  {
    key: 'communicating',
    label: 'Communicating',
    question: 'Difficulty speaking or being understood by others?',
  },
  {
    key: 'cognition',
    label: 'Understanding & memory',
    question: 'Difficulty remembering or learning new layouts?',
  },
  {
    key: 'fineMotor',
    label: 'Hand & finger control',
    question: 'Difficulty tapping small buttons accurately or holding steady?',
  },
];

const BARRIER_OPTIONS = [
  'Cost or affordability',
  'Limited internet connectivity',
  'Lack of training or awareness',
  'Language availability',
  'Device charging or durability',
  'Social comfort or stigma',
];

const RATING_FIELDS: {
  key: keyof EvaluationRatings;
  label: string;
  description: string;
}[] = [
  {
    key: 'findingWords',
    label: 'Finding words & symbols',
    description: 'How easily could the user locate the right word or phrase?',
  },
  {
    key: 'motorComfort',
    label: 'Touch & interaction comfort',
    description: 'Were tile size, spacing, and input timing comfortable?',
  },
  {
    key: 'speechClarity',
    label: 'Speech clarity & pacing',
    description: 'Was the spoken output clear and paced well for listeners?',
  },
  {
    key: 'independence',
    label: 'Independent communication',
    description: 'How independently did the user express everyday needs?',
  },
  {
    key: 'caregiverEase',
    label: 'Ease of customization',
    description: 'How simple was it to add words or adapt settings?',
  },
];

const PARTICIPATION_DOMAINS: { key: keyof ParticipationScores; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'healthcare', label: 'Clinic' },
  { key: 'schoolWork', label: 'School/Work' },
  { key: 'community', label: 'Community' },
  { key: 'safety', label: 'Safety' },
];

const FIVE_P_SECTIONS: {
  key: 'people' | 'products' | 'provision' | 'personnel' | 'policy';
  title: string;
  items: [string, string, string];
}[] = [
  {
    key: 'people',
    title: 'People',
    items: [
      'User helped choose core vocabulary and preferred voice',
      'Preferred language (English, Telugu, or bilingual) is set up',
      'Family or close partners understand how to wait and listen',
    ],
  },
  {
    key: 'products',
    title: 'Products',
    items: [
      'App is installed for offline use on the user device',
      'Low-tech printable paper backup card has been printed',
      'Protective case or reliable daily charging plan is in place',
    ],
  },
  {
    key: 'provision',
    title: 'Provision',
    items: [
      'Board vocabulary backup file (JSON) has been exported',
      'Emergency contact and alert message are configured',
      'Follow-up usability review date is agreed',
    ],
  },
  {
    key: 'personnel',
    title: 'Personnel',
    items: [
      'Primary caregiver or support person is assigned',
      'Support person practiced editing or adding a custom word',
      'Referral contact for speech or disability support is noted',
    ],
  },
  {
    key: 'policy',
    title: 'Policy',
    items: [
      'User consents to storing evaluation notes locally on device',
      'Shared privacy rules understood by caregivers or clinic staff',
      'Local rights or low-cost assistive support options reviewed',
    ],
  },
];

const SCALE_LABELS = ['Very hard', 'Hard', 'Neutral', 'Easy', 'Very easy'];

function buildRecommendation(screening: FunctionalScreening): {
  patch: Partial<AppSettings>;
  reasons: string[];
} {
  const patch: Partial<AppSettings> = {
    appLanguage: screening.preferredLanguage,
  };
  const reasons: string[] = [];

  if (screening.seeing === 'lot' || screening.seeing === 'cannot') {
    patch.themeMode = 'high-contrast';
    patch.gridDensity = 'xl';
    patch.textScale = 'xlarge';
    reasons.push('High contrast theme, extra-large buttons, and largest text for low vision.');
  } else if (screening.seeing === 'some') {
    patch.gridDensity = 'lg';
    patch.textScale = 'xlarge';
    reasons.push('Large grid with extra-large labels for comfortable visual scanning.');
  }

  if (screening.fineMotor === 'cannot') {
    patch.scanMode = 'manual';
    patch.gridDensity = 'xl';
    patch.tapDelayMs = 600;
    reasons.push('2-switch manual scan with extra-large tiles to reduce precise tapping demands.');
  } else if (screening.fineMotor === 'lot') {
    patch.dwellMs = 1000;
    patch.tapDelayMs = 600;
    patch.gridDensity = 'xl';
    reasons.push('1.0s dwell activation and 600ms double-tap guard to prevent accidental hits.');
  } else if (screening.fineMotor === 'some') {
    patch.tapDelayMs = 300;
    patch.gridDensity = patch.gridDensity || 'lg';
    reasons.push('300ms double-tap guard for steadier selection.');
  }

  if (screening.cognition === 'lot' || screening.cognition === 'cannot') {
    patch.cardVisualStyle = 'symbol-prominent';
    patch.speechRate = 0.7;
    patch.wordPauseMs = 500;
    reasons.push('Prominent symbols with slower 0.7× pacing and clear pauses between words.');
  } else if (screening.cognition === 'some') {
    patch.cardVisualStyle = 'symbol-text';
    patch.speechRate = 0.8;
    patch.wordPauseMs = 250;
    reasons.push('Balanced symbols + text with calm 0.8× pacing and short pauses.');
  }

  if (screening.hearing === 'some' || screening.hearing === 'lot' || screening.hearing === 'cannot') {
    patch.speechVolume = 1.0;
    patch.textScale = 'xlarge';
    reasons.push('Maximum speech volume paired with extra-large visual text display.');
  }

  if (reasons.length === 0) {
    patch.themeMode = 'light';
    patch.gridDensity = 'lg';
    patch.textScale = 'large';
    patch.cardVisualStyle = 'symbol-text';
    patch.dwellMs = 0;
    patch.tapDelayMs = 0;
    patch.scanMode = 'off';
    patch.speechRate = 0.9;
    patch.wordPauseMs = 0;
    reasons.push('Balanced direct-touch setup with large buttons and clear 0.9× speech pacing.');
  }

  return { patch, reasons };
}

export const EvaluationView: React.FC<EvaluationViewProps> = ({
  sessions,
  settings,
  screening,
  fiveP,
  onUpdateScreening,
  onUpdateFiveP,
  onApplyRecommendedSettings,
  pendingTaskResult,
  onClearPendingTask,
  onAddSession,
  onDeleteSession,
  onStartTaskOnBoard,
}) => {
  const [activeTab, setActiveTab] = useState<ToolkitTab>(
    pendingTaskResult ? 'impact' : 'screening'
  );
  const [appliedNotice, setAppliedNotice] = useState(false);

  // Impact & trial form state
  const [selectedPrompt, setSelectedPrompt] = useState(EVALUATION_TASK_PROMPTS[0]);
  const [participantCode, setParticipantCode] = useState('');
  const [sessionType, setSessionType] =
    useState<EvaluationSession['sessionType']>('first-trial');
  const [needStatus, setNeedStatus] =
    useState<NonNullable<EvaluationSession['needStatus']>>('met');
  const [ratings, setRatings] = useState<EvaluationRatings>({
    findingWords: 4,
    motorComfort: 4,
    speechClarity: 4,
    independence: 4,
    caregiverEase: 4,
  });
  const [baselinePart, setBaselinePart] = useState<ParticipationScores>({
    home: 2,
    healthcare: 1,
    schoolWork: 2,
    community: 1,
    safety: 2,
  });
  const [currentPart, setCurrentPart] = useState<ParticipationScores>({
    home: 4,
    healthcare: 4,
    schoolWork: 3,
    community: 3,
    safety: 4,
  });
  const [workedWell, setWorkedWell] = useState('');
  const [needsImprovement, setNeedsImprovement] = useState('');
  const [adjustmentsPlanned, setAdjustmentsPlanned] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const recommendation = useMemo(() => buildRecommendation(screening), [screening]);

  const currentInteractionSummary = useMemo(() => {
    const parts: string[] = [];
    if (settings.scanMode === 'manual') parts.push('2-switch manual scan');
    else parts.push('Direct touch / pointer');
    if (settings.dwellMs > 0) parts.push(`dwell ${(settings.dwellMs / 1000).toFixed(1)}s`);
    if (settings.tapDelayMs > 0) parts.push(`delay ${settings.tapDelayMs}ms`);
    return parts.join(', ');
  }, [settings]);

  const fivePData: PentagonDatum[] = useMemo(
    () =>
      FIVE_P_SECTIONS.map((sec) => ({
        label: sec.title,
        value: fiveP[sec.key].filter(Boolean).length,
      })),
    [fiveP]
  );

  const totalFivePChecked = useMemo(
    () => fivePData.reduce((acc, d) => acc + d.value, 0),
    [fivePData]
  );

  const insights = useMemo(() => {
    if (sessions.length === 0) return null;

    const rSum: EvaluationRatings = {
      findingWords: 0,
      motorComfort: 0,
      speechClarity: 0,
      independence: 0,
      caregiverEase: 0,
    };
    let metCount = 0;
    let partialCount = 0;
    let unmetCount = 0;
    let taskDurationTotal = 0;
    let taskTapTotal = 0;
    let taskCount = 0;

    const basePartSum: ParticipationScores = {
      home: 0,
      healthcare: 0,
      schoolWork: 0,
      community: 0,
      safety: 0,
    };
    const currPartSum: ParticipationScores = {
      home: 0,
      healthcare: 0,
      schoolWork: 0,
      community: 0,
      safety: 0,
    };
    let partCount = 0;

    sessions.forEach((s) => {
      rSum.findingWords += s.ratings.findingWords;
      rSum.motorComfort += s.ratings.motorComfort;
      rSum.speechClarity += s.ratings.speechClarity;
      rSum.independence += s.ratings.independence;
      rSum.caregiverEase += s.ratings.caregiverEase;

      if (s.needStatus === 'met') metCount += 1;
      else if (s.needStatus === 'partially-met') partialCount += 1;
      else if (s.needStatus === 'unmet') unmetCount += 1;

      if (s.taskDurationSec !== undefined) {
        taskDurationTotal += s.taskDurationSec;
        taskTapTotal += s.taskTaps ?? 0;
        taskCount += 1;
      }

      if (s.baselineParticipation && s.currentParticipation) {
        partCount += 1;
        PARTICIPATION_DOMAINS.forEach((d) => {
          basePartSum[d.key] += s.baselineParticipation![d.key];
          currPartSum[d.key] += s.currentParticipation![d.key];
        });
      }
    });

    const n = sessions.length;
    const avgRatings: EvaluationRatings = {
      findingWords: Number((rSum.findingWords / n).toFixed(1)),
      motorComfort: Number((rSum.motorComfort / n).toFixed(1)),
      speechClarity: Number((rSum.speechClarity / n).toFixed(1)),
      independence: Number((rSum.independence / n).toFixed(1)),
      caregiverEase: Number((rSum.caregiverEase / n).toFixed(1)),
    };

    const participationChart: PentagonDatum[] | null =
      partCount > 0
        ? PARTICIPATION_DOMAINS.map((d) => ({
            label: d.label,
            value: Number((currPartSum[d.key] / partCount).toFixed(1)),
            secondaryValue: Number((basePartSum[d.key] / partCount).toFixed(1)),
          }))
        : null;

    return {
      avgRatings,
      metCount,
      partialCount,
      unmetCount,
      avgTaskSec: taskCount > 0 ? Number((taskDurationTotal / taskCount).toFixed(1)) : null,
      avgTaskTaps: taskCount > 0 ? Number((taskTapTotal / taskCount).toFixed(1)) : null,
      taskCount,
      participationChart,
      partCount,
    };
  }, [sessions]);

  const toggleBarrier = (barrier: string) => {
    const exists = screening.barriers.includes(barrier);
    onUpdateScreening({
      ...screening,
      barriers: exists
        ? screening.barriers.filter((b) => b !== barrier)
        : [...screening.barriers, barrier],
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleToggleFiveP = (
    key: 'people' | 'products' | 'provision' | 'personnel' | 'policy',
    idx: 0 | 1 | 2
  ) => {
    const nextTuple = [...fiveP[key]] as [boolean, boolean, boolean];
    nextTuple[idx] = !nextTuple[idx];
    onUpdateFiveP({
      ...fiveP,
      [key]: nextTuple,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleSubmitSession = (e: React.FormEvent) => {
    e.preventDefault();
    const session: EvaluationSession = {
      id: `eval-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      participantCode: participantCode.trim() || `User ${sessions.length + 1}`,
      sessionType,
      interactionMethod: currentInteractionSummary,
      needStatus,
      ratings: { ...ratings },
      baselineParticipation: { ...baselinePart },
      currentParticipation: { ...currentPart },
      taskPrompt: pendingTaskResult?.prompt,
      taskDurationSec: pendingTaskResult?.durationSec,
      taskTaps: pendingTaskResult?.taps,
      taskCompleted: pendingTaskResult?.completed,
      workedWell: workedWell.trim(),
      needsImprovement: needsImprovement.trim(),
      adjustmentsPlanned: adjustmentsPlanned.trim(),
    };
    onAddSession(session);
    onClearPendingTask();
    setWorkedWell('');
    setNeedsImprovement('');
    setAdjustmentsPlanned('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            WHO ATA Toolkit
          </h1>
          <p className="mt-1 text-base text-[var(--cv-ink-muted)] max-w-2xl">
            People-centered rapid screening, impact evaluation, and 5P readiness tracking modeled on the World Health Organization Assistive Technology Assessment toolkit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportATAReportJSON(screening, sessions, fiveP)}
            className="cv-btn-secondary min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-4 h-4" aria-hidden="true" />
            Export Full Report
          </button>
        </div>
      </div>

      {/* Toolkit Section Tabs */}
      <div
        className="flex items-center gap-1 p-1 rounded-xl bg-[var(--cv-surface-muted)] overflow-x-auto scrollbar-thin"
        role="tablist"
        aria-label="ATA Toolkit modules"
      >
        {(
          [
            { id: 'screening', label: 'Needs Screening' },
            { id: 'impact', label: 'Impact & Trials' },
            { id: 'fivep', label: '5P Readiness' },
            { id: 'insights', label: `Insights${sessions.length > 0 ? ` (${sessions.length})` : ''}` },
          ] as { id: ToolkitTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm font-semibold'
                : 'text-[var(--cv-ink-muted)] hover:text-[var(--cv-ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: rATA-inspired Rapid Functional Needs Screening + One-Tap Board Adaptation */}
      {activeTab === 'screening' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <section className="cv-surface rounded-2xl p-6 space-y-6">
            <div>
              <h2 className="text-xl font-semibold">Rapid Functional Needs Check</h2>
              <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
                Adapted from WHO rATA functional difficulty domains to match interface size, contrast, pacing, and input methods to the person.
              </p>
            </div>

            <div className="divide-y divide-[var(--cv-border)]">
              {SCREENING_DOMAINS.map((domain) => (
                <div key={domain.key} className="py-4 space-y-2.5">
                  <div>
                    <p className="text-base font-semibold">{domain.label}</p>
                    <p className="text-sm text-[var(--cv-ink-muted)]">{domain.question}</p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {DIFFICULTY_OPTIONS.map((opt) => {
                      const active = screening[domain.key] === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateScreening({
                              ...screening,
                              [domain.key]: opt.id,
                              updatedAt: new Date().toISOString().slice(0, 10),
                            })
                          }
                          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-medium cursor-pointer border ${
                            active
                              ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                              : 'cv-btn-secondary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 space-y-3">
              <p className="text-sm font-semibold">Preferred communication language</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'en', label: 'English' },
                    { id: 'te', label: 'Telugu' },
                    { id: 'bilingual', label: 'Both' },
                  ] as { id: 'en' | 'te' | 'bilingual'; label: string }[]
                ).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() =>
                      onUpdateScreening({
                        ...screening,
                        preferredLanguage: lang.id,
                        updatedAt: new Date().toISOString().slice(0, 10),
                      })
                    }
                    className={`min-h-[44px] px-3 rounded-xl text-sm font-medium cursor-pointer border ${
                      screening.preferredLanguage === lang.id
                        ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                        : 'cv-btn-secondary'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 space-y-3">
              <p className="text-sm font-semibold">Barriers faced in daily life</p>
              <div className="flex flex-wrap gap-2">
                {BARRIER_OPTIONS.map((barrier) => {
                  const selected = screening.barriers.includes(barrier);
                  return (
                    <button
                      key={barrier}
                      type="button"
                      onClick={() => toggleBarrier(barrier)}
                      className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-sm font-medium cursor-pointer border ${
                        selected
                          ? 'bg-[var(--cv-accent-soft)] border-[var(--cv-accent)] text-[var(--cv-accent)] font-semibold'
                          : 'cv-btn-secondary'
                      }`}
                    >
                      {barrier}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Smart Deterministic Setup Recommender */}
          <aside className="cv-surface rounded-2xl p-6 space-y-5 lg:sticky lg:top-20">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5 text-[var(--cv-accent)]" aria-hidden="true" />
              <h2 className="text-lg font-semibold">Recommended Board Setup</h2>
            </div>
            <p className="text-sm text-[var(--cv-ink-muted)]">
              Automatically matched from the functional needs selected on the left:
            </p>
            <ul className="space-y-2.5 text-sm leading-relaxed">
              {recommendation.reasons.map((reason) => (
                <li key={reason} className="pb-2.5 border-b border-[var(--cv-border)] last:border-b-0 last:pb-0">
                  {reason}
                </li>
              ))}
              {screening.preferredLanguage !== 'en' && (
                <li className="pb-2.5 border-b border-[var(--cv-border)] last:border-b-0 last:pb-0">
                  Use <strong>Speak Telugu</strong> on the Board for instant Telugu script, pronunciation, and clear Telugu voice playback.
                </li>
              )}
              {screening.barriers.includes('Limited internet connectivity') && (
                <li className="pb-2.5 border-b border-[var(--cv-border)] last:border-b-0 last:pb-0">
                  Install the app offline via <strong>Settings</strong> and print a paper board backup inside <strong>Personalize</strong>.
                </li>
              )}
            </ul>

            <button
              type="button"
              onClick={() => {
                onApplyRecommendedSettings(recommendation.patch);
                setAppliedNotice(true);
                window.setTimeout(() => setAppliedNotice(false), 3000);
              }}
              className="cv-btn-primary w-full min-h-[50px] px-5 py-2.5 rounded-xl font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {appliedNotice ? (
                <>
                  <Check className="w-5 h-5" aria-hidden="true" />
                  Setup Applied
                </>
              ) : (
                'Apply Recommended Setup'
              )}
            </button>

            <p className="text-xs text-[var(--cv-ink-muted)]">
              All screening choices remain saved privately on this device.
              {screening.updatedAt ? ` Last updated ${screening.updatedAt}.` : ''}
            </p>
          </aside>
        </div>
      )}

      {/* TAB 2: ATA-I Impact Assessment & Timed Task Trials */}
      {activeTab === 'impact' && (
        <div className="space-y-6">
          <section className="cv-surface rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="text-xl font-semibold">Timed Communication Task</h2>
              <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
                Try a practical everyday prompt on the communication board to measure real completion time and taps.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedPrompt}
                onChange={(e) => setSelectedPrompt(e.target.value)}
                className="cv-surface flex-1 min-w-[240px] min-h-[48px] px-3.5 rounded-xl text-sm sm:text-base"
                aria-label="Choose evaluation task prompt"
              >
                {EVALUATION_TASK_PROMPTS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onStartTaskOnBoard(selectedPrompt)}
                className="cv-btn-primary min-h-[48px] px-5 py-2.5 rounded-xl text-sm sm:text-base font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Start on Board
              </button>
            </div>

            {pendingTaskResult && (
              <div className="pt-4 border-t border-[var(--cv-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <span className="font-semibold">Recorded trial:</span> “{pendingTaskResult.prompt}”
                  {' · '}
                  <span className="font-mono-tabular">
                    {pendingTaskResult.durationSec.toFixed(1)}s · {pendingTaskResult.taps} taps
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClearPendingTask}
                  className="text-xs text-[var(--cv-ink-muted)] hover:underline cursor-pointer"
                >
                  Remove trial
                </button>
              </div>
            )}
          </section>

          <form onSubmit={handleSubmitSession} className="cv-surface rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">Impact & Participation Check-in</h2>
              <span className="text-xs text-[var(--cv-ink-muted)]">
                Active setup: {currentInteractionSummary}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="participant-code" className="block text-sm font-medium mb-1">
                  User label / code
                </label>
                <input
                  id="participant-code"
                  type="text"
                  value={participantCode}
                  onChange={(e) => setParticipantCode(e.target.value)}
                  placeholder={`e.g. P-${sessions.length + 1}`}
                  className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm"
                />
              </div>
              <div>
                <label htmlFor="session-type" className="block text-sm font-medium mb-1">
                  Session context
                </label>
                <select
                  id="session-type"
                  value={sessionType}
                  onChange={(e) =>
                    setSessionType(e.target.value as EvaluationSession['sessionType'])
                  }
                  className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm"
                >
                  <option value="first-trial">First trial</option>
                  <option value="follow-up">Follow-up check-in</option>
                  <option value="home-observation">Home observation</option>
                  <option value="clinic-review">Clinic or therapy review</option>
                </select>
              </div>
              <div>
                <label htmlFor="need-status" className="block text-sm font-medium mb-1">
                  Communication need status
                </label>
                <select
                  id="need-status"
                  value={needStatus}
                  onChange={(e) =>
                    setNeedStatus(
                      e.target.value as NonNullable<EvaluationSession['needStatus']>
                    )
                  }
                  className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm"
                >
                  <option value="met">Met</option>
                  <option value="partially-met">Partially met</option>
                  <option value="unmet">Still unmet</option>
                </select>
              </div>
            </div>

            {/* Product & Usability Ratings */}
            <div className="divide-y divide-[var(--cv-border)]">
              {RATING_FIELDS.map((field) => (
                <div key={field.key} className="py-4 space-y-2.5">
                  <div>
                    <p className="text-base font-semibold">{field.label}</p>
                    <p className="text-sm text-[var(--cv-ink-muted)]">{field.description}</p>
                  </div>
                  <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={field.label}>
                    {[1, 2, 3, 4, 5].map((val) => {
                      const selected = ratings[field.key] === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() =>
                            setRatings((prev) => ({ ...prev, [field.key]: val }))
                          }
                          className={`min-h-[52px] px-1 py-2 rounded-xl flex flex-col items-center justify-center text-center cursor-pointer border ${
                            selected
                              ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                              : 'bg-[var(--cv-surface-muted)] text-[var(--cv-ink)] border-[var(--cv-border)]'
                          }`}
                        >
                          <span className="font-mono-tabular font-bold text-base">{val}</span>
                          <span className="text-[11px] leading-tight mt-0.5 hidden sm:block">
                            {SCALE_LABELS[val - 1]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* ATA-I Before vs After Participation Comparison */}
            <div className="pt-4 border-t border-[var(--cv-border)] space-y-4">
              <div>
                <h3 className="text-lg font-semibold">Participation Impact (Before vs. With ClearVoice)</h3>
                <p className="text-sm text-[var(--cv-ink-muted)]">
                  Compare how independently the person participates in everyday life (1 = very limited, 5 = fully independent).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {PARTICIPATION_DOMAINS.map((domain) => (
                  <div key={domain.key} className="rounded-xl p-3 bg-[var(--cv-surface-muted)] space-y-2.5">
                    <p className="text-sm font-semibold">{domain.label}</p>
                    <label className="block text-xs text-[var(--cv-ink-muted)]">
                      Before: <span className="font-mono-tabular font-semibold text-[var(--cv-ink)]">{baselinePart[domain.key]}</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={1}
                        value={baselinePart[domain.key]}
                        onChange={(e) =>
                          setBaselinePart((prev) => ({
                            ...prev,
                            [domain.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[var(--cv-ink-muted)] mt-1"
                      />
                    </label>
                    <label className="block text-xs text-[var(--cv-ink-muted)]">
                      With tool: <span className="font-mono-tabular font-semibold text-[var(--cv-accent)]">{currentPart[domain.key]}</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={1}
                        value={currentPart[domain.key]}
                        onChange={(e) =>
                          setCurrentPart((prev) => ({
                            ...prev,
                            [domain.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[var(--cv-accent)] mt-1"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="worked-well" className="block text-sm font-medium mb-1">
                  What worked well?
                </label>
                <textarea
                  id="worked-well"
                  rows={2}
                  value={workedWell}
                  onChange={(e) => setWorkedWell(e.target.value)}
                  placeholder="e.g. Body Map and Telugu voice helped explain pain clearly."
                  className="cv-surface w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>
              <div>
                <label htmlFor="needs-imp" className="block text-sm font-medium mb-1">
                  Barriers or difficulties observed
                </label>
                <textarea
                  id="needs-imp"
                  rows={2}
                  value={needsImprovement}
                  onChange={(e) => setNeedsImprovement(e.target.value)}
                  placeholder="e.g. Needed slower speech rate or larger buttons."
                  className="cv-surface w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="adjustments" className="block text-sm font-medium mb-1">
                Adjustments to try next
              </label>
              <input
                id="adjustments"
                type="text"
                value={adjustmentsPlanned}
                onChange={(e) => setAdjustmentsPlanned(e.target.value)}
                placeholder="e.g. Enable 0.8s dwell activation and add morning routine phrases."
                className="cv-surface w-full min-h-[46px] px-3.5 rounded-xl text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              {savedNotice ? (
                <span className="text-sm font-medium text-[var(--cv-accent)] inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Impact evaluation saved locally.
                </span>
              ) : (
                <span className="text-xs text-[var(--cv-ink-muted)]">
                  Saved privately on this device.
                </span>
              )}
              <button
                type="submit"
                className="cv-btn-primary min-h-[50px] px-6 py-2.5 rounded-xl font-semibold text-base cursor-pointer"
              >
                Save Evaluation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: WHO-GATE 5P System Readiness Checklist */}
      {activeTab === 'fivep' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <section className="cv-surface rounded-2xl p-6 space-y-6">
            <div>
              <h2 className="text-xl font-semibold">WHO-GATE 5P Readiness Checklist</h2>
              <p className="mt-1 text-sm text-[var(--cv-ink-muted)]">
                Lightweight self-check for families, schools, and community clinics supporting affordable communication tools.
              </p>
            </div>

            <div className="divide-y divide-[var(--cv-border)]">
              {FIVE_P_SECTIONS.map((sec) => {
                const done = fiveP[sec.key].filter(Boolean).length;
                return (
                  <div key={sec.key} className="py-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold">{sec.title}</h3>
                      <span className="font-mono-tabular text-xs text-[var(--cv-ink-muted)]">
                        {done} / 3 complete
                      </span>
                    </div>
                    <div className="space-y-2">
                      {sec.items.map((label, idx) => (
                        <label
                          key={label}
                          className="flex items-start gap-3 text-sm cursor-pointer min-h-[40px] py-1"
                        >
                          <input
                            type="checkbox"
                            checked={fiveP[sec.key][idx as 0 | 1 | 2]}
                            onChange={() =>
                              handleToggleFiveP(sec.key, idx as 0 | 1 | 2)
                            }
                            className="w-5 h-5 mt-0.5 accent-[var(--cv-accent)] shrink-0"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <label htmlFor="fivep-notes" className="block text-sm font-medium mb-1">
                Program or clinic action notes
              </label>
              <textarea
                id="fivep-notes"
                rows={2}
                value={fiveP.notes}
                onChange={(e) =>
                  onUpdateFiveP({
                    ...fiveP,
                    notes: e.target.value,
                    updatedAt: new Date().toISOString().slice(0, 10),
                  })
                }
                placeholder="Note follow-up support, local referrals, or training needs..."
                className="cv-surface w-full px-3.5 py-2.5 rounded-xl text-sm"
              />
            </div>
          </section>

          <aside className="cv-surface rounded-2xl p-6 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">5P Profile</h2>
              <span className="font-mono-tabular text-sm font-semibold text-[var(--cv-accent)]">
                {totalFivePChecked} / 15
              </span>
            </div>
            <PentagonChart
              data={fivePData}
              max={3}
              primaryLabel="Completed checks"
              size={270}
            />
            <p className="text-xs text-[var(--cv-ink-muted)] text-center">
              Based directly on the items checked in this 5P self-assessment.
            </p>
          </aside>
        </div>
      )}

      {/* TAB 4: Insights, Before/After Chart & Export */}
      {activeTab === 'insights' && (
        <div className="space-y-6">
          {!insights ? (
            <div className="cv-surface rounded-2xl p-10 text-center space-y-3">
              <h2 className="text-xl font-semibold">No evaluations recorded yet</h2>
              <p className="text-sm text-[var(--cv-ink-muted)] max-w-md mx-auto">
                Save an evaluation in <strong>Impact & Trials</strong> to view real usability averages, met vs. unmet communication needs, and before-and-after participation charts.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('impact')}
                className="cv-btn-primary mt-2 min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Record First Check-in
              </button>
            </div>
          ) : (
            <>
              {/* Summary Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="cv-surface rounded-2xl p-5">
                  <p className="text-xs text-[var(--cv-ink-muted)]">Evaluations</p>
                  <p className="mt-1 font-mono-tabular text-3xl font-bold">{sessions.length}</p>
                </div>
                <div className="cv-surface rounded-2xl p-5">
                  <p className="text-xs text-[var(--cv-ink-muted)]">Needs Met</p>
                  <p className="mt-1 font-mono-tabular text-3xl font-bold text-[var(--cv-accent)]">
                    {insights.metCount}
                    <span className="text-sm font-normal text-[var(--cv-ink-muted)]">
                      {' / '}{sessions.length}
                    </span>
                  </p>
                </div>
                <div className="cv-surface rounded-2xl p-5">
                  <p className="text-xs text-[var(--cv-ink-muted)]">Avg. Task Time</p>
                  <p className="mt-1 font-mono-tabular text-3xl font-bold">
                    {insights.avgTaskSec !== null ? `${insights.avgTaskSec}s` : '—'}
                  </p>
                </div>
                <div className="cv-surface rounded-2xl p-5">
                  <p className="text-xs text-[var(--cv-ink-muted)]">5P Readiness</p>
                  <p className="mt-1 font-mono-tabular text-3xl font-bold">
                    {totalFivePChecked}
                    <span className="text-sm font-normal text-[var(--cv-ink-muted)]"> / 15</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {insights.participationChart && (
                  <section className="cv-surface rounded-2xl p-6 space-y-4">
                    <div>
                      <h2 className="text-lg font-semibold">Participation Gains (Before vs. With ClearVoice)</h2>
                      <p className="text-xs text-[var(--cv-ink-muted)]">
                        Averaged across {insights.partCount}{' '}
                        {insights.partCount === 1 ? 'session' : 'sessions'} (1–5 scale).
                      </p>
                    </div>
                    <PentagonChart
                      data={insights.participationChart}
                      max={5}
                      primaryLabel="With ClearVoice"
                      secondaryLabel="Before"
                      size={280}
                    />
                  </section>
                )}

                <section className="cv-surface rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">Average Usability Ratings</h2>
                    <button
                      type="button"
                      onClick={() => exportEvaluationsCSV(sessions)}
                      className="cv-btn-secondary min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      CSV
                    </button>
                  </div>
                  <div className="space-y-3 pt-1">
                    {RATING_FIELDS.map((field) => {
                      const val = insights.avgRatings[field.key];
                      const pct = (val / 5) * 100;
                      return (
                        <div
                          key={field.key}
                          className="grid grid-cols-[155px_1fr_40px] items-center gap-3"
                        >
                          <span className="text-sm font-medium truncate">{field.label}</span>
                          <div className="h-3 rounded-full bg-[var(--cv-surface-muted)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: 'var(--cv-accent)',
                              }}
                            />
                          </div>
                          <span className="font-mono-tabular text-sm font-semibold text-right">
                            {val.toFixed(1)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              <section className="cv-surface rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-semibold">Saved Sessions</h2>
                <ul className="divide-y divide-[var(--cv-border)]">
                  {sessions.map((s) => (
                    <li key={s.id} className="py-4 space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-semibold">
                            {s.participantCode}
                            <span className="text-sm font-normal text-[var(--cv-ink-muted)]">
                              {' · '}
                              {s.date}
                              {' · '}
                              {s.sessionType.replace('-', ' ')}
                              {s.needStatus ? ` · Need ${s.needStatus.replace('-', ' ')}` : ''}
                            </span>
                          </p>
                          <p className="text-xs text-[var(--cv-ink-muted)] mt-0.5">
                            {s.interactionMethod}
                            {s.taskDurationSec !== undefined
                              ? ` · Trial: ${s.taskDurationSec.toFixed(1)}s, ${s.taskTaps ?? 0} taps`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(s.id)}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-danger-soft)] hover:text-[var(--cv-danger)] cursor-pointer"
                          aria-label={`Delete evaluation for ${s.participantCode}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {(s.workedWell || s.needsImprovement || s.adjustmentsPlanned) && (
                        <div className="text-sm text-[var(--cv-ink-muted)] space-y-1">
                          {s.workedWell && (
                            <p>
                              <strong className="text-[var(--cv-ink)]">Worked well:</strong> {s.workedWell}
                            </p>
                          )}
                          {s.needsImprovement && (
                            <p>
                              <strong className="text-[var(--cv-ink)]">Barriers:</strong> {s.needsImprovement}
                            </p>
                          )}
                          {s.adjustmentsPlanned && (
                            <p>
                              <strong className="text-[var(--cv-ink)]">Next step:</strong> {s.adjustmentsPlanned}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
};
