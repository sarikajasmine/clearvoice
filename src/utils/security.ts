import {
  AppSettings,
  BackupPayload,
  CategoryColorRole,
  EmergencyContact,
  VocabCard,
  VocabCategory,
} from '../types';

const LOCKOUT_KEY = 'clearvoice_caregiver_lockout_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60_000;
const PBKDF2_ITERATIONS = 100_000;

const ALLOWED_COLOR_ROLES = new Set<CategoryColorRole>([
  'core',
  'phrases',
  'needs',
  'feelings',
  'people',
  'places',
  'safety',
  'custom',
]);

const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;

const MAX_IMAGE_DATA_URL_LEN = 350_000;
const MAX_CATEGORIES = 60;
const MAX_CARDS = 600;
const MAX_CONTACTS = 25;

export interface PinLockoutState {
  failedAttempts: number;
  lockedUntil: number;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,8}$/.test(pin.trim());
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Constant-time string comparison to avoid timing leaks on PIN hash checks.
 */
function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Hashes a caregiver PIN using Web Crypto PBKDF2-SHA256 with a random 16-byte salt.
 */
export async function hashCaregiverPin(
  pin: string,
  existingSaltBase64?: string
): Promise<{ hash: string; salt: string }> {
  const normalized = pin.trim();
  if (!isValidPinFormat(normalized)) {
    throw new Error('PIN must be 4 to 8 digits.');
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure cryptography is unavailable in this browser.');
  }

  const saltBytes = existingSaltBase64
    ? base64ToBytes(existingSaltBase64)
    : crypto.getRandomValues(new Uint8Array(16));

  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(normalized),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hash: bytesToBase64(new Uint8Array(derivedBits)),
    salt: existingSaltBase64 || bytesToBase64(saltBytes),
  };
}

export function hasConfiguredCaregiverPin(settings: AppSettings): boolean {
  return Boolean(
    (settings.caregiverPinHash && settings.caregiverPinSalt) ||
      (settings.caregiverPin && settings.caregiverPin.trim().length > 0)
  );
}

/**
 * Verifies a candidate PIN against the salted PBKDF2 hash (or legacy plaintext during migration).
 */
export async function verifyCaregiverPin(
  candidate: string,
  settings: AppSettings
): Promise<boolean> {
  const clean = candidate.trim();
  if (!clean) return false;

  if (settings.caregiverPinHash && settings.caregiverPinSalt) {
    try {
      const derived = await hashCaregiverPin(clean, settings.caregiverPinSalt);
      return timingSafeEqualStr(derived.hash, settings.caregiverPinHash);
    } catch {
      return false;
    }
  }

  if (settings.caregiverPin && settings.caregiverPin.trim().length > 0) {
    return timingSafeEqualStr(clean, settings.caregiverPin.trim());
  }

  return false;
}

