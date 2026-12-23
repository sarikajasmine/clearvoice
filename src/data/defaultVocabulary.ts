import { AppSettings, CategoryColorRole, VocabCard, VocabCategory } from '../types';

export const CATEGORY_COLOR_META: Record<
  CategoryColorRole,
  {
    label: string;
    lightBg: string;
    lightBorder: string;
    lightText: string;
    darkBg: string;
    darkBorder: string;
    darkText: string;
  }
> = {
  core: {
    label: 'Indigo (Core)',
    lightBg: '#EEF2FF',
    lightBorder: '#C7D2FE',
    lightText: '#2A2575',
    darkBg: '#1E2242',
    darkBorder: '#3F488A',
    darkText: '#D7DCFF',
  },
  phrases: {
    label: 'Teal (Phrases)',
    lightBg: '#E6F4F4',
    lightBorder: '#9DD1D1',
    lightText: '#0C4D4D',
    darkBg: '#102F32',
    darkBorder: '#23666B',
    darkText: '#B9ECEA',
  },
  needs: {
    label: 'Amber (Needs)',
    lightBg: '#FEF4E4',
    lightBorder: '#EFC98E',
    lightText: '#7D3E04',
    darkBg: '#362611',
    darkBorder: '#7D541E',
    darkText: '#FCE0B2',
  },
  feelings: {
    label: 'Berry (Feelings)',
    lightBg: '#FCEBF2',
    lightBorder: '#E7B0C7',
    lightText: '#7E1E46',
    darkBg: '#381B29',
    darkBorder: '#7C3658',
    darkText: '#F8D0E1',
  },
  people: {
    label: 'Green (People)',
    lightBg: '#ECF6EE',
    lightBorder: '#A8D4B2',
    lightText: '#1A542B',
    darkBg: '#162F1D',
    darkBorder: '#2F6E42',
    darkText: '#C5EBD0',
  },
  places: {
    label: 'Blue (Places)',
    lightBg: '#ECF3FA',
    lightBorder: '#A9CBE8',
    lightText: '#18446C',
    darkBg: '#16283B',
    darkBorder: '#2F5B88',
    darkText: '#C5DEF6',
  },
  safety: {
    label: 'Red (Health & Safety)',
    lightBg: '#FDECEC',
    lightBorder: '#EBB1B3',
    lightText: '#8C1D20',
    darkBg: '#361618',
    darkBorder: '#8A3035',
    darkText: '#FBC8CA',
  },
  custom: {
    label: 'Violet (Custom)',
    lightBg: '#F2EEFA',
    lightBorder: '#CBBDE7',
    lightText: '#442A7A',
    darkBg: '#271D3D',
    darkBorder: '#5B408F',
    darkText: '#DECFF8',
  },
};

