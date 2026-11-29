# Quick Setup Guide

## Prerequisites
- Node.js 20+
- API Keys (see below)

## Getting API Keys

### 1. Gemini API Key
1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the key

### 2. HenrikDev API Key
1. Join the [Henrik Discord server](https://discord.gg/X3GaVkX2YN)
2. Go to the #request-access channel
3. Request a free API key
4. Wait for approval (usually quick)
5. Copy your key from the bot's DM

## Setup Steps

1. Clone/download this repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Create `.env` file:
   ```bash
   cp .env.example .env
   ```

4. Edit `.env` and add your API keys:
   ```
   GEMINI_API_KEY=your_actual_gemini_key
   HENRIK_API_KEY=your_actual_henrik_key
   REGION=na
   GEMINI_MODEL=gemini-2.0-flash-exp
   PORT=3000
   ```

5. Start the app:
   ```bash
   npm run dev
   ```

6. Open http://localhost:5173 in your browser

## Usage Tips

- **Screenshot:** Press Ctrl/Cmd+V anywhere on the page to paste a screenshot
- **Drag & Drop:** Drag an image file onto the page
- **Single Lookup:** Type `name#tag` in the input box and press Enter
- **Edit Names:** Click on a player name to edit it if OCR got it wrong
- **Copy ID:** Click the "Copy" button to copy a player's Riot ID
- **Open All:** Click "Open all vtl" to open all players in vtl.lol

## Troubleshooting

### "GEMINI_API_KEY not set"
- Make sure you created the `.env` file
- Check that the API key is correctly copied (no spaces)
- Restart the dev server after adding the key

### "HENRIK_API_KEY not set"
- Same as above

### Rate Limiting
- HenrikDev free tier: 30 requests/minute
- The app automatically queues requests and respects rate limits
- If you hit the limit, wait a minute and try again

### "Not found — check name"
- The OCR might have misread the name (I vs l, O vs 0)
- Click the player name to edit it manually
- The app will automatically try common variants for ambiguous characters

## Notes

- Stats are cached for 10 minutes
- This is for personal use only
- Do not share your API keys
- The app runs entirely on localhost
