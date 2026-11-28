# DearDiary

A private, phone-first diary. Write, snap photos and videos, record voice notes; everything is saved into
your own Google account (Google Photos + Google Drive). Installable on Android as an app from Chrome.

**Setup:** see [docs/SETUP.md](docs/SETUP.md).

## How it works

- **Next.js** app hosted on Vercel. It stores nothing itself; it holds your Google connection (in an encrypted
  cookie on your phone) and passes data through to Google.
- **Photos/videos** → Google Photos album "DearDiary". **Entries** → `DearDiary/entries/YYYY-MM.json` in Drive.
  **Voice notes** and **thumbnails** → Drive.
- **Offline first:** entries and media are saved on the phone immediately (IndexedDB) and uploaded in the
  background, in resumable chunks, when there is a connection.

## Roadmap

1. ✅ Write & capture (text, photo, video, voice, gallery, share-to-app), diary timeline, offline sync, dark mode
2. Import the Google Doc and the WhatsApp chat
3. AI companion: chat with your diary (Claude Sonnet 5.5 by default, Opus 5.5 selectable), photo understanding,
   "On this day", weekly and monthly reflections
4. Search, monthly backup to Drive

## Development

```bash
npm install
npm run dev:mock   # local, no Google account needed
npm test           # unit tests
npm run build
```