export const ICON_OPTIONS: { key: string; label: string }[] = [
  { key: 'user', label: 'Person' },
  { key: 'users', label: 'People' },
  { key: 'heart', label: 'Heart' },
  { key: 'hand', label: 'Hand' },
  { key: 'help-circle', label: 'Help' },
  { key: 'check', label: 'Yes / Check' },
  { key: 'x', label: 'No / Stop' },
  { key: 'clock', label: 'Wait / Time' },
  { key: 'arrow-right', label: 'Go' },
  { key: 'arrow-left', label: 'Come / Back' },
  { key: 'plus', label: 'More' },
  { key: 'repeat', label: 'Again' },
  { key: 'thumbs-up', label: 'Good' },
  { key: 'thumbs-down', label: 'Bad' },
  { key: 'droplet', label: 'Water' },
  { key: 'utensils', label: 'Food' },
  { key: 'coffee', label: 'Drink' },
  { key: 'bed', label: 'Rest / Sleep' },
  { key: 'bath', label: 'Bathroom' },
  { key: 'pill', label: 'Medicine' },
  { key: 'thermometer', label: 'Hot / Cold' },
  { key: 'smile', label: 'Happy' },
  { key: 'frown', label: 'Sad' },
  { key: 'alert-triangle', label: 'Alert / Pain' },
  { key: 'bell', label: 'Call' },
  { key: 'phone', label: 'Phone' },
  { key: 'home', label: 'Home' },
  { key: 'hospital', label: 'Clinic / Hospital' },
  { key: 'sun', label: 'Outside / Day' },
  { key: 'moon', label: 'Night' },
  { key: 'book-open', label: 'School / Read' },
  { key: 'briefcase', label: 'Work' },
  { key: 'shopping-bag', label: 'Market / Shop' },
  { key: 'shield-alert', label: 'Emergency' },
  { key: 'stethoscope', label: 'Doctor' },
  { key: 'activity', label: 'Breathing / Health' },
  { key: 'message-circle', label: 'Phrase' },
  { key: 'star', label: 'Favorite' },
  { key: 'volume-2', label: 'Speak' },
  { key: 'music', label: 'Music' },
  { key: 'glasses', label: 'Glasses' },
  { key: 'shirt', label: 'Clothes' },
  { key: 'map-pin', label: 'Place' },
  { key: 'wind', label: 'Air / Cold' },
  { key: 'flame', label: 'Warm / Hot' },
  { key: 'battery-low', label: 'Tired' },
  { key: 'ear', label: 'Listen' },
  { key: 'eye', label: 'Look / See' },
];

export const DEFAULT_CATEGORIES: VocabCategory[] = [
  { id: 'phrases', label: 'Quick Phrases', colorRole: 'phrases', icon: 'message-circle', order: 0, builtIn: true },
  { id: 'core', label: 'Core Words', colorRole: 'core', icon: 'hand', order: 1, builtIn: true },
  { id: 'needs', label: 'Daily Needs', colorRole: 'needs', icon: 'droplet', order: 2, builtIn: true },
  { id: 'feelings', label: 'Feelings', colorRole: 'feelings', icon: 'smile', order: 3, builtIn: true },
  { id: 'people', label: 'People', colorRole: 'people', icon: 'users', order: 4, builtIn: true },
  { id: 'places', label: 'Places', colorRole: 'places', icon: 'home', order: 5, builtIn: true },
  { id: 'safety', label: 'Health & Safety', colorRole: 'safety', icon: 'shield-alert', order: 6, builtIn: true },
  { id: 'custom', label: 'My Words', colorRole: 'custom', icon: 'star', order: 7, builtIn: true },
];

