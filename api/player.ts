import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { HenrikResponse } from "./_lib/types";
import { aggregateStats } from "./_lib/stats";

const BASE_URL = "https://api.henrikdev.xyz";

function generateVariants(name: string, ambiguousChars: string): string[] {
  if (!ambiguousChars) return [];

  const variants: string[] = [];
  const chars = name.split("");

  const positions =
    ambiguousChars.match(/pos (\d+)/g)?.map((m) => parseInt(m.split(" ")[1])) ||
    [];

  for (const pos of positions.slice(0, 2)) {
    if (pos >= chars.length) continue;

    const originalChar = chars[pos];
    const substitutions: string[] = [];

    if (/[Il1|]/.test(originalChar)) {
      substitutions.push("I", "l", "1");
    } else if (/[O0]/.test(originalChar)) {
      substitutions.push("O", "0");
    }

    for (const sub of substitutions) {
      if (sub !== originalChar) {
        const variant = [...chars];
        variant[pos] = sub;
        variants.push(variant.join(""));
      }
    }
  }

  return [...new Set(variants)].slice(0, 4);
}

async function fetchStoredMatches(
  region: string,
  name: string,
  tag: string
): Promise<HenrikResponse> {
  const apiKey = process.env.HENRIK_API_KEY;
  if (!apiKey) {
    throw new Error("HENRIK_API_KEY not configured");
  }

  const url = `${BASE_URL}/valorant/v1/stored-matches/${region}/${encodeURIComponent(
    name
  )}/${encodeURIComponent(tag)}?mode=competitive&size=10`;

  const response = await fetch(url, {
    headers: {
      Authorization: apiKey,
    },
  });

  const remaining = response.headers.get("X-RateLimit-Remaining");
  if (remaining) {
    console.log(`Rate limit remaining: ${remaining}`);
  }

  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After");
    throw new Error(
      JSON.stringify({
        error: "rate_limit",
        retryAfter: retryAfter ? parseInt(retryAfter) : 60,
      })
    );
  }

  const data: HenrikResponse = await response.json();
  return data;
}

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
    const { name, tag, ambiguousChars } = req.body;

    if (!name || !tag) {
      return res.status(400).json({ error: "Missing name or tag" });
    }

    const region = process.env.REGION || "na";

    let response = await fetchStoredMatches(region, name, tag);

    if (response.status === 404 && response.error?.code === 22) {
      if (ambiguousChars) {
        const variants = generateVariants(name, ambiguousChars);

        for (const variant of variants) {
          try {
            const variantResponse = await fetchStoredMatches(
              region,
              variant,
              tag
            );

            if (variantResponse.status === 200 && variantResponse.data) {
              return res.status(200).json({
                stats: aggregateStats(variantResponse.data),
                correctedName: variant,
              });
            }
          } catch (err) {
            continue;
          }
        }
      }

      return res.status(404).json({ error: "not_found" });
    }

    if (!response.data || response.data.length === 0) {
      return res.status(200).json({ error: "no_data" });
    }

    const stats = aggregateStats(response.data);

    return res.status(200).json({ stats });
  } catch (error: any) {
    console.error("Player lookup error:", error);
    return res
      .status(500)
      .json({ error: error.message || "Failed to fetch player data" });
  }
}
