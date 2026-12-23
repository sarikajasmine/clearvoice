import React, { useEffect, useRef, useState } from 'react';
import { CATEGORY_COLOR_META } from '../data/defaultVocabulary';
import { getCardText } from '../data/teluguTranslations';
import { AppLanguage, CardVisualStyle, TextScale, ThemeMode, VocabCard } from '../types';
import { sanitizeImageDataUrl } from '../utils/security';
import { AACPictogram, AAC_PICTOGRAM_IDS } from './AACPictogram';
import { SymbolIcon } from './SymbolIcon';

interface AccessibleTileProps {
  card: VocabCard;
  appLanguage?: AppLanguage;
  themeMode: ThemeMode;
  textScale: TextScale;
  cardVisualStyle: CardVisualStyle;
  dwellMs: number;
  tapDelayMs: number;
  isScanned?: boolean;
  minHeightClass: string;
  onActivate: (card: VocabCard) => void;
}

const YELLOW_YES_NO_IDS = new Set(['ph-4', 'ph-5', 'c-5', 'c-6']);

export const AccessibleTile: React.FC<AccessibleTileProps> = ({
  card,
  appLanguage = 'en',
  themeMode,
  textScale,
  cardVisualStyle,
  dwellMs,
  tapDelayMs,
  isScanned = false,
  minHeightClass,
  onActivate,
}) => {
  const cardText = getCardText(card, appLanguage);
  const [dwellProgress, setDwellProgress] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [justActivated, setJustActivated] = useState(false);
  const lastActivateRef = useRef<number>(0);
  const dwellStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const meta = CATEGORY_COLOR_META[card.colorRole] || CATEGORY_COLOR_META.core;

  const isDark = themeMode === 'dark';
  const isHC = themeMode === 'high-contrast';
  const isYellowCard = !isDark && !isHC && YELLOW_YES_NO_IDS.has(card.id);
  const isSkyPhraseCard =
    !isDark && !isHC && !isYellowCard && card.categoryId === 'phrases';

  const bgColor = isHC
    ? card.isEmergency
      ? '#2E0505'
      : '#000000'
    : isDark
    ? meta.darkBg
    : isYellowCard
    ? '#FFF078'
    : isSkyPhraseCard
    ? '#C9E7FF'
    : meta.lightBg;
  const borderColor = isHC
    ? card.isEmergency
      ? '#FF6B6B'
      : '#FFFFFF'
    : isDark
    ? meta.darkBorder
    : isYellowCard
    ? '#E5CF3A'
    : isSkyPhraseCard
    ? '#92C5F2'
    : meta.lightBorder;
  const textColor = isHC
    ? '#FFFFFF'
    : isDark
    ? meta.darkText
    : isYellowCard || isSkyPhraseCard
    ? '#111827'
    : meta.lightText;

  const clearDwell = () => {
    dwellStartRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setDwellProgress(0);
  };

  useEffect(() => {
    return () => clearDwell();
  }, []);

  const triggerActivation = () => {
    const now = Date.now();
    if (tapDelayMs > 0 && now - lastActivateRef.current < tapDelayMs) {
      return;
    }
    lastActivateRef.current = now;
    setJustActivated(true);
    window.setTimeout(() => setJustActivated(false), 180);
    onActivate(card);
  };

  const handlePointerEnter = () => {
    if (dwellMs <= 0) return;
    clearDwell();
    dwellStartRef.current = performance.now();

    const step = (now: number) => {
      if (dwellStartRef.current === null) return;
      const elapsed = now - dwellStartRef.current;
      const pct = Math.min(1, elapsed / dwellMs);
      setDwellProgress(pct);
      if (pct >= 1) {
        clearDwell();
        triggerActivation();
      } else {
        rafRef.current = requestAnimationFrame(step);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const handlePointerLeave = () => {
    if (dwellMs > 0) clearDwell();
  };

  const labelSizeClass =
    cardVisualStyle === 'text-only'
      ? textScale === 'xlarge'
        ? 'text-2xl sm:text-3xl'
        : textScale === 'large'
        ? 'text-xl sm:text-2xl'
        : 'text-lg sm:text-xl'
      : textScale === 'xlarge'
      ? 'text-lg sm:text-xl'
      : textScale === 'large'
      ? 'text-base sm:text-lg'
      : 'text-sm sm:text-base';

  const iconSizeClass =
    cardVisualStyle === 'symbol-prominent'
      ? textScale === 'xlarge'
        ? 'w-14 h-14'
        : 'w-12 h-12'
      : textScale === 'xlarge'
      ? 'w-10 h-10'
      : textScale === 'large'
      ? 'w-8 h-8'
      : 'w-7 h-7';

  const pictogramSizeClass =
    cardVisualStyle === 'symbol-prominent'
      ? 'w-24 h-24 sm:w-28 sm:h-28'
      : textScale === 'xlarge'
      ? 'w-22 h-22 sm:w-26 sm:h-26'
      : 'w-18 h-18 sm:w-22 sm:h-22';

  const safeImageUrl = sanitizeImageDataUrl(card.imageDataUrl);
  const hasCustomPhoto = Boolean(safeImageUrl && !imgFailed);
  const showPhoto = hasCustomPhoto && cardVisualStyle !== 'text-only';
  const showPictogram =
    !showPhoto && cardVisualStyle !== 'text-only' && AAC_PICTOGRAM_IDS.has(card.id);
  const showIcon = !showPhoto && !showPictogram && cardVisualStyle !== 'text-only';

  return (
    <button
      type="button"
      onClick={triggerActivation}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      style={{
        backgroundColor: bgColor,
        borderColor: borderColor,
        color: textColor,
        borderWidth: isHC ? 2 : 1,
        borderStyle: 'solid',
        transform: justActivated ? 'scale(0.96)' : undefined,
      }}
      className={`relative flex flex-col items-center justify-between gap-2 w-full rounded-xl px-3 py-3.5 text-center select-none cursor-pointer shadow-sm transition-transform duration-150 focus-visible:outline-[3px] focus-visible:outline-offset-2 ${minHeightClass} ${
        isScanned ? 'cv-scan-highlight' : ''
      }`}
      aria-label={card.spokenText !== card.label ? `${card.label}. Speaks: ${card.spokenText}` : card.label}
    >
      {card.isEmergency && (
        <span
          className="text-[11px] font-semibold tracking-wide uppercase opacity-80"
          style={{ color: textColor }}
        >
          Urgent
        </span>
      )}

      <span className="flex-1 flex items-center justify-center w-full">
        {showPhoto && (
          <img
            src={safeImageUrl}
            alt={card.label}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`object-cover object-top rounded-xl border border-black/10 ${
              cardVisualStyle === 'symbol-prominent'
                ? 'w-24 h-24 sm:w-28 sm:h-28'
                : 'w-20 h-20 sm:w-24 sm:h-24'
            }`}
          />
        )}

        {showPictogram && (
          <AACPictogram id={card.id} className={pictogramSizeClass} />
        )}

        {showIcon && (
          <SymbolIcon
            name={card.icon}
            className={iconSizeClass}
            strokeWidth={isHC ? 2.4 : 2.1}
          />
        )}
      </span>

      <span className="flex flex-col items-center gap-0.5 max-w-full">
        <span
          className={`font-bold leading-tight text-balance break-words max-w-full ${
            appLanguage === 'te' ? 'font-telugu' : ''
          } ${labelSizeClass}`}
        >
          {cardText.primary}
        </span>
        {cardText.secondary && (
          <span className="font-telugu text-xs sm:text-sm font-medium leading-tight opacity-85 break-words max-w-full">
            {cardText.secondary}
          </span>
        )}
      </span>

      {dwellMs > 0 && dwellProgress > 0 && (
        <span
          className="cv-dwell-bar w-full"
          style={{ transform: `scaleX(${dwellProgress})` }}
          aria-hidden="true"
        />
      )}
    </button>
  );
};
