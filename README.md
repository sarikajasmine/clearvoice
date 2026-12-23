# ClearVoice

**Affordable, offline-first, bilingual (English and Telugu) assistive communication tool for people with speech or communication difficulties, with built-in WHO ATA-style evaluation.**

Built for the hackathon problem: *Affordable Assistive Communication Tool for Speech Disabilities* (reference: [WHO Assistive Technology Assessment toolkit](https://www.who.int/tools/ata-toolkit)).

## The problem




Dedicated communication devices are expensive, many apps need the internet, most are English-only, small buttons exclude users with tremor or low vision, and very few tools measure whether they actually help. ClearVoice runs in a browser on an ordinary phone, tablet or laptop and installs as an app (PWA).

## Features

**Communication**
- 78 starter picture cards in 8 categories (Quick Phrases, Core Words, Daily Needs, Feelings, People, Places, Health & Safety, My Words)
- Type-to-speak chat board
- English speech with live speed and pause control, plus Telugu translation, a phonetic line and Telugu voice (5 voice styles)
- Full-screen "Show Large" display for people who cannot hear the speaker
- Front/back body map for pointing to where it hurts, for clinic visits

**Personalisation (caregiver)**
- Add, edit and hide cards and photos, set categories and colours
- Caregiver PIN lock, JSON backup and restore

**Accessibility**
- Light, dark and high-contrast themes, four grid sizes
- Dwell activation, manual scan mode, tremor-friendly touch handling
- **Face Gesture Mode:** camera-based hands-free control. A dotted face outline turns green when the face is centred and red (with a hint such as "Move left") when it is not. After a relaxed-face calibration, a slow blink selects the highlighted card, raised eyebrows pause or resume the auto-scan, and a wide-open mouth triggers a help call. Each gesture can be trained to the user's face.

**Safety**
- Help Call alert with a 5-second cancel countdown, emergency contacts (SMS links) and an emergency-services (108) prompt

**Evaluation (WHO ATA-inspired)**
- Needs check and recommended setup, timed task trials, participation scores before and after, a five-part readiness (5P) chart
- Export of results as CSV and JSON

## How it works

```
Browser (React PWA)  ──►  Express server  ──►  Gemini API
  cards, board, face        /api/telugu-voice      (translation, Telugu speech)
  gestures, evaluation      /api/tts, /api/voice-translate
  data in localStorage      API key stays on the server
```


- Boards, settings and evaluation logs stay on the device.
- Face detection (MediaPipe) runs in the browser. **No video leaves the device.**
- Only Telugu translation and Telugu voice need the internet and the server.


## Privacy and security

- No accounts and no database. The server is stateless.
- The Gemini API key lives only in the server environment, never in the browser.
- API routes check the request origin, limit request size and apply rate limits.
- The caregiver PIN is stored as a salted PBKDF2-SHA256 hash, with a lockout after 5 wrong attempts.
- Starter vocabulary is a template. This repository contains no real patient data.


## Run locally

Requirements: Node.js 18 or newer.

```bash
npm install
```

Create a file named `.env` in the project root (never commit it):

```
GEMINI_API_KEY=your_own_key
```

```bash
npm run dev
```

Open http://localhost:3000. Allow camera access to try Face Gesture Mode (it works on localhost and on https).

## Project structure

```
src/components   board, chat, body map, face gestures, evaluation, settings
src/data         starter vocabulary, Telugu translations
src/utils        storage, audio, PIN security
server.ts        Express API (Telugu voice, TTS, translation)
```

## Evaluation results


Results come from real use of the app on our devices. This is a small pilot, not a clinical study.

| Item | Result |
|---|---|
| Trial participants | 4 (friends and family, and 1 participant with a speech difficulty (consent obtained)) |
| Tasks per person | 7 everyday communication tasks |
| Average task time | 3-4 minutes |
| Ease of use (1 to 5) | 4.3 average |
| Main feedback | Cards were easy to find; Telugu voice needed internet; wanted more cards in Places |

A larger study with a speech therapist or special school is the next step.

## Limitations

- Telugu translation and voice need an internet connection and are AI-generated. A Telugu speaker should review phrases before clinical use.
- English voice quality depends on the voices installed on the device.
- Face gestures depend on lighting, camera angle and glasses, and need per-user calibration. Touch, dwell and scan remain available as fallbacks.
- The symbol library is small compared with mature products.
- User testing so far is small. ClearVoice is an assistive aid, **not a medical device**, and does not diagnose.

## Roadmap

More Indian languages, offline Telugu voice, a larger open symbol set, caregiver alert delivery by messaging apps, and therapist-led pilots.

## Team






| Name | Role | Contribution |

| Sarika Jasmine | Team Lead and Developer | App architecture, face gesture mode, caregiver security, GitHub setup |
| Penta Chandra Mouli | Frontend and Accessibility | Interface design, board and cards, themes, testing on devices |
| Revalla Manoj Kumar | Research and Evaluation | WHO ATA study, user trials, results, presentation and documentation |

## AI assistance and credits

This project was developed with the help of Google AI Studio and other AI tools. The team tested the app, configured and customised it, and ran the user evaluation. Third-party components: React, Vite, Express, MediaPipe Tasks Vision (Apache-2.0), the Gemini API, and lucide-react icons.
