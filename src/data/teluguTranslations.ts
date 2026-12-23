import type { AppLanguage, VocabCard, VocabCategory } from '../types';

export const CATEGORY_TELUGU: Record<string, string> = {
  phrases: 'త్వరిత వాక్యాలు',
  core: 'ప్రధాన పదాలు',
  needs: 'రోజువారీ అవసరాలు',
  feelings: 'భావాలు',
  people: 'వ్యక్తులు',
  places: 'స్థలాలు',
  safety: 'ఆరోగ్యం & భద్రత',
  custom: 'నా పదాలు',
};

export const CARD_TELUGU: Record<string, { label: string; spoken: string }> = {
  // Quick Phrases
  'ph-1': { label: 'దయచేసి నెమ్మదిగా చెప్పండి', spoken: 'దయచేసి నెమ్మదిగా చెప్పండి, నాకు అర్థమవుతుంది.' },
  'ph-2': { label: 'ఒక్క నిమిషం ఆగండి', spoken: 'దయచేసి ఒక్క నిమిషం ఆగండి, నేను సమాధానం ఇస్తాను.' },
  'ph-3': { label: 'నాకు నీళ్ళు కావాలి', spoken: 'దయచేసి నాకు ఒక గ్లాసు నీళ్ళు ఇవ్వండి.' },
  'ph-4': { label: 'అవును, దయచేసి', spoken: 'అవును, దయచేసి.' },
  'ph-5': { label: 'వద్దు, ధన్యవాదాలు', spoken: 'వద్దు, ధన్యవాదాలు.' },
  'ph-6': { label: 'దయచేసి సహాయం చేయండి', spoken: 'క్షమించండి, దయచేసి నాకు సహాయం చేస్తారా?' },
  'ph-7': { label: 'ధన్యవాదాలు', spoken: 'మీకు చాలా ధన్యవాదాలు.' },
  'ph-8': { label: 'నాకు అర్థం కాలేదు', spoken: 'నాకు అర్థం కాలేదు. మళ్ళీ చెబుతారా?' },
  'ph-9': { label: 'బాత్‌రూమ్ కావాలి', spoken: 'దయచేసి నేను బాత్‌రూమ్‌కు వెళ్ళాలి.' },
  'ph-10': { label: 'నేను సిద్ధంగా ఉన్నాను', spoken: 'నేను ఇప్పుడు సిద్ధంగా ఉన్నాను.' },
  'ph-11': { label: 'నమస్కారం', spoken: 'నమస్కారం, మీరు ఎలా ఉన్నారు?' },
  'ph-12': { label: 'వెళ్తున్నాను / బై', spoken: 'బై, మళ్ళీ కలుద్దాం.' },

  // Core Words
  'c-1': { label: 'నేను', spoken: 'నేను' },
  'c-2': { label: 'మీరు', spoken: 'మీరు' },
  'c-3': { label: 'కావాలి', spoken: 'కావాలి' },
  'c-4': { label: 'అవసరం', spoken: 'అవసరం ఉంది' },
  'c-5': { label: 'అవును', spoken: 'అవును' },
  'c-6': { label: 'కాదు / వద్దు', spoken: 'వద్దు' },
  'c-7': { label: 'దయచేసి', spoken: 'దయచేసి' },
  'c-8': { label: 'సహాయం', spoken: 'సహాయం' },
  'c-9': { label: 'ఇంకా కావాలి', spoken: 'ఇంకా కావాలి' },
  'c-10': { label: 'ఆగండి / ఆపండి', spoken: 'ఆపండి' },
  'c-11': { label: 'ఆగండి', spoken: 'ఒక్క నిమిషం ఆగండి' },
  'c-12': { label: 'వెళ్ళాలి', spoken: 'వెళ్ళాలి' },
  'c-13': { label: 'ఇక్కడికి రండి', spoken: 'దయచేసి ఇక్కడికి రండి' },
  'c-14': { label: 'మంచిది', spoken: 'మంచిది' },
  'c-15': { label: 'బాగోలేదు', spoken: 'బాగోలేదు' },
  'c-16': { label: 'మళ్ళీ', spoken: 'మళ్ళీ' },
  'c-17': { label: 'చూడండి', spoken: 'చూడండి' },
  'c-18': { label: 'పూర్తయింది', spoken: 'పూర్తయింది' },

  // Daily Needs
  'n-1': { label: 'నీళ్ళు', spoken: 'నీళ్ళు' },
  'n-2': { label: 'భోజనం', spoken: 'భోజనం' },
  'n-3': { label: 'టీ / వేడి పానీయం', spoken: 'టీ లేదా వేడి పానీయం' },
  'n-4': { label: 'బాత్‌రూమ్', spoken: 'బాత్‌రూమ్' },
  'n-5': { label: 'విశ్రాంతి', spoken: 'నాకు విశ్రాంతి కావాలి' },
  'n-6': { label: 'మందులు', spoken: 'నా మందులు' },
  'n-7': { label: 'చల్లగా ఉంది', spoken: 'నాకు చల్లగా ఉంది' },
  'n-8': { label: 'వేడిగా ఉంది', spoken: 'నాకు వేడిగా ఉంది' },
  'n-9': { label: 'కళ్ళద్దాలు', spoken: 'నా కళ్ళద్దాలు' },
  'n-10': { label: 'బట్టలు', spoken: 'బట్టలు మార్చుకోవాలి' },
  'n-11': { label: 'ఫోన్', spoken: 'నా ఫోన్' },
  'n-12': { label: 'దుప్పటి', spoken: 'దయచేసి ఒక దుప్పటి ఇవ్వండి' },

  // Feelings
  'f-1': { label: 'సంతోషం', spoken: 'నేను సంతోషంగా ఉన్నాను' },
  'f-2': { label: 'బాధ', spoken: 'నేను బాధగా ఉన్నాను' },
  'f-3': { label: 'అలసట', spoken: 'నాకు అలసటగా ఉంది' },
  'f-4': { label: 'ప్రశాంతంగా ఉన్నాను', spoken: 'నేను ప్రశాంతంగా ఉన్నాను' },
  'f-5': { label: 'భయంగా ఉంది', spoken: 'నాకు భయంగా ఉంది' },
  'f-6': { label: 'విసుగ్గా ఉంది', spoken: 'నాకు విసుగ్గా ఉంది' },
  'f-7': { label: 'బాగా లేదు', spoken: 'నాకు ఒంట్లో బాగా లేదు' },
  'f-8': { label: 'క్షమించండి', spoken: 'క్షమించండి' },
  'f-9': { label: 'సౌకర్యంగా ఉంది', spoken: 'నాకు సౌకర్యంగా ఉంది' },
  'f-10': { label: 'ఒంటరిగా ఉంది', spoken: 'ఎవరైనా నాతో మాట్లాడాలి' },

  // People
  'p-1': { label: 'సహాయకుడు', spoken: 'నా సహాయకుడు' },
  'p-2': { label: 'కుటుంబం', spoken: 'నా కుటుంబం' },
  'p-3': { label: 'డాక్టర్', spoken: 'డాక్టర్' },
  'p-4': { label: 'నర్స్', spoken: 'నర్స్' },
  'p-5': { label: 'స్నేహితుడు', spoken: 'నా స్నేహితుడు' },
  'p-6': { label: 'అమ్మ', spoken: 'అమ్మ' },
  'p-7': { label: 'నాన్న', spoken: 'నాన్న' },
  'p-8': { label: 'ఉపాధ్యాయుడు', spoken: 'నా ఉపాధ్యాయుడు' },

  // Places
  'pl-1': { label: 'ఇల్లు', spoken: 'ఇల్లు' },
  'pl-2': { label: 'ఆసుపత్రి / క్లినిక్', spoken: 'ఆసుపత్రి' },
  'pl-3': { label: 'బయట', spoken: 'బయట' },
  'pl-4': { label: 'పడకగది', spoken: 'పడకగది' },
  'pl-5': { label: 'వంటగది', spoken: 'వంటగది' },
  'pl-6': { label: 'పాఠశాల', spoken: 'పాఠశాల' },
  'pl-7': { label: 'పని స్థలం', spoken: 'పని స్థలం' },
  'pl-8': { label: 'మార్కెట్', spoken: 'మార్కెట్' },

  // Health & Safety
  's-1': { label: 'వెంటనే సహాయం', spoken: 'దయచేసి వెంటనే సహాయం చేయండి.' },
  's-2': { label: 'నాకు నొప్పిగా ఉంది', spoken: 'నాకు నొప్పిగా ఉంది. దయచేసి చూడండి.' },
  's-3': { label: 'శ్వాస తీసుకోవడం కష్టం', spoken: 'నాకు శ్వాస తీసుకోవడం కష్టంగా ఉంది.' },
  's-4': { label: 'సహాయకుడికి ఫోన్ చేయండి', spoken: 'దయచేసి నా సహాయకుడికి ఫోన్ చేయండి.' },
  's-5': { label: 'తల తిరుగుతోంది', spoken: 'నాకు తల తిరుగుతోంది, కూర్చోవాలి.' },
  's-6': { label: 'నేను పడిపోయాను', spoken: 'నేను పడిపోయాను, సహాయం కావాలి.' },
  's-7': { label: 'డాక్టర్ కావాలి', spoken: 'నాకు డాక్టర్ కావాలి.' },
  's-8': { label: 'అలర్జీ వచ్చింది', spoken: 'నాకు అలర్జీ వస్తున్నట్లు అనిపిస్తోంది.' },

  // Custom starters
  'cu-1': { label: 'సంగీతం పెట్టండి', spoken: 'దయచేసి సంగీతం పెడతారా?' },
  'cu-2': { label: 'కొంచెం గట్టిగా చెప్పండి', spoken: 'దయచేసి కొంచెం గట్టిగా చెబుతారా?' },
};

