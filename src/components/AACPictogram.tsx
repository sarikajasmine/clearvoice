import React from 'react';

interface AACPictogramProps {
  id: string;
  className?: string;
}

/**
 * Bold-outline, flat-color AAC pictograms (PCS/ARASAAC-inspired) designed for
 * instant visual recognition at a glance, offline use, and high contrast.
 */
export const AACPictogram: React.FC<AACPictogramProps> = ({
  id,
  className = 'w-20 h-20 sm:w-24 sm:h-24',
}) => {
  const stroke = '#111827';

  switch (id) {
    // Huge bold checkmark — matches classic AAC "yes" card
    case 'ph-4':
    case 'c-5':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path
            d="M22 65 L48 92 L99 30"
            fill="none"
            stroke={stroke}
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // Huge bold cross — matches classic AAC "no" card
    case 'ph-5':
    case 'c-6':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path
            d="M26 26 L94 94 M94 26 L26 94"
            fill="none"
            stroke={stroke}
            strokeWidth="12"
            strokeLinecap="round"
          />
        </svg>
      );

    // Please speak slowly — bold orange-rimmed clock + calm slow speech waves
    case 'ph-1':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="52" cy="60" r="39" fill="#FF5A1F" stroke={stroke} strokeWidth="4.5" />
          <circle cx="52" cy="60" r="31" fill="#E0F2FE" stroke={stroke} strokeWidth="3.5" />
          {/* Clock ticks */}
          <line x1="52" y1="32" x2="52" y2="39" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="52" y1="81" x2="52" y2="88" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="24" y1="60" x2="31" y2="60" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="73" y1="60" x2="80" y2="60" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          {/* Hands */}
          <line x1="52" y1="60" x2="52" y2="41" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <line x1="52" y1="60" x2="67" y2="60" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <circle cx="52" cy="60" r="4" fill={stroke} />
          {/* Calm speech waves */}
          <path d="M97 46 Q106 60 97 74" fill="none" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M107 38 Q118 60 107 82" fill="none" stroke="#0284C7" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    // Classic orange analog clock for "Wait" / time
    case 'c-11':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="60" cy="60" r="46" fill="#FF5A1F" stroke={stroke} strokeWidth="4.5" />
          <circle cx="60" cy="60" r="36" fill="#E0F2FE" stroke={stroke} strokeWidth="3.5" />
          <line x1="60" y1="27" x2="60" y2="35" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="60" y1="85" x2="60" y2="93" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="27" y1="60" x2="35" y2="60" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="85" y1="60" x2="93" y2="60" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <line x1="60" y1="60" x2="60" y2="38" stroke={stroke} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="60" y1="60" x2="77" y2="60" stroke={stroke} strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="60" cy="60" r="4.5" fill={stroke} />
        </svg>
      );

    // Wait a moment — bold raised open palm
    case 'ph-2':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path
            d="M36 66 V33 a6 6 0 0 1 12 0 v24 V22 a6 6 0 0 1 12 0 v35 V26 a6 6 0 0 1 12 0 v33 V39 a6 6 0 0 1 12 0 v36 c0 19-12 31-28 31 c-14 0-24-8-30-21 L18 68 a6.5 6.5 0 0 1 11-7 l7 10 Z"
            fill="#FDBA74"
            stroke={stroke}
            strokeWidth="4.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx="96" cy="26" r="14" fill="#FEF08A" stroke={stroke} strokeWidth="3.5" />
          <line x1="96" y1="26" x2="96" y2="18" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="96" y1="26" x2="102" y2="26" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );

    // I need water / Water — crisp tall glass of bright water + droplet
    case 'ph-3':
    case 'n-1':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path
            d="M34 26 L86 26 L78 100 L42 100 Z"
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <path
            d="M37 48 L83 48 L76 96 L44 96 Z"
            fill="#38BDF8"
            stroke={stroke}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <line x1="46" y1="56" x2="50" y2="86" stroke="#E0F2FE" strokeWidth="4" strokeLinecap="round" />
          {/* Water droplet */}
          <path
            d="M96 20 C96 20 84 36 84 44 a12 12 0 0 0 24 0 C108 36 96 20 96 20 Z"
            fill="#0EA5E9"
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    // Please help me — raised helping hand + bright red care badge
    case 'ph-6':
    case 'c-8':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="60" cy="40" r="24" fill="#EF4444" stroke={stroke} strokeWidth="4.2" />
          <rect x="54" y="26" width="12" height="28" rx="3" fill="#FFFFFF" />
          <rect x="46" y="34" width="28" height="12" rx="3" fill="#FFFFFF" />
          <path
            d="M16 74 L42 74 Q52 74 56 82 L76 82 Q84 82 84 74 Q84 68 74 68 L102 68 Q110 68 108 78 L96 96 Q88 104 72 104 L28 104 L16 94 Z"
            fill="#FDBA74"
            stroke={stroke}
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
        </svg>
      );

    // Thank you — bright warm heart + smiling face
    case 'ph-7':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path
            d="M60 94 C60 94 20 68 20 40 C20 26 31 18 42 18 C50 18 56 23 60 30 C64 23 70 18 78 18 C89 18 100 26 100 40 C100 68 60 94 60 94 Z"
            fill="#EF4444"
            stroke={stroke}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <circle cx="46" cy="44" r="4" fill={stroke} />
          <circle cx="74" cy="44" r="4" fill={stroke} />
          <path d="M44 58 Q60 72 76 58" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );

    // I did not understand — puzzled head + big bold question mark
    case 'ph-8':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="48" cy="68" r="28" fill="#FDE68A" stroke={stroke} strokeWidth="4.5" />
          <circle cx="38" cy="61" r="3.5" fill={stroke} />
          <circle cx="58" cy="61" r="3.5" fill={stroke} />
          <path d="M36 78 Q48 72 60 80" fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          {/* Big bold question mark */}
          <path
            d="M78 30 C78 17 104 17 104 31 C104 42 90 44 90 56"
            fill="none"
            stroke="#2563EB"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <circle cx="90" cy="70" r="5.5" fill="#2563EB" />
          {/* Repeat arrow */}
          <path d="M24 28 A22 22 0 0 1 56 20" fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <path d="M51 14 L58 21 L49 25" fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // Need the bathroom / Bathroom — unmistakable bold toilet pictogram
    case 'ph-9':
    case 'n-4':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {/* Tank */}
          <rect x="26" y="20" width="26" height="44" rx="4" fill="#FFFFFF" stroke={stroke} strokeWidth="4.5" />
          <rect x="33" y="28" width="9" height="4" rx="2" fill="#0284C7" />
          {/* Seat */}
          <rect x="28" y="64" width="66" height="10" rx="5" fill="#E0F2FE" stroke={stroke} strokeWidth="4.2" />
          {/* Bowl */}
          <path
            d="M36 74 L88 74 C88 92 74 96 62 96 L58 106 L34 106 L38 92 C36 86 36 78 36 74 Z"
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          {/* Lid up */}
          <path d="M52 24 L52 64" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      );

    // I am ready — bold thumbs-up gesture with star
    case 'ph-10':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {/* Cuff */}
          <rect x="18" y="54" width="22" height="42" rx="4" fill="#2563EB" stroke={stroke} strokeWidth="4.2" />
          {/* Hand */}
          <path
            d="M40 58 L58 24 C63 16 74 20 71 33 L67 48 L92 48 C100 48 103 58 97 63 C101 68 98 76 92 78 C95 83 91 90 85 91 C87 96 82 101 74 101 L40 96 Z"
            fill="#FACC15"
            stroke={stroke}
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
          <line x1="80" y1="63" x2="96" y2="63" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="78" y1="78" x2="92" y2="78" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="75" y1="91" x2="86" y2="91" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    // Hello — smiling face + crisp white speech bubble + waving hand
    case 'ph-11':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {/* Speech bubble */}
          <path
            d="M66 16 H102 A8 8 0 0 1 110 24 V44 A8 8 0 0 1 102 52 H80 L68 62 L71 52 H66 A8 8 0 0 1 58 44 V24 A8 8 0 0 1 66 16 Z"
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <circle cx="75" cy="34" r="3" fill={stroke} />
          <circle cx="84" cy="34" r="3" fill={stroke} />
          <circle cx="93" cy="34" r="3" fill={stroke} />
          {/* Friendly face */}
          <circle cx="42" cy="70" r="26" fill="#FDE68A" stroke={stroke} strokeWidth="4.5" />
          <circle cx="33" cy="64" r="3.5" fill={stroke} />
          <circle cx="51" cy="64" r="3.5" fill={stroke} />
          <path d="M31 76 Q42 87 53 76" fill="none" stroke={stroke} strokeWidth="4.2" strokeLinecap="round" />
          {/* Waving hand */}
          <path
            d="M84 96 L84 74 a4.5 4.5 0 0 1 9 0 v10 v-12 a4.5 4.5 0 0 1 9 0 v12 v-6 a4.5 4.5 0 0 1 8 2 v14 c0 10-7 16-16 16 c-9 0-14-6-14-14 Z"
            fill="#FDBA74"
            stroke={stroke}
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    // Goodbye — open door + friendly arrow & waving hand
    case 'ph-12':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect x="20" y="18" width="48" height="84" rx="4" fill="#A3E635" stroke={stroke} strokeWidth="4.5" />
          <rect x="28" y="26" width="32" height="68" fill="#FFFFFF" stroke={stroke} strokeWidth="3.5" />
          <circle cx="52" cy="62" r="3.5" fill={stroke} />
          {/* Arrow walking out */}
          <path
            d="M72 60 H106 M94 46 L108 60 L94 74"
            fill="none"
            stroke="#EF4444"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // Food — bread + cheese wedge + meat (directly echoing user's reference style)
    case 'n-2':
    case 'pl-5':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {/* Bread loaf */}
          <path
            d="M54 34 Q54 20 74 20 Q96 20 96 34 L96 60 Q96 66 88 66 L62 66 Q54 66 54 60 Z"
            fill="#F59E0B"
            stroke={stroke}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path d="M58 36 H82 V64 H62 Q58 64 58 60 Z" fill="#FEF3C7" stroke={stroke} strokeWidth="3" />
          {/* Cheese wedge */}
          <path
            d="M16 74 L56 54 L66 86 L16 86 Z"
            fill="#FACC15"
            stroke={stroke}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <circle cx="34" cy="76" r="4.5" fill={stroke} />
          <circle cx="49" cy="72" r="3.5" fill={stroke} />
          {/* Fruit / bowl */}
          <ellipse cx="78" cy="88" rx="22" ry="12" fill="#EF4444" stroke={stroke} strokeWidth="4" />
          <ellipse cx="78" cy="86" rx="15" ry="6" fill="#FEE2E2" stroke={stroke} strokeWidth="2.5" />
        </svg>
      );

    // Drinks / Hot drink — yellow juice glass + tea cup
    case 'n-3':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path d="M22 20 H56 L51 64 H27 Z" fill="#FDE047" stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
          <path d="M62 32 H102 L97 66 C95 76 69 76 67 66 Z" fill="#FEF3C7" stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
          <path d="M99 42 C110 42 110 58 97 58" fill="none" stroke={stroke} strokeWidth="4" />
          <ellipse cx="80" cy="78" rx="26" ry="7" fill="#FFFFFF" stroke={stroke} strokeWidth="4" />
          <path d="M36 96 H72" stroke="#0284C7" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );

    // Happy / Sad / Tired / Pain — classic expressive AAC faces
    case 'f-1':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="60" cy="60" r="42" fill="#FACC15" stroke={stroke} strokeWidth="4.8" />
          <circle cx="44" cy="48" r="5" fill={stroke} />
          <circle cx="76" cy="48" r="5" fill={stroke} />
          <path d="M36 68 Q60 92 84 68" fill="none" stroke={stroke} strokeWidth="6" strokeLinecap="round" />
        </svg>
      );

    case 'f-2':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="60" cy="60" r="42" fill="#93C5FD" stroke={stroke} strokeWidth="4.8" />
          <circle cx="44" cy="48" r="5" fill={stroke} />
          <circle cx="76" cy="48" r="5" fill={stroke} />
          <path d="M38 82 Q60 62 82 82" fill="none" stroke={stroke} strokeWidth="6" strokeLinecap="round" />
          <path d="M78 58 Q85 70 78 76 Q71 70 78 58 Z" fill="#0284C7" stroke={stroke} strokeWidth="2.8" />
        </svg>
      );

    case 's-2':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="60" cy="64" r="38" fill="#FDE68A" stroke={stroke} strokeWidth="4.5" />
          <line x1="40" y1="54" x2="52" y2="60" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="80" y1="54" x2="68" y2="60" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M44 82 Q60 72 76 82" fill="none" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          {/* Hand on forehead */}
          <rect x="24" y="28" width="48" height="16" rx="8" fill="#FDBA74" stroke={stroke} strokeWidth="4" />
          {/* Red pain lightning */}
          <path d="M90 18 L82 32 L92 32 L84 46" fill="none" stroke="#EF4444" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // Home — cheerful red-roof house
    case 'pl-1':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <polygon points="16,58 60,18 104,58" fill="#EF4444" stroke={stroke} strokeWidth="4.5" strokeLinejoin="round" />
          <rect x="28" y="56" width="64" height="46" fill="#FEF3C7" stroke={stroke} strokeWidth="4.5" />
          <rect x="50" y="70" width="20" height="32" fill="#F59E0B" stroke={stroke} strokeWidth="4" />
          <rect x="34" y="66" width="12" height="12" fill="#38BDF8" stroke={stroke} strokeWidth="3.2" />
          <rect x="74" y="66" width="12" height="12" fill="#38BDF8" stroke={stroke} strokeWidth="3.2" />
        </svg>
      );

    // Clinic / Hospital
    case 'pl-2':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect x="22" y="28" width="76" height="74" rx="4" fill="#FFFFFF" stroke={stroke} strokeWidth="4.5" />
          <rect x="52" y="38" width="16" height="34" rx="2" fill="#EF4444" />
          <rect x="43" y="47" width="34" height="16" rx="2" fill="#EF4444" />
          <rect x="48" y="78" width="24" height="24" fill="#BAE6FD" stroke={stroke} strokeWidth="3.5" />
        </svg>
      );

    // Rest / Bed
    case 'n-5':
    case 'pl-4':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect x="14" y="42" width="12" height="58" rx="3" fill="#92400E" stroke={stroke} strokeWidth="4" />
          <rect x="94" y="56" width="12" height="44" rx="3" fill="#92400E" stroke={stroke} strokeWidth="4" />
          <rect x="26" y="60" width="68" height="26" fill="#38BDF8" stroke={stroke} strokeWidth="4" />
          <ellipse cx="42" cy="54" rx="14" ry="8" fill="#FFFFFF" stroke={stroke} strokeWidth="3.8" />
          <path d="M74 22 H92 L74 38 H92" fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // Medicine / Pill
    case 'n-6':
    case 's-8':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <g transform="rotate(-40 60 60)">
            <rect x="20" y="42" width="80" height="36" rx="18" fill="#FFFFFF" stroke={stroke} strokeWidth="4.5" />
            <path d="M60 42 H82 A18 18 0 0 1 82 78 H60 Z" fill="#EF4444" stroke={stroke} strokeWidth="4.5" />
            <line x1="60" y1="42" x2="60" y2="78" stroke={stroke} strokeWidth="4.5" />
          </g>
        </svg>
      );

    // Help now / Emergency siren
    case 's-1':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path d="M26 88 H94 L88 52 A28 28 0 0 0 32 52 Z" fill="#EF4444" stroke={stroke} strokeWidth="4.5" strokeLinejoin="round" />
          <rect x="18" y="86" width="84" height="14" rx="4" fill="#1F2937" stroke={stroke} strokeWidth="4" />
          <line x1="60" y1="46" x2="60" y2="66" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" />
          <circle cx="60" cy="76" r="4" fill="#FFFFFF" />
          <line x1="60" y1="12" x2="60" y2="24" stroke="#EF4444" strokeWidth="5" strokeLinecap="round" />
          <line x1="26" y1="22" x2="34" y2="31" stroke="#EF4444" strokeWidth="5" strokeLinecap="round" />
          <line x1="94" y1="22" x2="86" y2="31" stroke="#EF4444" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );

    // Quick chat speech bubble fallback
    default:
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path
            d="M60 22 C30 22 14 38 14 58 C14 70 22 81 36 87 L28 104 L52 92 C55 92 57 93 60 93 C90 93 106 77 106 58 C106 38 90 22 60 22 Z"
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

export const AAC_PICTOGRAM_IDS = new Set<string>([
  'ph-1',
  'ph-2',
  'ph-3',
  'ph-4',
  'ph-5',
  'ph-6',
  'ph-7',
  'ph-8',
  'ph-9',
  'ph-10',
  'ph-11',
  'ph-12',
  'c-5',
  'c-6',
  'c-8',
  'c-11',
  'n-1',
  'n-2',
  'n-3',
  'n-4',
  'n-5',
  'n-6',
  'f-1',
  'f-2',
  'pl-1',
  'pl-2',
  'pl-4',
  'pl-5',
  's-1',
  's-2',
  's-8',
]);
