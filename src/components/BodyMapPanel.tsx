import React, { useMemo, useState } from 'react';
import { Languages, Loader2, Maximize2, Volume2 } from 'lucide-react';
import { AppLanguage } from '../types';
import { t, UI_LABELS } from '../data/teluguTranslations';

interface BodyPartDef {
  id: string;
  label: string;
  view: 'front' | 'back';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

const BODY_PARTS: BodyPartDef[] = [
  // Front view
  { id: 'head', label: 'head', view: 'front', cx: 100, cy: 36, rx: 22, ry: 24 },
  { id: 'throat', label: 'throat or neck', view: 'front', cx: 100, cy: 70, rx: 14, ry: 10 },
  { id: 'chest', label: 'chest', view: 'front', cx: 100, cy: 108, rx: 32, ry: 22 },
  { id: 'stomach', label: 'stomach', view: 'front', cx: 100, cy: 152, rx: 28, ry: 20 },
  { id: 'left-arm', label: 'left arm', view: 'front', cx: 146, cy: 122, rx: 12, ry: 30 },
  { id: 'right-arm', label: 'right arm', view: 'front', cx: 54, cy: 122, rx: 12, ry: 30 },
  { id: 'left-hand', label: 'left hand', view: 'front', cx: 152, cy: 170, rx: 12, ry: 14 },
  { id: 'right-hand', label: 'right hand', view: 'front', cx: 48, cy: 170, rx: 12, ry: 14 },
  { id: 'left-leg', label: 'left leg', view: 'front', cx: 118, cy: 226, rx: 15, ry: 40 },
  { id: 'right-leg', label: 'right leg', view: 'front', cx: 82, cy: 226, rx: 15, ry: 40 },
  { id: 'feet', label: 'feet', view: 'front', cx: 100, cy: 284, rx: 36, ry: 12 },

  // Back view
  { id: 'back-head', label: 'back of my head', view: 'back', cx: 100, cy: 36, rx: 22, ry: 24 },
  { id: 'shoulders', label: 'shoulders', view: 'back', cx: 100, cy: 84, rx: 40, ry: 14 },
  { id: 'upper-back', label: 'upper back', view: 'back', cx: 100, cy: 116, rx: 30, ry: 20 },
  { id: 'lower-back', label: 'lower back', view: 'back', cx: 100, cy: 158, rx: 28, ry: 20 },
  { id: 'back-left-leg', label: 'left leg', view: 'back', cx: 82, cy: 226, rx: 15, ry: 40 },
  { id: 'back-right-leg', label: 'right leg', view: 'back', cx: 118, cy: 226, rx: 15, ry: 40 },
];

const SYMPTOMS = [
  { id: 'pain', label: 'Pain' },
  { id: 'numbness', label: 'Numbness' },
  { id: 'swelling', label: 'Swelling' },
  { id: 'itching', label: 'Itching' },
  { id: 'stiff', label: 'Hard to move' },
  { id: 'temp', label: 'Hot or burning' },
];

function describeIntensity(level: number): string {
  if (level === 0) return 'no';
  if (level <= 3) return 'mild';
  if (level <= 6) return 'moderate';
  if (level <= 8) return 'strong';
  return 'severe';
}

interface BodyMapPanelProps {
  appLanguage?: AppLanguage;
  onSpeakEnglish: (text: string) => void;
  onSpeakTelugu: (text: string) => void;
  onShowLarge: (text: string) => void;
  onUseMessage: (text: string) => void;
  teluguLoading: boolean;
}

export const BodyMapPanel: React.FC<BodyMapPanelProps> = ({
  appLanguage = 'bilingual',
  onSpeakEnglish,
  onSpeakTelugu,
  onShowLarge,
  onUseMessage,
  teluguLoading,
}) => {
  const [view, setView] = useState<'front' | 'back'>('front');
  const [selectedPartId, setSelectedPartId] = useState<string>('head');
  const [symptom, setSymptom] = useState<string>('pain');
  const [intensity, setIntensity] = useState<number>(5);
  const teFontClass = appLanguage === 'te' ? 'font-telugu' : '';

  const visibleParts = useMemo(
    () => BODY_PARTS.filter((p) => p.view === view),
    [view]
  );

  const selectedPart =
    BODY_PARTS.find((p) => p.id === selectedPartId) || visibleParts[0];

  const generatedSentence = useMemo(() => {
    const partLabel = selectedPart?.label || 'body';
    if (symptom === 'pain') {
      if (intensity === 0) {
        return `I have no pain in my ${partLabel}.`;
      }
      return `I have ${describeIntensity(intensity)} pain in my ${partLabel} (level ${intensity} out of 10).`;
    }
    if (symptom === 'stiff') {
      return `My ${partLabel} is hard to move (discomfort level ${intensity} out of 10).`;
    }
    if (symptom === 'temp') {
      return `My ${partLabel} feels hot or burning (level ${intensity} out of 10).`;
    }
    const symLabel = SYMPTOMS.find((s) => s.id === symptom)?.label.toLowerCase() || symptom;
    return `I have ${symLabel} in my ${partLabel} (level ${intensity} out of 10).`;
  }, [selectedPart, symptom, intensity]);

  const teluguSummary = useMemo(() => {
    const partTe = UI_LABELS.bodyMap.parts[selectedPart?.id || 'head'] || selectedPart?.label || '';
    const symTe = UI_LABELS.bodyMap.symptoms[symptom] || symptom;
    return `${partTe} — ${symTe} (${intensity}/10)`;
  }, [selectedPart, symptom, intensity]);

  return (
    <section
      aria-label="Body and pain communicator"
      className="cv-surface rounded-2xl p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
        {/* Interactive SVG Body Diagram */}
        <div className="flex flex-col items-center gap-3">
          <div className="inline-flex p-1 rounded-xl bg-[var(--cv-surface-muted)]">
            <button
              type="button"
              onClick={() => {
                setView('front');
                setSelectedPartId('chest');
              }}
              className={`min-h-[40px] px-4 rounded-lg text-sm font-medium cursor-pointer ${teFontClass} ${
                view === 'front'
                  ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm'
                  : 'text-[var(--cv-ink-muted)]'
              }`}
            >
              {t(UI_LABELS.bodyMap.front, appLanguage)}
            </button>
            <button
              type="button"
              onClick={() => {
                setView('back');
                setSelectedPartId('upper-back');
              }}
              className={`min-h-[40px] px-4 rounded-lg text-sm font-medium cursor-pointer ${teFontClass} ${
                view === 'back'
                  ? 'bg-[var(--cv-surface)] text-[var(--cv-ink)] shadow-sm'
                  : 'text-[var(--cv-ink-muted)]'
              }`}
            >
              {t(UI_LABELS.bodyMap.back, appLanguage)}
            </button>
          </div>

          <svg
            viewBox="0 0 200 310"
            className="w-full max-w-[230px] select-none"
            role="img"
            aria-label={`${view} view body diagram for selecting pain location`}
          >
            {/* Base silhouette */}
            <g
              fill="var(--cv-surface-muted)"
              stroke="var(--cv-border-strong)"
              strokeWidth="1.5"
            >
              <ellipse cx="100" cy="36" rx="22" ry="24" />
              <rect x="89" y="59" width="22" height="19" rx="6" />
              <rect x="66" y="76" width="68" height="102" rx="22" />
              <rect x="40" y="84" width="22" height="94" rx="11" />
              <rect x="138" y="84" width="22" height="94" rx="11" />
              <rect x="68" y="176" width="27" height="106" rx="13" />
              <rect x="105" y="176" width="27" height="106" rx="13" />
              <ellipse cx="82" cy="286" rx="18" ry="10" />
              <ellipse cx="118" cy="286" rx="18" ry="10" />
            </g>

            {/* Tappable hotspots */}
            {visibleParts.map((part) => {
              const selected = part.id === selectedPart?.id;
              return (
                <ellipse
                  key={part.id}
                  cx={part.cx}
                  cy={part.cy}
                  rx={part.rx}
                  ry={part.ry}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${part.label}`}
                  onClick={() => setSelectedPartId(part.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPartId(part.id);
                    }
                  }}
                  fill={selected ? 'var(--cv-danger)' : 'var(--cv-accent)'}
                  fillOpacity={selected ? 0.45 : 0.08}
                  stroke={selected ? 'var(--cv-danger)' : 'var(--cv-accent)'}
                  strokeWidth={selected ? 2.5 : 1}
                  className="cursor-pointer transition-opacity"
                />
              );
            })}
          </svg>
        </div>

        {/* Accessible Controls */}
        <div className="space-y-5">
          <div>
            <p className={`text-sm font-medium text-[var(--cv-ink-muted)] mb-2 ${teFontClass}`}>
              {appLanguage === 'te'
                ? '1. ఎక్కడ నొప్పిగా లేదా అసౌకర్యంగా ఉంది?'
                : '1. Where does it hurt or feel uncomfortable?'}
            </p>
            <div className="flex flex-wrap gap-2">
              {visibleParts.map((part) => {
                const selected = part.id === selectedPart?.id;
                const tePart = UI_LABELS.bodyMap.parts[part.id];
                const displayLabel =
                  appLanguage === 'te'
                    ? tePart || part.label
                    : appLanguage === 'bilingual' && tePart
                    ? `${part.label} · ${tePart}`
                    : part.label;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedPartId(part.id)}
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-sm font-medium capitalize cursor-pointer border ${teFontClass} ${
                      selected
                        ? 'cv-btn-danger border-[var(--cv-danger)] font-semibold'
                        : 'cv-btn-secondary'
                    }`}
                  >
                    {displayLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className={`text-sm font-medium text-[var(--cv-ink-muted)] mb-2 ${teFontClass}`}>
              {appLanguage === 'te' ? '2. మీకు ఏమి అనిపిస్తోంది?' : '2. What do you feel?'}
            </p>
            <div className="flex flex-wrap gap-2">
              {SYMPTOMS.map((item) => {
                const selected = symptom === item.id;
                const teSym = UI_LABELS.bodyMap.symptoms[item.id];
                const displaySym =
                  appLanguage === 'te'
                    ? teSym || item.label
                    : appLanguage === 'bilingual' && teSym
                    ? `${item.label} · ${teSym}`
                    : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSymptom(item.id)}
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-sm font-medium cursor-pointer border ${teFontClass} ${
                      selected
                        ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                        : 'cv-btn-secondary'
                    }`}
                  >
                    {displaySym}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-sm font-medium text-[var(--cv-ink-muted)]">
                3. Intensity level (0 to 10)
              </p>
              <span className="font-mono-tabular text-sm font-semibold capitalize">
                {intensity} / 10 · {describeIntensity(intensity)}
              </span>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                const selected = intensity === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setIntensity(num)}
                    className={`min-h-[46px] rounded-xl font-mono-tabular font-bold text-base cursor-pointer border ${
                      selected
                        ? 'bg-[var(--cv-danger)] text-white border-[var(--cv-danger)]'
                        : 'cv-btn-secondary'
                    }`}
                    aria-label={`Level ${num} out of 10 (${describeIntensity(num)})`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--cv-border)] space-y-4">
            <div className="space-y-1">
              <p className={`text-lg sm:text-xl font-semibold leading-snug ${appLanguage === 'te' ? 'font-telugu' : ''}`}>
                {appLanguage === 'te' ? teluguSummary : `“${generatedSentence}”`}
              </p>
              {appLanguage === 'bilingual' && (
                <p className="font-telugu text-base font-medium text-[var(--cv-accent)]">
                  {teluguSummary}
                </p>
              )}
              {appLanguage === 'te' && (
                <p className="text-sm text-[var(--cv-ink-muted)]">
                  {generatedSentence}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onUseMessage(generatedSentence);
                  onSpeakEnglish(generatedSentence);
                }}
                className={`cv-btn-primary min-h-[48px] px-5 py-2.5 rounded-xl font-semibold text-sm sm:text-base inline-flex items-center gap-2 cursor-pointer ${teFontClass}`}
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                {t(UI_LABELS.bodyMap.speakEnglish, appLanguage)}
              </button>
              <button
                type="button"
                disabled={teluguLoading}
                onClick={() => {
                  onUseMessage(generatedSentence);
                  onSpeakTelugu(generatedSentence);
                }}
                className={`cv-btn-accent-outline min-h-[48px] px-5 py-2.5 rounded-xl font-semibold text-sm sm:text-base inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 ${teFontClass}`}
              >
                {teluguLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Languages className="w-4 h-4" aria-hidden="true" />
                )}
                {t(UI_LABELS.bodyMap.speakTelugu, appLanguage)}
              </button>
              <button
                type="button"
                onClick={() => onShowLarge(generatedSentence)}
                className={`cv-btn-secondary min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer ${teFontClass}`}
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
                {t(UI_LABELS.bodyMap.showDoctor, appLanguage)}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