export const UI_LABELS = {
  nav: {
    board: { en: 'Board', te: 'బోర్డ్' },
    personalize: { en: 'Personalize', te: 'మార్పులు' },
    settings: { en: 'Settings', te: 'సెట్టింగ్స్' },
    evaluation: { en: 'ATA Toolkit', te: 'ATA టూల్‌కిట్' },
    helpCall: { en: 'Help Call', te: 'సహాయం కాల్' },
  },
  board: {
    symbols: { en: 'Symbols', te: 'చిహ్నాలు' },
    typeToSpeak: { en: 'Type to Speak', te: 'టైప్ చేసి చెప్పండి' },
    bodyMap: { en: 'Body Map', te: 'శరీర నొప్పి' },
    faceMode: { en: 'Face', te: 'ముఖ సంజ్ఞలు' },
    speak: { en: 'Speak', te: 'చెప్పండి' },
    speakTelugu: { en: 'Speak Telugu', te: 'తెలుగులో చెప్పండి' },
    showLarge: { en: 'Show Large', te: 'పెద్దగా చూపించు' },
    savePhrase: { en: 'Save Phrase', te: 'సేవ్ చేయండి' },
    saved: { en: 'Saved', te: 'సేవ్ అయింది' },
    undo: { en: 'Undo', te: 'వెనక్కి' },
    clear: { en: 'Clear', te: 'క్లియర్' },
    search: { en: 'Search', te: 'వెతకండి' },
    history: { en: 'History', te: 'చరిత్ర' },
    placeholderTiles: {
      en: 'Tap words or phrases below to build your message.',
      te: 'మీ సందేశం కోసం క్రింది పదాలు లేదా వాక్యాలను నొక్కండి.',
    },
    placeholderType: {
      en: 'Type your message here in English or Telugu...',
      te: 'మీ సందేశాన్ని తెలుగులో లేదా ఇంగ్లీషులో టైప్ చేయండి...',
    },
    noCards: {
      en: 'No matching cards found.',
      te: 'సంబంధిత కార్డులు ఏవీ లేవు.',
    },
  },
  bodyMap: {
    front: { en: 'Front', te: 'ముందు' },
    back: { en: 'Back', te: 'వెనుక' },
    speakEnglish: { en: 'Speak English', te: 'ఇంగ్లీష్‌లో చెప్పండి' },
    speakTelugu: { en: 'Speak Telugu', te: 'తెలుగులో చెప్పండి' },
    showDoctor: { en: 'Show Doctor', te: 'డాక్టర్‌కు చూపించు' },
    parts: {
      head: 'తల',
      throat: 'గొంతు లేదా మెడ',
      chest: 'ఛాతీ',
      stomach: 'కడుపు',
      'left-arm': 'ఎడమ చేయి',
      'right-arm': 'కుడి చేయి',
      'left-hand': 'ఎడమ హస్తం',
      'right-hand': 'కుడి హస్తం',
      'left-leg': 'ఎడమ కాలు',
      'right-leg': 'కుడి కాలు',
      feet: 'పాదాలు',
      'back-head': 'తల వెనుక భాగం',
      shoulders: 'భుజాలు',
      'upper-back': 'పై వీపు',
      'lower-back': 'క్రింది వీపు',
      'back-left-leg': 'ఎడమ కాలు',
      'back-right-leg': 'కుడి కాలు',
    } as Record<string, string>,
    symptoms: {
      pain: 'నొప్పి',
      numbness: 'తిమ్మిరి',
      swelling: 'వాపు',
      itching: 'దురద',
      stiff: 'కదపడం కష్టం',
      temp: 'మంట లేదా వేడి',
    } as Record<string, string>,
  },
  chatboard: {
    title: { en: 'Live Voice Chatboard', te: 'లైవ్ వాయిస్ చాట్‌బోర్డ్' },
    alwaysListening: { en: 'Mic always on · Listening', te: 'మైక్ ఆన్‌లో ఉంది · వింటోంది' },
    hearingSpeech: { en: 'Hearing your voice…', te: 'మీ స్వరం వింటోంది…' },
    speakingReply: { en: 'Speaking aloud…', te: 'స్పీకర్లో చెబుతోంది…' },
    thinking: { en: 'Translating your talk…', te: 'మీ మాటను మారుస్తోంది…' },
    enableMic: { en: 'Enable Microphone', te: 'మైక్రోఫోన్ ఆన్ చేయండి' },
    sendNow: { en: 'Send now', te: 'ఇప్పుడే పంపు' },
    you: { en: 'You said', te: 'మీరు చెప్పింది' },
    assistant: { en: 'In chosen language', te: 'ఎంచుకున్న భాషలో' },
    speak: { en: 'Speak', te: 'చెప్పండి' },
    stopSpeaking: { en: 'Stop', te: 'ఆపండి' },
    telugu: { en: 'Telugu', te: 'తెలుగు' },
    large: { en: 'Large', te: 'పెద్దగా' },
    send: { en: 'Send', te: 'పంపండి' },
    clearChat: { en: 'Clear', te: 'క్లియర్' },
    confirmClear: { en: 'Confirm', te: 'నిర్ధారించండి' },
    cancel: { en: 'Cancel', te: 'రద్దు' },
    placeholder: {
      en: 'Speak into your microphone or type here…',
      te: 'మైక్రోఫోన్‌లో మాట్లాడండి లేదా ఇక్కడ టైప్ చేయండి…',
    },
    emptyTitle: { en: 'Microphone is ready — just speak', te: 'మైక్రోఫోన్ సిద్ధంగా ఉంది — మాట్లాడండి' },
    emptyBody: {
      en: 'Speak in English or Telugu. ClearVoice captures your exact words, shows them in your chosen language, and speaks them through your speakers.',
      te: 'ఇంగ్లీషు లేదా తెలుగులో మాట్లాడండి. మీరు చెప్పిన మాటనే ఎంచుకున్న భాషలో చూపించి స్పీకర్ల ద్వారా వినిపిస్తుంది.',
    },
    micDeniedHint: {
      en: 'Tap Enable Microphone once so your browser allows always-on voice listening.',
      te: 'మైక్రోఫోన్ ఎల్లప్పుడూ వినడానికి ఒకసారి మైక్రోఫోన్ ఆన్ చేయండి.',
    },
    micUnsupported: {
      en: 'Live microphone recording is not supported in this browser. Type below to translate and speak aloud.',
      te: 'ఈ బ్రౌజర్‌లో లైవ్ మైక్రోఫోన్ రికార్డింగ్ అందుబాటులో లేదు. క్రింద టైప్ చేసి అనువాదం వినవచ్చు.',
    },
    sendToChatboard: {
      en: 'Send to Chatboard',
      te: 'చాట్‌బోర్డ్‌కు పంపండి',
    },
    sentToChatboard: {
      en: 'Sent to chatboard',
      te: 'చాట్‌బోర్డ్‌కు పంపబడింది',
    },
    dictateToText: {
      en: 'Mic to text',
      te: 'మాట్లాడి టైప్',
    },
    stopDictating: {
      en: 'Done speaking',
      te: 'ఆపండి',
    },
    transcribingText: {
      en: 'Converting voice to text…',
      te: 'స్వరాన్ని అక్షరాలుగా మారుస్తోంది…',
    },
    micSuspended: {
      en: 'Tap once to wake up live microphone listening.',
      te: 'మైక్రోఫోన్ వినడం ప్రారంభించడానికి ఒకసారి నొక్కండి.',
    },
    resumeListening: {
      en: 'Activate Mic',
      te: 'మైక్ ప్రారంభించు',
    },
    noSpeechHeard: {
      en: 'No speech was detected. Speak closer to the microphone or tap the Mic icon to dictate into text.',
      te: 'మాట వినిపించలేదు. మైక్రోఫోన్ దగ్గర మాట్లాడండి లేదా మైక్ బటన్ నొక్కి టెక్స్ట్‌గా మార్చండి.',
    },
  },
};

