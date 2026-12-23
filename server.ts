import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

// Shared text client for English -> Telugu translation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta audio client required for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface TeluguTranslationResult {
  teluguText: string;
  transliteration: string;
}

interface SameMessageTranslation {
  englishText: string;
  teluguText: string;
  transliteration: string;
}

const BASE64_AUDIO_RE = /^[A-Za-z0-9+/=\s]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Lightweight per-IP sliding-window rate limiter to protect API quota and availability.
 */
function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();

  // Periodically drop expired keys so memory stays bounded
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) buckets.delete(key);
      else buckets.set(key, kept);
    }
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || 'unknown').trim();
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(ip) || []).filter((t) => t > cutoff);

    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
      return;
    }

    recent.push(now);
    buckets.set(ip, recent);
    next();
  };
}

/**
 * Verifies Origin header matches Host / X-Forwarded-Host when sent by browsers.
 * Leaves headerless same-server calls allowed while blocking cross-site POST requests.
 */
function enforceSameOrigin(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    res.status(403).json({ error: 'Cross-origin request denied.' });
    return;
  }

  const forwardedHost = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim().toLowerCase();
  const hostHeader = req.headers.host?.toLowerCase();
  const allowedHosts = new Set([forwardedHost, hostHeader].filter(Boolean));

  if (!allowedHosts.has(originHost)) {
    res.status(403).json({ error: 'Cross-origin request denied.' });
    return;
  }
  next();
}

function parseJsonObject<T>(raw: string): T {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) {
      throw new Error('Unexpected response format.');
    }
    return parsed as T;
  } catch {
    throw new Error('Translation service returned an unreadable response.');
  }
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/flac',
]);

function normalizeAudioMime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(base)) return base;
  if (base === 'audio/x-m4a' || base === 'video/mp4') return 'audio/mp4';
  if (base === 'video/webm') return 'audio/webm';
  return null;
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('503') || msg.includes('UNAVAILABLE');
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isRetryableError(err)) {
        throw err;
      }
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
}

async function translateToTelugu(englishText: string): Promise<TeluguTranslationResult> {
  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-helium',
      input: englishText,
      system_instruction:
        'You are an assistive communication translator helping people with speech disabilities communicate clearly in everyday spoken Telugu. ' +
        'Translate the user message from English into polite, natural, easy-to-understand Telugu script (te-IN). ' +
        'If the input is already in Telugu script, keep it natural and clean. ' +
        'Provide a simple phonetic transliteration in English letters so non-Telugu-reading caregivers can also read it aloud.',
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            teluguText: {
              type: 'string',
              description: 'Natural everyday spoken Telugu translation in Telugu script.',
            },
            transliteration: {
              type: 'string',
              description: 'Simple phonetic pronunciation written in Latin/English letters.',
            },
          },
          required: ['teluguText', 'transliteration'],
        },
      },
      store: false,
    })
  );

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Translation did not return any Telugu text.');
  }

  const parsed = parseJsonObject<Partial<TeluguTranslationResult>>(raw);
  const teluguText = typeof parsed.teluguText === 'string' ? parsed.teluguText.trim() : '';
  const transliteration =
    typeof parsed.transliteration === 'string' ? parsed.transliteration.trim() : '';

  if (!teluguText) {
    throw new Error('Translation result was empty.');
  }

  return { teluguText, transliteration };
}

async function synthesizeTeluguSpeech(teluguText: string, voice: string): Promise<string> {
  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: teluguText,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Clear, calm, natural everyday spoken Telugu for assistive communication',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'te-IN',
            voice,
          },
        ],
      },
      store: false,
    })
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Telugu voice synthesis did not return audio data.');
  }

  return audio.data;
}

async function transcribeUserAudio(audioBase64: string, mimeType: string): Promise<string> {
  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text:
            'Transcribe exactly what the speaker said in the language spoken (English or Telugu script). ' +
            'Return ONLY the spoken words with no extra commentary. If the audio is silent or has no intelligible speech, return an empty string.',
        },
      ],
      store: false,
    })
  );

  const text = (interaction.output_text || '').trim();
  // Filter common non-speech noise tokens
  if (!text || /^(\[?(silence|blank|inaudible|no speech|music|noise)\]?\.?)$/i.test(text)) {
    return '';
  }
  return text;
}

async function translateSameMessage(
  sourceText: string
): Promise<SameMessageTranslation> {
  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-helium',
      input: sourceText,
      system_instruction:
        'You are an exact assistive speech relay translator. ' +
        'Your ONLY job is to repeat the EXACT SAME message the user said in both clear everyday English AND natural everyday spoken Telugu script (te-IN). ' +
        'Do NOT answer questions, do NOT add greetings, advice, or extra sentences. Keep the meaning and tone 100% faithful to what the user said. ' +
        'If the input is already in English, keep englishText exact and translate it accurately into Telugu script. ' +
        'If the input is already in Telugu script, keep teluguText natural and accurate and translate it accurately into English. ' +
        'Also include a simple English-letter phonetic transliteration of the Telugu text.',
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            englishText: {
              type: 'string',
              description: 'The exact same user message in clear everyday English.',
            },
            teluguText: {
              type: 'string',
              description: 'The exact same user message in natural everyday Telugu script.',
            },
            transliteration: {
              type: 'string',
              description: 'Simple phonetic pronunciation of the Telugu message in English letters.',
            },
          },
          required: ['englishText', 'teluguText', 'transliteration'],
        },
      },
      store: false,
    })
  );

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Translation did not return any text.');
  }

  const parsed = parseJsonObject<Partial<SameMessageTranslation>>(raw);
  const englishText = typeof parsed.englishText === 'string' ? parsed.englishText.trim() : '';
  const teluguText = typeof parsed.teluguText === 'string' ? parsed.teluguText.trim() : '';
  const transliteration =
    typeof parsed.transliteration === 'string' ? parsed.transliteration.trim() : '';

  if (!englishText && !teluguText) {
    throw new Error('Translation result was empty.');
  }

  return {
    englishText: englishText || sourceText,
    teluguText: teluguText || sourceText,
    transliteration,
  };
}

function getFriendlyApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 401,
      message: 'Voice service authentication failed. Please verify the server configuration.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Voice translation service is temporarily busy. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: 'Could not process voice translation right now. Please try again.',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Defensive browser security headers (intentionally omits X-Frame-Options for embedded preview)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    next();
  });

  const voiceTranslateLimiter = createRateLimiter(30, 60_000);
  const teluguVoiceLimiter = createRateLimiter(20, 60_000);
  const ttsLimiter = createRateLimiter(30, 60_000);

  app.use('/api', enforceSameOrigin);
  app.use('/api/voice-translate', voiceTranslateLimiter, express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '32kb' }));

  app.post('/api/voice-translate', async (req: Request, res: Response) => {
    try {
      if (!isPlainObject(req.body)) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Voice translation service is not configured yet.',
        });
        return;
      }

      const reqLang = req.body?.language;
      const targetLanguage: 'en' | 'te' | 'bilingual' =
        reqLang === 'te' || reqLang === 'en' || reqLang === 'bilingual' ? reqLang : 'bilingual';

      let sourceText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (!sourceText && typeof req.body?.audioBase64 === 'string' && req.body.audioBase64.length > 0) {
        const mimeType = normalizeAudioMime(req.body?.mimeType);
        if (!mimeType) {
          res.status(400).json({ error: 'Unsupported audio format recorded by your browser.' });
          return;
        }
        const rawBase64 = req.body.audioBase64.trim();
        // ~2.8MB raw audio max safety guard + strict base64 format check
        if (rawBase64.length > 3_800_000 || !BASE64_AUDIO_RE.test(rawBase64)) {
          res.status(400).json({ error: 'Invalid or oversized audio clip. Please speak shorter phrases.' });
          return;
        }
        sourceText = await transcribeUserAudio(rawBase64, mimeType);
        if (!sourceText) {
          res.json({ empty: true, originalText: '', englishText: '', teluguText: '', transliteration: '', targetLanguage });
          return;
        }
      }

      if (!sourceText) {
        res.status(400).json({ error: 'No speech or text was received. Please try speaking again.' });
        return;
      }
      if (sourceText.length > 600) {
        sourceText = sourceText.slice(0, 600);
      }

      if (req.body?.transcribeOnly === true) {
        res.json({
          empty: false,
          originalText: sourceText,
          englishText: sourceText,
          teluguText: sourceText,
          transliteration: '',
          targetLanguage,
        });
        return;
      }

      const translated = await translateSameMessage(sourceText);

      res.json({
        empty: false,
        originalText: sourceText,
        englishText: translated.englishText,
        teluguText: translated.teluguText,
        transliteration: translated.transliteration,
        targetLanguage,
      });
    } catch (err) {
      const { status, message } = getFriendlyApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/telugu-voice', teluguVoiceLimiter, async (req: Request, res: Response) => {
    try {
      if (!isPlainObject(req.body)) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Telugu voice service is not configured yet.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Please type a message to convert to Telugu voice.' });
        return;
      }
      if (rawText.length > 500) {
        res.status(400).json({
          error: 'Please keep the message under 500 characters for clear speech playback.',
        });
        return;
      }

      const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';
      const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
      const includeAudio = req.body?.includeAudio !== false;

      const { teluguText, transliteration } = await translateToTelugu(rawText);

      let audioBase64: string | null = null;
      if (includeAudio) {
        audioBase64 = await synthesizeTeluguSpeech(teluguText, voice);
      }

      res.json({
        teluguText,
        transliteration,
        audioBase64,
        mimeType: audioBase64 ? 'audio/wav' : null,
        voice,
      });
    } catch (err) {
      const { status, message } = getFriendlyApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Lightweight direct TTS endpoint used when the browser lacks a local Telugu/English voice.
  // Keeps GEMINI_API_KEY server-side and passes store: false so nothing is retained.
  app.post('/api/tts', ttsLimiter, async (req: Request, res: Response) => {
    try {
      if (!isPlainObject(req.body)) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Speech fallback service is not configured yet.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'No text provided for speech synthesis.' });
        return;
      }
      if (rawText.length > 500) {
        res.status(400).json({ error: 'Please keep text under 500 characters.' });
        return;
      }

      const reqLang = req.body?.lang === 'en' || req.body?.lang === 'en-IN' ? 'en-IN' : 'te-IN';
      const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Kore';
      const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

      const interaction = await withRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: rawText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style:
                    reqLang === 'te-IN'
                      ? 'Clear, calm, natural everyday spoken Telugu for assistive communication'
                      : 'Clear, calm, natural Indian English for assistive communication',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: reqLang,
                voice,
              },
            ],
          },
          store: false,
        })
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Speech synthesis did not return audio data.');
      }

      res.json({
        audioBase64: audio.data,
        mimeType: 'audio/wav',
        lang: reqLang,
        voice,
      });
    } catch (err) {
      const { status, message } = getFriendlyApiError(err);
      res.status(status).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ClearVoice server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClearVoice server:', err);
  process.exit(1);
});
