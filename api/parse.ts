import type { VercelRequest, VercelResponse } from "@vercel/node";
import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import type { ParsedPlayer } from "./_lib/types";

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
          "name",
          "tag",
          "team",
          "isSelf",
          "currentRank",
          "rr",
          "peakRank",
          "winPct",
          "record",
          "ambiguousChars",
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

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const passcode = req.headers["x-passcode"] as string;
  if (!passcode || passcode !== process.env.PASSCODE) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({ error: "No image provided" });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "GEMINI_API_KEY not configured" });
    }

    const modelName = process.env.GEMINI_MODEL || "gemini-2.0-flash-exp";
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema,
      },
    });

    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          mimeType: "image/png",
          data: base64Data,
        },
      },
    ]);

    const response = result.response;
    const text = response.text();
    const parsed = JSON.parse(text);

    const players: ParsedPlayer[] = parsed.players.map((p: any) => {
      const trimmedName = p.name.trim();
      const trimmedTag = p.tag.trim();

      const isValidName = trimmedName.length >= 3 && trimmedName.length <= 16;
      const isValidTag =
        /^[a-zA-Z0-9]{3,5}$/.test(trimmedTag) &&
        trimmedTag.length >= 3 &&
        trimmedTag.length <= 5;

      if (!isValidName || !isValidTag) {
        console.warn(
          `Validation warning for ${trimmedName}#${trimmedTag}: name=${isValidName}, tag=${isValidTag}`
        );
      }

      return {
        name: trimmedName,
        tag: trimmedTag,
        team: p.team,
        isSelf: p.isSelf,
        currentRank: p.currentRank,
        rr: p.rr,
        peakRank: p.peakRank,
        winPct: p.winPct,
        record: p.record,
        ambiguousChars: p.ambiguousChars || "",
      };
    });

    return res.status(200).json({ players });
  } catch (error: any) {
    console.error("Parse error:", error);
    return res
      .status(500)
      .json({ error: error.message || "Failed to parse screenshot" });
  }
}
