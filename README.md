# Ascend Tracker

A web app for looking up VALORANT player stats from Ascend Companion lobby screenshots. Deployed on Vercel with serverless functions.

## Features

- Paste or drag-drop Ascend lobby screenshots
- Automatic player name extraction using Gemini AI
- Fetches stats from HenrikDev API (last 10 competitive matches)
- Shows KD, KDA, HS%, ADR, ACS, W/L, streak, and top agents
- Links to vtl.lol and tracker.gg for each player
- Single-player text lookup (name#tag)
- Dark theme, chat-style UI
- Protected by passcode
- Client-side caching (10-minute TTL in sessionStorage)
- Smart request queue (2s delay, automatic 429 retry)

## Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env` file:**
   ```bash
   cp .env.example .env
   ```

3. **Add your credentials to `.env`:**
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   HENRIK_API_KEY=your_henrik_api_key_here
   PASSCODE=your_secure_passcode
   REGION=na
   GEMINI_MODEL=gemini-2.0-flash-exp
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```

   This runs Vercel's local dev environment on http://localhost:3000

5. **Use the app:**
   - Enter passcode on first visit (stored in sessionStorage)
   - Paste (Ctrl/Cmd+V) or drag-drop a screenshot of the Ascend lobby
   - Or type a player name in format `name#tag` to look up a single player
   - Click player names to edit if the OCR got them wrong
   - Click "Copy" to copy Riot IDs to clipboard
   - Click "Open all vtl" to open all player profiles at once

## Deployment to Vercel

1. **Install Vercel CLI:**
   ```bash
   npm i -g vercel
   ```

2. **Login to Vercel:**
   ```bash
   vercel login
   ```

3. **Deploy:**
   ```bash
   vercel
   ```

4. **Set environment variables on Vercel:**
   ```bash
   vercel env add GEMINI_API_KEY
   vercel env add HENRIK_API_KEY
   vercel env add PASSCODE
   vercel env add REGION
   vercel env add GEMINI_MODEL
   ```

   Or set them in the Vercel dashboard: Settings → Environment Variables

5. **Deploy to production:**
   ```bash
   vercel --prod
   ```

## Architecture

- **Frontend:** Vite + vanilla TypeScript (static site)
- **Backend:** Vercel serverless functions
  - `/api/parse` - Screenshot parsing with Gemini
  - `/api/player` - Player lookup with HenrikDev
- **Cache:** Client-side sessionStorage (10-minute TTL)
- **Queue:** Client-side with 2-second spacing between requests
- **Auth:** Passcode check on all API calls

## Testing

```bash
npm test
```

## API Keys

- **Gemini:** Get from [Google AI Studio](https://aistudio.google.com/app/apikey)
- **HenrikDev:** Get from [Henrik's Discord](https://discord.gg/X3GaVkX2YN)

## Notes

- HenrikDev API rate limit: 30 requests/minute (basic key)
- Stats are cached for 10 minutes in browser sessionStorage
- Client-side queue automatically spaces requests (2s) and retries on 429
- Passcode is stored in sessionStorage (enter once per session)