export const DEFAULT_CARDS: VocabCard[] = [
  // Quick Phrases
  { id: 'ph-1', categoryId: 'phrases', label: 'Please speak slowly', spokenText: 'Please speak slowly so I can follow.', colorRole: 'phrases', icon: 'clock', order: 0, pinned: true },
  { id: 'ph-2', categoryId: 'phrases', label: 'Wait a moment', spokenText: 'Please wait a moment while I reply.', colorRole: 'phrases', icon: 'hand', order: 1, pinned: true },
  { id: 'ph-3', categoryId: 'phrases', label: 'I need water', spokenText: 'I need a glass of water, please.', colorRole: 'phrases', icon: 'droplet', order: 2 },
  { id: 'ph-4', categoryId: 'phrases', label: 'Yes, please', spokenText: 'Yes, please.', colorRole: 'phrases', icon: 'check', order: 3 },
  { id: 'ph-5', categoryId: 'phrases', label: 'No, thank you', spokenText: 'No, thank you.', colorRole: 'phrases', icon: 'x', order: 4 },
  { id: 'ph-6', categoryId: 'phrases', label: 'Please help me', spokenText: 'Excuse me, could you please help me?', colorRole: 'phrases', icon: 'help-circle', order: 5 },
  { id: 'ph-7', categoryId: 'phrases', label: 'Thank you', spokenText: 'Thank you very much.', colorRole: 'phrases', icon: 'heart', order: 6 },
  { id: 'ph-8', categoryId: 'phrases', label: 'I did not understand', spokenText: 'I did not understand. Could you repeat that?', colorRole: 'phrases', icon: 'repeat', order: 7 },
  { id: 'ph-9', categoryId: 'phrases', label: 'Need the bathroom', spokenText: 'I need to use the bathroom, please.', colorRole: 'phrases', icon: 'bath', order: 8 },
  { id: 'ph-10', categoryId: 'phrases', label: 'I am ready', spokenText: 'I am ready now.', colorRole: 'phrases', icon: 'thumbs-up', order: 9 },
  { id: 'ph-11', categoryId: 'phrases', label: 'Hello', spokenText: 'Hello, how are you?', colorRole: 'phrases', icon: 'message-circle', order: 10 },
  { id: 'ph-12', categoryId: 'phrases', label: 'Goodbye', spokenText: 'Goodbye, see you soon.', colorRole: 'phrases', icon: 'arrow-right', order: 11 },

  // Core Words
  { id: 'c-1', categoryId: 'core', label: 'I', spokenText: 'I', colorRole: 'core', icon: 'user', order: 0 },
  { id: 'c-2', categoryId: 'core', label: 'You', spokenText: 'you', colorRole: 'core', icon: 'users', order: 1 },
  { id: 'c-3', categoryId: 'core', label: 'Want', spokenText: 'want', colorRole: 'core', icon: 'hand', order: 2 },
  { id: 'c-4', categoryId: 'core', label: 'Need', spokenText: 'need', colorRole: 'core', icon: 'alert-triangle', order: 3 },
  { id: 'c-5', categoryId: 'core', label: 'Yes', spokenText: 'yes', colorRole: 'core', icon: 'check', order: 4 },
  { id: 'c-6', categoryId: 'core', label: 'No', spokenText: 'no', colorRole: 'core', icon: 'x', order: 5 },
  { id: 'c-7', categoryId: 'core', label: 'Please', spokenText: 'please', colorRole: 'core', icon: 'heart', order: 6 },
  { id: 'c-8', categoryId: 'core', label: 'Help', spokenText: 'help', colorRole: 'core', icon: 'help-circle', order: 7 },
  { id: 'c-9', categoryId: 'core', label: 'More', spokenText: 'more', colorRole: 'core', icon: 'plus', order: 8 },
  { id: 'c-10', categoryId: 'core', label: 'Stop', spokenText: 'stop', colorRole: 'core', icon: 'shield-alert', order: 9 },
  { id: 'c-11', categoryId: 'core', label: 'Wait', spokenText: 'wait', colorRole: 'core', icon: 'clock', order: 10 },
  { id: 'c-12', categoryId: 'core', label: 'Go', spokenText: 'go', colorRole: 'core', icon: 'arrow-right', order: 11 },
  { id: 'c-13', categoryId: 'core', label: 'Come', spokenText: 'come here', colorRole: 'core', icon: 'arrow-left', order: 12 },
  { id: 'c-14', categoryId: 'core', label: 'Good', spokenText: 'good', colorRole: 'core', icon: 'thumbs-up', order: 13 },
  { id: 'c-15', categoryId: 'core', label: 'Not good', spokenText: 'not good', colorRole: 'core', icon: 'thumbs-down', order: 14 },
  { id: 'c-16', categoryId: 'core', label: 'Again', spokenText: 'again', colorRole: 'core', icon: 'repeat', order: 15 },
  { id: 'c-17', categoryId: 'core', label: 'Look', spokenText: 'look', colorRole: 'core', icon: 'eye', order: 16 },
  { id: 'c-18', categoryId: 'core', label: 'Finished', spokenText: 'all done', colorRole: 'core', icon: 'check', order: 17 },

  // Daily Needs
  { id: 'n-1', categoryId: 'needs', label: 'Water', spokenText: 'water', colorRole: 'needs', icon: 'droplet', order: 0 },
  { id: 'n-2', categoryId: 'needs', label: 'Food', spokenText: 'food', colorRole: 'needs', icon: 'utensils', order: 1 },
  { id: 'n-3', categoryId: 'needs', label: 'Hot drink', spokenText: 'tea or warm drink', colorRole: 'needs', icon: 'coffee', order: 2 },
  { id: 'n-4', categoryId: 'needs', label: 'Bathroom', spokenText: 'bathroom', colorRole: 'needs', icon: 'bath', order: 3 },
  { id: 'n-5', categoryId: 'needs', label: 'Rest', spokenText: 'I want to rest', colorRole: 'needs', icon: 'bed', order: 4 },
  { id: 'n-6', categoryId: 'needs', label: 'Medicine', spokenText: 'my medicine', colorRole: 'needs', icon: 'pill', order: 5 },
  { id: 'n-7', categoryId: 'needs', label: 'Too cold', spokenText: 'I am cold', colorRole: 'needs', icon: 'wind', order: 6 },
  { id: 'n-8', categoryId: 'needs', label: 'Too hot', spokenText: 'I am hot', colorRole: 'needs', icon: 'flame', order: 7 },
  { id: 'n-9', categoryId: 'needs', label: 'Glasses', spokenText: 'my glasses', colorRole: 'needs', icon: 'glasses', order: 8 },
  { id: 'n-10', categoryId: 'needs', label: 'Clothes', spokenText: 'change of clothes', colorRole: 'needs', icon: 'shirt', order: 9 },
  { id: 'n-11', categoryId: 'needs', label: 'Phone', spokenText: 'my phone', colorRole: 'needs', icon: 'phone', order: 10 },
  { id: 'n-12', categoryId: 'needs', label: 'Blanket', spokenText: 'a blanket, please', colorRole: 'needs', icon: 'moon', order: 11 },

  // Feelings
  { id: 'f-1', categoryId: 'feelings', label: 'Happy', spokenText: 'I feel happy', colorRole: 'feelings', icon: 'smile', order: 0 },
  { id: 'f-2', categoryId: 'feelings', label: 'Sad', spokenText: 'I feel sad', colorRole: 'feelings', icon: 'frown', order: 1 },
  { id: 'f-3', categoryId: 'feelings', label: 'Tired', spokenText: 'I feel tired', colorRole: 'feelings', icon: 'battery-low', order: 2 },
  { id: 'f-4', categoryId: 'feelings', label: 'Calm', spokenText: 'I feel calm', colorRole: 'feelings', icon: 'sun', order: 3 },
  { id: 'f-5', categoryId: 'feelings', label: 'Scared', spokenText: 'I feel scared', colorRole: 'feelings', icon: 'alert-triangle', order: 4 },
  { id: 'f-6', categoryId: 'feelings', label: 'Frustrated', spokenText: 'I feel frustrated', colorRole: 'feelings', icon: 'thumbs-down', order: 5 },
  { id: 'f-7', categoryId: 'feelings', label: 'Unwell', spokenText: 'I feel sick', colorRole: 'feelings', icon: 'thermometer', order: 6 },
  { id: 'f-8', categoryId: 'feelings', label: 'Sorry', spokenText: 'I am sorry', colorRole: 'feelings', icon: 'heart', order: 7 },
  { id: 'f-9', categoryId: 'feelings', label: 'Comfortable', spokenText: 'I am comfortable', colorRole: 'feelings', icon: 'thumbs-up', order: 8 },
  { id: 'f-10', categoryId: 'feelings', label: 'Lonely', spokenText: 'I would like company', colorRole: 'feelings', icon: 'users', order: 9 },

  // People
  { id: 'p-1', categoryId: 'people', label: 'Caregiver', spokenText: 'my caregiver', colorRole: 'people', icon: 'user', order: 0 },
  { id: 'p-2', categoryId: 'people', label: 'Family', spokenText: 'my family', colorRole: 'people', icon: 'users', order: 1 },
  { id: 'p-3', categoryId: 'people', label: 'Doctor', spokenText: 'the doctor', colorRole: 'people', icon: 'stethoscope', order: 2 },
  { id: 'p-4', categoryId: 'people', label: 'Nurse', spokenText: 'the nurse', colorRole: 'people', icon: 'activity', order: 3 },
  { id: 'p-5', categoryId: 'people', label: 'Friend', spokenText: 'my friend', colorRole: 'people', icon: 'smile', order: 4 },
  { id: 'p-6', categoryId: 'people', label: 'Mother', spokenText: 'Mom', colorRole: 'people', icon: 'heart', order: 5 },
  { id: 'p-7', categoryId: 'people', label: 'Father', spokenText: 'Dad', colorRole: 'people', icon: 'user', order: 6 },
  { id: 'p-8', categoryId: 'people', label: 'Teacher', spokenText: 'my teacher', colorRole: 'people', icon: 'book-open', order: 7 },

  // Places
  { id: 'pl-1', categoryId: 'places', label: 'Home', spokenText: 'home', colorRole: 'places', icon: 'home', order: 0 },
  { id: 'pl-2', categoryId: 'places', label: 'Clinic', spokenText: 'the clinic', colorRole: 'places', icon: 'hospital', order: 1 },
  { id: 'pl-3', categoryId: 'places', label: 'Outside', spokenText: 'outside', colorRole: 'places', icon: 'sun', order: 2 },
  { id: 'pl-4', categoryId: 'places', label: 'Bedroom', spokenText: 'the bedroom', colorRole: 'places', icon: 'bed', order: 3 },
  { id: 'pl-5', categoryId: 'places', label: 'Kitchen', spokenText: 'the kitchen', colorRole: 'places', icon: 'utensils', order: 4 },
  { id: 'pl-6', categoryId: 'places', label: 'School', spokenText: 'school', colorRole: 'places', icon: 'book-open', order: 5 },
  { id: 'pl-7', categoryId: 'places', label: 'Work', spokenText: 'work', colorRole: 'places', icon: 'briefcase', order: 6 },
  { id: 'pl-8', categoryId: 'places', label: 'Market', spokenText: 'the market', colorRole: 'places', icon: 'shopping-bag', order: 7 },

  // Health & Safety
  { id: 's-1', categoryId: 'safety', label: 'Help now', spokenText: 'Please help me right now.', colorRole: 'safety', icon: 'shield-alert', order: 0, isEmergency: true },
  { id: 's-2', categoryId: 'safety', label: 'I am in pain', spokenText: 'I am in pain. Please check on me.', colorRole: 'safety', icon: 'alert-triangle', order: 1, isEmergency: true },
  { id: 's-3', categoryId: 'safety', label: 'Trouble breathing', spokenText: 'I am having trouble breathing.', colorRole: 'safety', icon: 'activity', order: 2, isEmergency: true },
  { id: 's-4', categoryId: 'safety', label: 'Call caregiver', spokenText: 'Please call my caregiver.', colorRole: 'safety', icon: 'phone', order: 3, isEmergency: true },
  { id: 's-5', categoryId: 'safety', label: 'I feel dizzy', spokenText: 'I feel dizzy and need to sit down.', colorRole: 'safety', icon: 'thermometer', order: 4 },
  { id: 's-6', categoryId: 'safety', label: 'I fell', spokenText: 'I fell and need assistance.', colorRole: 'safety', icon: 'bell', order: 5, isEmergency: true },
  { id: 's-7', categoryId: 'safety', label: 'Need my doctor', spokenText: 'I need to see a doctor.', colorRole: 'safety', icon: 'stethoscope', order: 6 },
  { id: 's-8', categoryId: 'safety', label: 'Allergic reaction', spokenText: 'I think I am having an allergic reaction.', colorRole: 'safety', icon: 'pill', order: 7, isEmergency: true },

  // Custom starter example (easy to edit/delete)
  { id: 'cu-1', categoryId: 'custom', label: 'Music please', spokenText: 'Could we play some music?', colorRole: 'custom', icon: 'music', order: 0 },
  { id: 'cu-2', categoryId: 'custom', label: 'Speak louder', spokenText: 'Could you please speak a little louder?', colorRole: 'custom', icon: 'ear', order: 1 },
];

