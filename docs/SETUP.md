# DearDiary setup (one time, about 20 minutes)

You need three things: a Google Cloud registration (so the app may use your Google Photos and Drive),
a Vercel account (hosts the app for free), and your Claude API key (for the AI chat, later).

## 1. Register the app with Google (about 10 min)

1. Go to <https://console.cloud.google.com/> and sign in with the Google account that holds your diary.
2. Create a project: top bar → project picker → **New project** → name it `DearDiary` → **Create**, then select it.
3. Turn on the two APIs it needs. Open **APIs & Services → Library**, search for and **Enable** each one:
   - **Google Drive API**
   - **Photos Library API**
4. Open **Google Auth Platform** (in older versions of the console: **APIs & Services → OAuth consent screen**) and click **Get started**:
   - App name `DearDiary`, support email: your email → **Next**
   - Audience: **External** → **Next**
   - Contact email: your email → **Next** → agree → **Create**
5. **Data access** → **Add or remove scopes** → paste these into "Manually add scopes", click **Add to table**, then **Update** and **Save**:
   ```
   https://www.googleapis.com/auth/drive.file
   https://www.googleapis.com/auth/photoslibrary.appendonly
   https://www.googleapis.com/auth/photoslibrary.readonly.appcreateddata
   ```
6. **Audience** → **Publish app** → confirm. This matters: while an app is in "Testing", Google signs you out
   every 7 days. Published-but-unverified is fine for personal use; you'll see a "Google hasn't verified this app"
   screen once when connecting. Click **Advanced → Go to DearDiary**.
7. **Clients** → **Create client**:
   - Application type: **Web application**, name `DearDiary`
   - Authorized redirect URIs: leave empty for now (you'll add it after step 2)
   - **Create**, then copy the **Client ID** and **Client secret** somewhere safe.

## 2. Put the app online with Vercel (about 5 min)

1. Go to <https://vercel.com/signup> and sign up with GitHub.
2. **Add New → Project** → import the `DearDiary` repository.
3. Before deploying, open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `GOOGLE_CLIENT_ID` | from step 1.7 |
   | `GOOGLE_CLIENT_SECRET` | from step 1.7 |
   | `ALLOWED_EMAIL` | your Gmail address (only this account can open the diary) |
   | `SESSION_SECRET` | any long random text, at least 32 characters (e.g. a password-manager generated one) |
   | `ANTHROPIC_API_KEY` | your Claude API key (used later by the AI chat; fine to add now) |

4. **Deploy**. When it finishes, note your address, e.g. `https://deardiary-abc.vercel.app`.

## 3. Connect the two

1. Back in Google Cloud → **Google Auth Platform → Clients → DearDiary** → **Authorized redirect URIs → Add URI**:
   `https://YOUR-ADDRESS.vercel.app/api/auth/callback` → **Save**. (It can take a few minutes to take effect.)

## 4. Install on your Android phone

1. Open your Vercel address in **Chrome** on the phone → **Connect Google** → allow everything
   (tick the Drive **and** Photos boxes).
2. Chrome menu **⋮ → Add to Home screen → Install**.
3. Long-press the DearDiary icon for the shortcuts: New photo, New video, Voice recording, Diary.
4. To add a photo you already took: in Google Photos or your gallery, **Share → DearDiary**.

## Where your data lives

- Photos and videos: Google Photos, album **DearDiary**
- Entries: Google Drive, folder **DearDiary/entries** (one JSON file per month, readable without the app)
- Voice recordings: Google Drive, **DearDiary/audio**
- Preview thumbnails: Google Drive, **DearDiary/thumbs**

## Running it on a computer (optional, for development)

```bash
npm install
npm run dev:mock     # no Google needed: data is kept in memory
```
For real Google data locally, copy `.env.example` to `.env.local`, fill it in, add
`http://localhost:3000/api/auth/callback` as a redirect URI, and run `npm run dev`.
