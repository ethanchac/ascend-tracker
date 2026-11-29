import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const responseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    players: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: { type: SchemaType.STRING },
          tag: { type: SchemaType.STRING },
          team: { type: SchemaType.STRING, enum: ["ally", "enemy"] },
          isSelf: { type: SchemaType.BOOLEAN },
          currentRank: { type: SchemaType.STRING, nullable: true },
          rr: { type: SchemaType.NUMBER, nullable: true },
          peakRank: { type: SchemaType.STRING, nullable: true },
          winPct: { type: SchemaType.NUMBER, nullable: true },
          record: { type: SchemaType.STRING, nullable: true },
          ambiguousChars: { type: SchemaType.STRING },
        },
        required: [
          "name", "tag", "team", "isSelf", "currentRank", "rr",
          "peakRank", "winPct", "record", "ambiguousChars",
        ],
      },
    },
  },
  required: ["players"],
};

const prompt = `You are analyzing a screenshot of an Ascend Companion lobby table for VALORANT.

Extract all player information from the table and return it as structured JSON.

CRITICAL RULES:
1. Transcribe names EXACTLY, character for character. Never translate or normalize Unicode.
2. Spaces inside names are valid and common (e.g., "bling bling girl"). Keep them.
3. Split name and tag ONLY on the LAST '#' character in the string.
4. The "YOU" badge indicates the current player (set isSelf: true).
5. Return rows in on-screen order: "My team" players first, then "Enemy team" players.
6. Ignore decorative elements: icons, arrow indicators, W/L pills, toast notifications.
7. For ambiguousChars, flag ANY character that could be confused:
   - I/l/1/| (capital i, lowercase L, one, pipe)
   - O/0 (capital o, zero)
   - rn/m (r+n vs m)
   Report as "I/l at pos 0" or "O/0 at pos 5" etc. Leave empty if no ambiguous chars.
8. For winPct, if the display shows "–" or is missing, use null.
9. For currentRank, include exactly what's shown (may be truncated like "Immor…").
10. For RR (rank rating), extract the number. Use null if not shown.

Return the data in the specified JSON schema.`;

// Parse endpoint
app.post('/api/parse', async (req, res) => {
  try {
    const { image } = req.body;
    if (!image) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY not configured' });
    }

    const modelName = process.env.GEMINI_MODEL || 'gemini-2.0-flash-exp';
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          mimeType: 'image/png',
          data: base64Data,
        },
      },
    ]);

    const response = result.response;
    const text = response.text();
    const parsed = JSON.parse(text);

    const players = parsed.players.map((p) => ({
      name: p.name.trim(),
      tag: p.tag.trim(),
      team: p.team,
      isSelf: p.isSelf,
      currentRank: p.currentRank,
      rr: p.rr,
      peakRank: p.peakRank,
      winPct: p.winPct,
      record: p.record,
      ambiguousChars: p.ambiguousChars || '',
    }));

    return res.json({ players });
  } catch (error) {
    console.error('Parse error:', error);
    return res.status(500).json({ error: error.message || 'Failed to parse screenshot' });
  }
});

// Player lookup endpoint
app.post('/api/player', async (req, res) => {
  try {
    const { name, tag, ambiguousChars } = req.body;
    if (!name || !tag) {
      return res.status(400).json({ error: 'Missing name or tag' });
    }

    const apiKey = process.env.HENRIK_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'HENRIK_API_KEY not configured' });
    }

    const region = process.env.REGION || 'na';
    const url = `https://api.henrikdev.xyz/valorant/v1/stored-matches/${region}/${encodeURIComponent(name)}/${encodeURIComponent(tag)}?mode=competitive&size=10`;

    const response = await fetch(url, {
      headers: { Authorization: apiKey },
    });

    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After') || '60';
      return res.status(429).json({
        error: 'rate_limit',
        retryAfter: parseInt(retryAfter),
      });
    }

    const data = await response.json();

    if (response.status === 404 || !data.data || data.data.length === 0) {
      return res.status(404).json({ error: 'not_found' });
    }

    // Simple stats aggregation
    const matches = data.data;
    const stats = aggregateStats(matches);

    return res.json({ stats });
  } catch (error) {
    console.error('Player lookup error:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch player data' });
  }
});

function aggregateStats(matches) {
  if (!matches.length) {
    return {
      matches: 0, kd: 0, kda: '0/0/0', hsPct: 0,
      adr: 0, acs: 0, wins: 0, losses: 0, draws: 0,
      streak: '', topAgents: [],
    };
  }

  let totalKills = 0, totalDeaths = 0, totalAssists = 0;
  let totalHeadshots = 0, totalBodyshots = 0, totalLegshots = 0;
  let totalDamage = 0, totalScore = 0, totalRounds = 0;
  let wins = 0, losses = 0, draws = 0;
  const agentCounts = new Map();
  const matchResults = [];

  for (const match of matches) {
    const stats = match.stats;
    const teams = match.teams;

    totalKills += stats.kills;
    totalDeaths += stats.deaths;
    totalAssists += stats.assists;
    totalHeadshots += stats.shots.head;
    totalBodyshots += stats.shots.body;
    totalLegshots += stats.shots.leg;
    totalDamage += stats.damage.made;
    totalScore += stats.score;
    totalRounds += teams.red.rounds_won + teams.blue.rounds_won;

    const playerTeam = stats.team.toLowerCase();
    const redWon = teams.red.rounds_won > teams.blue.rounds_won;
    const blueWon = teams.blue.rounds_won > teams.red.rounds_won;

    let result;
    if (teams.red.rounds_won === teams.blue.rounds_won) {
      result = 'D';
      draws++;
    } else if ((playerTeam === 'red' && redWon) || (playerTeam === 'blue' && blueWon)) {
      result = 'W';
      wins++;
    } else {
      result = 'L';
      losses++;
    }
    matchResults.push(result);

    const agent = stats.character.name;
    agentCounts.set(agent, (agentCounts.get(agent) || 0) + 1);
  }

  const kd = totalDeaths > 0 ? totalKills / totalDeaths : totalKills;
  const avgKills = totalKills / matches.length;
  const avgDeaths = totalDeaths / matches.length;
  const avgAssists = totalAssists / matches.length;
  const kda = `${avgKills.toFixed(1)}/${avgDeaths.toFixed(1)}/${avgAssists.toFixed(1)}`;

  const totalShots = totalHeadshots + totalBodyshots + totalLegshots;
  const hsPct = totalShots > 0 ? (totalHeadshots / totalShots) * 100 : 0;
  const adr = totalRounds > 0 ? totalDamage / totalRounds : 0;
  const acs = totalRounds > 0 ? totalScore / totalRounds : 0;

  let streak = '';
  if (matchResults.length > 0) {
    const lastResult = matchResults[0];
    let count = 1;
    for (let i = 1; i < matchResults.length; i++) {
      if (matchResults[i] === lastResult) count++;
      else break;
    }
    streak = `${lastResult}${count}`;
  }

  const topAgents = Array.from(agentCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([agent, games]) => ({ agent, games }));

  return {
    matches: matches.length,
    kd: parseFloat(kd.toFixed(2)),
    kda,
    hsPct: parseFloat(hsPct.toFixed(1)),
    adr: parseFloat(adr.toFixed(1)),
    acs: parseFloat(acs.toFixed(1)),
    wins,
    losses,
    draws,
    streak,
    topAgents,
  };
}

app.listen(PORT, () => {
  console.log(`\n🚀 Local dev server running!`);
  console.log(`   Frontend: http://localhost:5173`);
  console.log(`   API:      http://localhost:${PORT}\n`);
});
