import {
  DEFAULT_CARDS,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
} from '../data/defaultVocabulary';
import {
  AppSettings,
  BackupPayload,
  ChatMessage,
  EvaluationSession,
  FivePChecklist,
  FunctionalScreening,
  HelpCallAlertLog,
  MessageHistoryItem,
  VocabCard,
  VocabCategory,
} from '../types';
import {
  sanitizeBackupPayload,
  sanitizeImageDataUrl,
  stripSensitiveSettingsForExport,
} from './security';

const KEYS = {
  categories: 'clearvoice_categories_v1',
  cards: 'clearvoice_cards_v1',
  settings: 'clearvoice_settings_v1',
  history: 'clearvoice_history_v1',
  chatMessages: 'clearvoice_chat_messages_v1',
  evaluations: 'clearvoice_evaluations_v1',
  screening: 'clearvoice_rata_screening_v1',
  fiveP: 'clearvoice_5p_checklist_v1',
  helpCallLogs: 'clearvoice_help_call_logs_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadCategories(): VocabCategory[] {
  const saved = safeRead<VocabCategory[] | null>(KEYS.categories, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_CATEGORIES;
}

export function saveCategories(categories: VocabCategory[]): boolean {
  return safeWrite(KEYS.categories, categories);
}

export function loadCards(): VocabCard[] {
  const saved = safeRead<VocabCard[] | null>(KEYS.cards, null);
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_CARDS;
  return saved.map((card) => {
    if (card.imageDataUrl) {
      if (card.imageDataUrl.startsWith('/src/assets/images/phrase_')) {
        return { ...card, imageDataUrl: undefined };
      }
      return { ...card, imageDataUrl: sanitizeImageDataUrl(card.imageDataUrl) };
    }
    return card;
  });
}

export function saveCards(cards: VocabCard[]): boolean {
  return safeWrite(KEYS.cards, cards);
}

export function loadSettings(): AppSettings {
  const saved = safeRead<Partial<AppSettings> | null>(KEYS.settings, null);
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  if ((merged.scanMode as string) === 'auto') {
    merged.scanMode = 'off';
  }
  if (!Array.isArray(merged.emergencyContacts) || merged.emergencyContacts.length === 0) {
    const legacyName = merged.emergencyContactName?.trim() || '';
    const legacyPhone = merged.emergencyContactPhone?.trim() || '';
    if (legacyName || legacyPhone) {
      merged.emergencyContacts = [
        {
          id: 'contact-primary',
          name: legacyName || 'Caregiver',
          phone: legacyPhone,
          isPrimary: true,
        },
      ];
    } else {
      merged.emergencyContacts = [];
    }
  }
  return merged;
}

export function saveSettings(settings: AppSettings): boolean {
  return safeWrite(KEYS.settings, settings);
}

export const MAX_HISTORY_ITEMS = 30;

export function loadHistory(): MessageHistoryItem[] {
  const saved = safeRead<MessageHistoryItem[] | null>(KEYS.history, null);
  return Array.isArray(saved) ? saved.slice(0, MAX_HISTORY_ITEMS) : [];
}

export function saveHistory(history: MessageHistoryItem[]): boolean {
  return safeWrite(KEYS.history, history.slice(0, MAX_HISTORY_ITEMS));
}

export function loadChatMessages(): ChatMessage[] {
  const saved = safeRead<Array<Omit<ChatMessage, 'sender'> & { sender?: string }> | null>(
    KEYS.chatMessages,
    null
  );
  if (!Array.isArray(saved)) return [];
  return saved.map((msg) => ({
    ...msg,
    sender: msg.sender === 'user' ? 'user' : 'assistant',
  }));
}

export function saveChatMessages(messages: ChatMessage[]): boolean {
  return safeWrite(KEYS.chatMessages, messages.slice(-100));
}

export function loadEvaluations(): EvaluationSession[] {
  const saved = safeRead<EvaluationSession[] | null>(KEYS.evaluations, null);
  return Array.isArray(saved) ? saved : [];
}

export function saveEvaluations(sessions: EvaluationSession[]): boolean {
  return safeWrite(KEYS.evaluations, sessions);
}

export function loadHelpCallLogs(): HelpCallAlertLog[] {
  const saved = safeRead<HelpCallAlertLog[] | null>(KEYS.helpCallLogs, null);
  return Array.isArray(saved) ? saved : [];
}

export function saveHelpCallLogs(logs: HelpCallAlertLog[]): boolean {
  return safeWrite(KEYS.helpCallLogs, logs.slice(0, 25));
}

export const DEFAULT_SCREENING: FunctionalScreening = {
  seeing: 'none',
  hearing: 'none',
  communicating: 'lot',
  cognition: 'none',
  fineMotor: 'none',
  preferredLanguage: 'bilingual',
  barriers: [],
  updatedAt: '',
};

export function loadScreening(): FunctionalScreening {
  const saved = safeRead<Partial<FunctionalScreening> | null>(KEYS.screening, null);
  return { ...DEFAULT_SCREENING, ...(saved || {}) };
}

export function saveScreening(screening: FunctionalScreening): boolean {
  return safeWrite(KEYS.screening, screening);
}

export const DEFAULT_FIVE_P: FivePChecklist = {
  people: [false, false, false],
  products: [false, false, false],
  provision: [false, false, false],
  personnel: [false, false, false],
  policy: [false, false, false],
  notes: '',
  updatedAt: '',
};

export function loadFiveP(): FivePChecklist {
  const saved = safeRead<Partial<FivePChecklist> | null>(KEYS.fiveP, null);
  return { ...DEFAULT_FIVE_P, ...(saved || {}) };
}

export function saveFiveP(data: FivePChecklist): boolean {
  return safeWrite(KEYS.fiveP, data);
}

export function exportATAReportJSON(
  screening: FunctionalScreening,
  sessions: EvaluationSession[],
  fiveP: FivePChecklist
): void {
  const payload = {
    app: 'ClearVoice',
    framework: 'WHO ATA Toolkit (rATA · ATA-I · ATA-C / GATE 5P)',
    exportedAt: new Date().toISOString(),
    functionalScreening: screening,
    impactEvaluations: sessions,
    fivePReadiness: fiveP,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clearvoice-ata-report-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function createBackupFile(
  categories: VocabCategory[],
  cards: VocabCard[],
  settings: AppSettings
): void {
  const payload: BackupPayload = {
    app: 'ClearVoice',
    version: 1,
    exportedAt: new Date().toISOString(),
    categories,
    cards,
    settings: stripSensitiveSettingsForExport(settings),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `clearvoice-board-${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseBackupFile(text: string): BackupPayload {
  if (text.length > 5_000_000) {
    throw new Error('This backup file is too large to import safely.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  return sanitizeBackupPayload(parsed, DEFAULT_SETTINGS);
}

export function exportEvaluationsCSV(sessions: EvaluationSession[]): void {
  const headers = [
    'Date',
    'Participant Code',
    'Session Type',
    'Need Status',
    'Interaction Method',
    'Finding Words (1-5)',
    'Motor Comfort (1-5)',
    'Speech Clarity (1-5)',
    'Independence (1-5)',
    'Caregiver Ease (1-5)',
    'Home Before',
    'Home With Tool',
    'Clinic Before',
    'Clinic With Tool',
    'School/Work Before',
    'School/Work With Tool',
    'Community Before',
    'Community With Tool',
    'Safety Before',
    'Safety With Tool',
    'Task Prompt',
    'Task Duration (sec)',
    'Task Taps',
    'Task Completed',
    'Worked Well',
    'Needs Improvement',
    'Adjustments Planned',
  ];
  const escape = (val: unknown) => {
    const raw = String(val ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  const rows = sessions.map((s) =>
    [
      s.date,
      s.participantCode,
      s.sessionType,
      s.needStatus || '',
      s.interactionMethod,
      s.ratings.findingWords,
      s.ratings.motorComfort,
      s.ratings.speechClarity,
      s.ratings.independence,
      s.ratings.caregiverEase,
      s.baselineParticipation?.home ?? '',
      s.currentParticipation?.home ?? '',
      s.baselineParticipation?.healthcare ?? '',
      s.currentParticipation?.healthcare ?? '',
      s.baselineParticipation?.schoolWork ?? '',
      s.currentParticipation?.schoolWork ?? '',
      s.baselineParticipation?.community ?? '',
      s.currentParticipation?.community ?? '',
      s.baselineParticipation?.safety ?? '',
      s.currentParticipation?.safety ?? '',
      s.taskPrompt || '',
      s.taskDurationSec ?? '',
      s.taskTaps ?? '',
      s.taskCompleted === undefined ? '' : s.taskCompleted ? 'Yes' : 'No',
      s.workedWell,
      s.needsImprovement,
      s.adjustmentsPlanned,
    ]
      .map(escape)
      .join(',')
  );
  const csv = [headers.map(escape).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clearvoice-ata-evaluations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Downscales a caregiver-uploaded image to fit comfortably in offline localStorage.
 */
const ALLOWED_IMAGE_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;

export function resizeImageToDataUrl(file: File, maxSize = 260): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_UPLOAD_TYPES.has(file.type)) {
      reject(new Error('Please choose a JPG, PNG, or WebP image file.'));
      return;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      reject(new Error('Please choose an image smaller than 5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Could not load file'));
    reader.readAsDataURL(file);
  });
}

export function clearTranscriptStorage(): void {
  try {
    localStorage.removeItem(KEYS.chatMessages);
    localStorage.removeItem(KEYS.history);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllClearVoiceStorage(): void {
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem('clearvoice_caregiver_lockout_v1');
  } catch {
    // Ignore storage errors
  }
}

export function estimateStorageKB(): number {
  try {
    let total = 0;
    Object.values(KEYS).forEach((k) => {
      const v = localStorage.getItem(k);
      if (v) total += v.length * 2;
    });
    return Math.round(total / 1024);
  } catch {
    return 0;
  }
}
