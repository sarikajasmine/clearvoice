export type ViewId = 'board' | 'personalize' | 'settings' | 'evaluation';

export type CategoryColorRole =
  | 'core'
  | 'phrases'
  | 'needs'
  | 'feelings'
  | 'people'
  | 'places'
  | 'safety'
  | 'custom';

export type AppLanguage = 'en' | 'te' | 'bilingual';

export interface VocabCategory {
  id: string;
  label: string;
  labelTe?: string;
  colorRole: CategoryColorRole;
  icon: string;
  order: number;
  builtIn?: boolean;
}

export interface VocabCard {
  id: string;
  categoryId: string;
  label: string;
  labelTe?: string;
  spokenText: string;
  spokenTextTe?: string;
  colorRole: CategoryColorRole;
  icon: string;
  imageDataUrl?: string;
  hidden?: boolean;
  pinned?: boolean;
  isEmergency?: boolean;
  order: number;
}

export type ThemeMode = 'light' | 'dark' | 'high-contrast';
export type GridDensity = 'xl' | 'lg' | 'md' | 'sm';
export type TextScale = 'normal' | 'large' | 'xlarge';
export type CardVisualStyle = 'symbol-text' | 'symbol-prominent' | 'text-only';
export type AutoSpeakMode = 'sentence' | 'word' | 'both';
export type ScanMode = 'off' | 'manual';
export type TeluguVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relation?: string;
  isPrimary?: boolean;
}

export interface HelpCallAlertLog {
  id: string;
  triggeredAt: number;
  message: string;
  alertedContacts: { id: string; name: string; phone: string }[];
  responderId?: string;
  responderName?: string;
  responderPhone?: string;
  answeredAt?: number;
  status: 'alerting' | 'answered' | 'cancelled';
}

export interface AppSettings {
  appLanguage: AppLanguage;
  themeMode: ThemeMode;
  gridDensity: GridDensity;
  textScale: TextScale;
  cardVisualStyle: CardVisualStyle;
  reducedMotion: boolean;
  // Interaction methods
  dwellMs: number; // 0 = off
  tapDelayMs: number; // 0 = off
  scanMode: ScanMode;
  scanSpeedMs: number;
  scanAudioCue: boolean;
  // Speech output & pacing
  voiceURI: string;
  teluguVoice: TeluguVoiceName;
  speechRate: number;
  speechPitch: number;
  speechVolume: number;
  wordPauseMs: number;
  phrasePauseMs?: number;
  speakSlowly?: boolean;
  audioCuesEnabled?: boolean;
  autoSpeakMode: AutoSpeakMode;
  // Caregiver protection & emergency
  caregiverPinEnabled: boolean;
  caregiverPin: string;
  caregiverPinHash?: string;
  caregiverPinSalt?: string;
  caregiverAutoLockMin?: number;
  emergencyMessage: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContacts?: EmergencyContact[];
  userDisplayName: string;
}

export interface FaceGestureThresholds {
  blink: number;
  brow: number;
  jaw: number;
}

export interface MessageHistoryItem {
  id: string;
  text: string;
  teluguText?: string;
  transliteration?: string;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  teluguText?: string;
  transliteration?: string;
  lang: string;
  source: 'voice' | 'typed' | 'quick' | 'reply';
  timestamp: number;
}

export type DifficultyLevel = 'none' | 'some' | 'lot' | 'cannot';

export interface FunctionalScreening {
  seeing: DifficultyLevel;
  hearing: DifficultyLevel;
  communicating: DifficultyLevel;
  cognition: DifficultyLevel;
  fineMotor: DifficultyLevel;
  preferredLanguage: 'en' | 'te' | 'bilingual';
  barriers: string[];
  updatedAt: string;
}

export interface FivePChecklist {
  people: [boolean, boolean, boolean];
  products: [boolean, boolean, boolean];
  provision: [boolean, boolean, boolean];
  personnel: [boolean, boolean, boolean];
  policy: [boolean, boolean, boolean];
  notes: string;
  updatedAt: string;
}

export interface EvaluationRatings {
  findingWords: number; // 1-5
  motorComfort: number; // 1-5
  speechClarity: number; // 1-5
  independence: number; // 1-5
  caregiverEase: number; // 1-5
}

export interface ParticipationScores {
  home: number; // 1-5
  healthcare: number; // 1-5
  schoolWork: number; // 1-5
  community: number; // 1-5
  safety: number; // 1-5
}

export interface EvaluationSession {
  id: string;
  date: string;
  participantCode: string;
  sessionType: 'first-trial' | 'follow-up' | 'home-observation' | 'clinic-review';
  interactionMethod: string;
  needStatus?: 'met' | 'partially-met' | 'unmet';
  ratings: EvaluationRatings;
  baselineParticipation?: ParticipationScores;
  currentParticipation?: ParticipationScores;
  taskPrompt?: string;
  taskDurationSec?: number;
  taskTaps?: number;
  taskCompleted?: boolean;
  workedWell: string;
  needsImprovement: string;
  adjustmentsPlanned: string;
}

export interface ActiveTaskTrial {
  prompt: string;
  startedAt: number;
  taps: number;
}

export interface BackupPayload {
  app: 'ClearVoice';
  version: 1;
  exportedAt: string;
  categories: VocabCategory[];
  cards: VocabCard[];
  settings: AppSettings;
}