export function t(pair: { en: string; te: string }, lang: AppLanguage): string {
  if (lang === 'te') return pair.te;
  return pair.en;
}

export function getCategoryLabel(cat: VocabCategory, lang: AppLanguage): string {
  const te = cat.labelTe || CATEGORY_TELUGU[cat.id];
  if (lang === 'te') return te || cat.label;
  if (lang === 'bilingual' && te) return `${cat.label} · ${te}`;
  return cat.label;
}

export function getCardText(
  card: VocabCard,
  lang: AppLanguage
): { primary: string; secondary?: string; spokenEn: string; spokenTe?: string } {
  const teMeta = CARD_TELUGU[card.id];
  const labelTe = card.labelTe?.trim() || teMeta?.label;
  const spokenTe = card.spokenTextTe?.trim() || teMeta?.spoken || labelTe;

  if (lang === 'te') {
    return {
      primary: labelTe || card.label,
      secondary: undefined,
      spokenEn: card.spokenText,
      spokenTe,
    };
  }
  if (lang === 'bilingual') {
    return {
      primary: card.label,
      secondary: labelTe,
      spokenEn: card.spokenText,
      spokenTe,
    };
  }
  return {
    primary: card.label,
    secondary: undefined,
    spokenEn: card.spokenText,
    spokenTe,
  };
}