export const TELUGU_VOICE_OPTIONS: { id: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr'; label: string }[] = [
  { id: 'Kore', label: 'Kore (Warm & clear)' },
  { id: 'Zephyr', label: 'Zephyr (Soft & calm)' },
  { id: 'Puck', label: 'Puck (Bright & friendly)' },
  { id: 'Charon', label: 'Charon (Steady & deep)' },
  { id: 'Fenrir', label: 'Fenrir (Strong & direct)' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  appLanguage: 'bilingual',
  themeMode: 'light',
  gridDensity: 'lg',
  textScale: 'large',
  cardVisualStyle: 'symbol-text',
  reducedMotion: false,
  dwellMs: 0,
  tapDelayMs: 0,
  scanMode: 'off',
  scanSpeedMs: 1600,
  scanAudioCue: true,
  voiceURI: '',
  teluguVoice: 'Kore',
  speechRate: 0.9,
  speechPitch: 1.0,
  speechVolume: 1.0,
  wordPauseMs: 0,
  phrasePauseMs: 0,
  speakSlowly: false,
  audioCuesEnabled: false,
  autoSpeakMode: 'both',
  caregiverPinEnabled: false,
  caregiverPin: '',
  caregiverAutoLockMin: 5,
  emergencyMessage: 'I need assistance right away. Please come help me.',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContacts: [],
  userDisplayName: '',
};

/**
 * Exact 7 bilingual quick-communication cards used by Face Gesture Mode.
 */
export interface FaceModeCard {
  id: string;
  en: string;
  te: string;
  icon: string;
  colorRole: CategoryColorRole;
  isEmergency?: boolean;
}

export const FACE_MODE_CARDS: FaceModeCard[] = [
  { id: 'fm-pain', en: 'I am in pain', te: 'నాకు నొప్పిగా ఉంది', icon: 'alert-triangle', colorRole: 'safety' },
  { id: 'fm-water', en: 'I need water', te: 'నాకు నీళ్లు కావాలి', icon: 'droplet', colorRole: 'needs' },
  { id: 'fm-toilet', en: 'I need the toilet', te: 'నేను టాయిలెట్‌కి వెళ్లాలి', icon: 'bath', colorRole: 'needs' },
  { id: 'fm-help', en: 'Please help me', te: 'దయచేసి నాకు సహాయం చేయండి', icon: 'help-circle', colorRole: 'phrases' },
  { id: 'fm-medicine', en: 'I need my medicine', te: 'నాకు మందు కావాలి', icon: 'pill', colorRole: 'needs' },
  { id: 'fm-family', en: 'Call my family', te: 'నా కుటుంబ సభ్యులను పిలవండి', icon: 'users', colorRole: 'people' },
  {
    id: 'fm-emergency',
    en: 'Emergency: I need help now',
    te: 'అత్యవసరం, నాకు వెంటనే సహాయం కావాలి',
    icon: 'shield-alert',
    colorRole: 'safety',
    isEmergency: true,
  },
];

export const EVALUATION_TASK_PROMPTS: string[] = [
  'Ask for a glass of water',
  'Tell someone you are cold',
  'Say please speak slowly',
  'Ask to use the bathroom',
  'Express that you feel tired',
  'Ask someone to call your caregiver',
  'Build a 3-word sentence using Core Words',
];