export function readPinLockout(): PinLockoutState {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<PinLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
        ? Math.max(0, Math.floor(parsed.failedAttempts))
        : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && Number.isFinite(parsed.lockedUntil)
        ? Math.max(0, parsed.lockedUntil)
        : 0;
    if (lockedUntil > 0 && Date.now() >= lockedUntil) {
      localStorage.removeItem(LOCKOUT_KEY);
      return { failedAttempts: 0, lockedUntil: 0 };
    }
    return { failedAttempts, lockedUntil };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

export function recordFailedPinAttempt(): PinLockoutState {
  const current = readPinLockout();
  const nextAttempts = current.failedAttempts + 1;
  const nextState: PinLockoutState =
    nextAttempts >= MAX_FAILED_ATTEMPTS
      ? { failedAttempts: 0, lockedUntil: Date.now() + LOCKOUT_DURATION_MS }
      : { failedAttempts: nextAttempts, lockedUntil: 0 };
  try {
    localStorage.setItem(LOCKOUT_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage quota errors
  }
  return nextState;
}

export function clearPinLockout(): void {
  try {
    localStorage.removeItem(LOCKOUT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function remainingPinAttempts(state: PinLockoutState): number {
  return Math.max(0, MAX_FAILED_ATTEMPTS - state.failedAttempts);
}

/**
 * Only allows raster base64 data URLs (jpeg/jpg/png/webp). Blocks SVG, HTML, and javascript: URIs.
 */
export function sanitizeImageDataUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_DATA_URL_LEN) return undefined;
  if (!SAFE_IMAGE_DATA_URL_RE.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Produces a safe `tel:` href containing only digits and optional leading/inline `+`.
 */
export function sanitizePhoneHref(phone: unknown): string {
  if (typeof phone !== 'string') return '';
  const cleaned = phone.replace(/[^+\d]/g, '');
  if (!cleaned || cleaned.replace(/\D/g, '').length < 3) return '';
  return `tel:${cleaned}`;
}

/**
 * Produces a safe `sms:` href for a single phone number with URL-encoded body text.
 */
export function sanitizeSmsHref(phone: unknown, body: string): string {
  if (typeof phone !== 'string') return '';
  const cleaned = phone.replace(/[^+\d]/g, '');
  if (!cleaned || cleaned.replace(/\D/g, '').length < 3) return '';
  const encoded = encodeURIComponent(body.trim().slice(0, 400));
  return `sms:${cleaned}?&body=${encoded}`;
}

/**
 * Produces a safe `sms:` href targeting multiple emergency contacts at once (supported by mobile SMS apps).
 */
export function sanitizeSmsGroupHref(phones: unknown[], body: string): string {
  const cleanedList = phones
    .map((p) => (typeof p === 'string' ? p.replace(/[^+\d]/g, '') : ''))
    .filter((p) => p.replace(/\D/g, '').length >= 3);
  if (cleanedList.length === 0) return '';
  const unique = Array.from(new Set(cleanedList));
  const encoded = encodeURIComponent(body.trim().slice(0, 400));
  return `sms:${unique.join(',')}?&body=${encoded}`;
}

export function isValidPhoneInput(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 3 && digits.length <= 16 && /^[+\d\s().-]+$/.test(trimmed);
}

function clampString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function clampOptionalString(value: unknown, maxLen: number): string | undefined {
  const s = clampString(value, maxLen);
  return s ? s : undefined;
}

function sanitizeColorRole(value: unknown): CategoryColorRole {
  return typeof value === 'string' && ALLOWED_COLOR_ROLES.has(value as CategoryColorRole)
    ? (value as CategoryColorRole)
    : 'custom';
}

function sanitizeContacts(raw: unknown): EmergencyContact[] {
  if (!Array.isArray(raw)) return [];
  const out: EmergencyContact[] = [];
  for (let i = 0; i < Math.min(raw.length, MAX_CONTACTS); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = clampString(obj.name, 80);
    const phone = clampString(obj.phone, 32);
    if (!name || !phone || !isValidPhoneInput(phone)) continue;
    out.push({
      id: clampString(obj.id, 64) || `contact-${Date.now()}-${i}`,
      name,
      phone,
      relation: clampOptionalString(obj.relation, 60),
      isPrimary: Boolean(obj.isPrimary),
    });
  }
  if (out.length > 0 && !out.some((c) => c.isPrimary)) {
    out[0].isPrimary = true;
  }
  return out;
}

/**
 * Strips caregiver authentication credentials before writing a portable backup file.
 */
export function stripSensitiveSettingsForExport(settings: AppSettings): AppSettings {
  return {
    ...settings,
    caregiverPinEnabled: false,
    caregiverPin: '',
    caregiverPinHash: undefined,
    caregiverPinSalt: undefined,
  };
}

/**
 * Validates and sanitizes an imported JSON backup file while preserving the device's caregiver lock.
 */
export function sanitizeBackupPayload(
  raw: unknown,
  defaultSettings: AppSettings
): BackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('This file is not a valid ClearVoice board backup.');
  }
  const parsed = raw as Record<string, unknown>;
  if (
    parsed.app !== 'ClearVoice' ||
    !Array.isArray(parsed.categories) ||
    !Array.isArray(parsed.cards) ||
    !parsed.settings ||
    typeof parsed.settings !== 'object'
  ) {
    throw new Error('This file is not a valid ClearVoice board backup.');
  }

  const categories: VocabCategory[] = [];
  for (let i = 0; i < Math.min(parsed.categories.length, MAX_CATEGORIES); i += 1) {
    const item = parsed.categories[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = clampString(obj.id, 64);
    const label = clampString(obj.label, 80);
    if (!id || !label) continue;
    categories.push({
      id,
      label,
      labelTe: clampOptionalString(obj.labelTe, 100),
      colorRole: sanitizeColorRole(obj.colorRole),
      icon: clampString(obj.icon, 40) || 'star',
      order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : i,
      builtIn: Boolean(obj.builtIn),
    });
  }

  if (categories.length === 0) {
    throw new Error('Backup contains no valid vocabulary categories.');
  }

  const categoryIds = new Set(categories.map((c) => c.id));
  const fallbackCategoryId = categories[0].id;

  const cards: VocabCard[] = [];
  for (let i = 0; i < Math.min(parsed.cards.length, MAX_CARDS); i += 1) {
    const item = parsed.cards[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = clampString(obj.id, 64);
    const label = clampString(obj.label, 120);
    if (!id || !label) continue;
    const rawCatId = clampString(obj.categoryId, 64);
    const categoryId = categoryIds.has(rawCatId) ? rawCatId : fallbackCategoryId;
    cards.push({
      id,
      categoryId,
      label,
      labelTe: clampOptionalString(obj.labelTe, 160),
      spokenText: clampString(obj.spokenText, 300) || label,
      spokenTextTe: clampOptionalString(obj.spokenTextTe, 360),
      colorRole: sanitizeColorRole(obj.colorRole),
      icon: clampString(obj.icon, 40) || 'message-circle',
      imageDataUrl: sanitizeImageDataUrl(obj.imageDataUrl),
      hidden: Boolean(obj.hidden),
      pinned: Boolean(obj.pinned),
      isEmergency: Boolean(obj.isEmergency),
      order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : i,
    });
  }

  const s = parsed.settings as Record<string, unknown>;
  const contacts = sanitizeContacts(s.emergencyContacts);

  const safeSettings: AppSettings = {
    ...defaultSettings,
    appLanguage:
      s.appLanguage === 'en' || s.appLanguage === 'te' || s.appLanguage === 'bilingual'
        ? s.appLanguage
        : defaultSettings.appLanguage,
    themeMode:
      s.themeMode === 'light' || s.themeMode === 'dark' || s.themeMode === 'high-contrast'
        ? s.themeMode
        : defaultSettings.themeMode,
    gridDensity:
      s.gridDensity === 'xl' || s.gridDensity === 'lg' || s.gridDensity === 'md' || s.gridDensity === 'sm'
        ? s.gridDensity
        : defaultSettings.gridDensity,
    textScale:
      s.textScale === 'normal' || s.textScale === 'large' || s.textScale === 'xlarge'
        ? s.textScale
        : defaultSettings.textScale,
    cardVisualStyle:
      s.cardVisualStyle === 'symbol-text' ||
      s.cardVisualStyle === 'symbol-prominent' ||
      s.cardVisualStyle === 'text-only'
        ? s.cardVisualStyle
        : defaultSettings.cardVisualStyle,
    reducedMotion: Boolean(s.reducedMotion),
    dwellMs:
      typeof s.dwellMs === 'number' && s.dwellMs >= 0 && s.dwellMs <= 3000
        ? s.dwellMs
        : defaultSettings.dwellMs,
    tapDelayMs:
      typeof s.tapDelayMs === 'number' && s.tapDelayMs >= 0 && s.tapDelayMs <= 2000
        ? s.tapDelayMs
        : defaultSettings.tapDelayMs,
    scanMode:
      s.scanMode === 'off' || s.scanMode === 'manual'
        ? s.scanMode
        : defaultSettings.scanMode,
    scanSpeedMs:
      typeof s.scanSpeedMs === 'number' && s.scanSpeedMs >= 500 && s.scanSpeedMs <= 5000
        ? s.scanSpeedMs
        : defaultSettings.scanSpeedMs,
    scanAudioCue: typeof s.scanAudioCue === 'boolean' ? s.scanAudioCue : defaultSettings.scanAudioCue,
    voiceURI: clampString(s.voiceURI, 200),
    teluguVoice:
      s.teluguVoice === 'Kore' ||
      s.teluguVoice === 'Puck' ||
      s.teluguVoice === 'Charon' ||
      s.teluguVoice === 'Fenrir' ||
      s.teluguVoice === 'Zephyr'
        ? s.teluguVoice
        : defaultSettings.teluguVoice,
    speechRate:
      typeof s.speechRate === 'number' && s.speechRate >= 0.5 && s.speechRate <= 2
        ? s.speechRate
        : defaultSettings.speechRate,
    speechPitch:
      typeof s.speechPitch === 'number' && s.speechPitch >= 0.5 && s.speechPitch <= 2
        ? s.speechPitch
        : defaultSettings.speechPitch,
    speechVolume:
      typeof s.speechVolume === 'number' && s.speechVolume >= 0 && s.speechVolume <= 1
        ? s.speechVolume
        : defaultSettings.speechVolume,
    wordPauseMs:
      typeof s.wordPauseMs === 'number' && s.wordPauseMs >= 0 && s.wordPauseMs <= 1500
        ? s.wordPauseMs
        : defaultSettings.wordPauseMs,
    phrasePauseMs:
      typeof s.phrasePauseMs === 'number' && s.phrasePauseMs >= 0 && s.phrasePauseMs <= 3000
        ? s.phrasePauseMs
        : defaultSettings.phrasePauseMs,
    speakSlowly: typeof s.speakSlowly === 'boolean' ? s.speakSlowly : defaultSettings.speakSlowly,
    audioCuesEnabled:
      typeof s.audioCuesEnabled === 'boolean'
        ? s.audioCuesEnabled
        : defaultSettings.audioCuesEnabled,
    autoSpeakMode:
      s.autoSpeakMode === 'sentence' || s.autoSpeakMode === 'word' || s.autoSpeakMode === 'both'
        ? s.autoSpeakMode
        : defaultSettings.autoSpeakMode,
    emergencyMessage: clampString(s.emergencyMessage, 300) || defaultSettings.emergencyMessage,
    emergencyContactName: clampString(s.emergencyContactName, 80),
    emergencyContactPhone: clampString(s.emergencyContactPhone, 32),
    emergencyContacts: contacts,
    userDisplayName: clampString(s.userDisplayName, 80),
    // Never allow imported backup files to disable or override caregiver lock settings
    caregiverPinEnabled: false,
    caregiverPin: '',
    caregiverPinHash: undefined,
    caregiverPinSalt: undefined,
    caregiverAutoLockMin: defaultSettings.caregiverAutoLockMin,
  };

  return {
    app: 'ClearVoice',
    version: 1,
    exportedAt: clampString(parsed.exportedAt, 40) || new Date().toISOString(),
    categories,
    cards,
    settings: safeSettings,
  };
}
