export type ParsedPlayer = {
  name: string;
  tag: string;
  team: "ally" | "enemy";
  isSelf: boolean;
  currentRank: string | null;
  rr: number | null;
  peakRank: string | null;
  winPct: number | null;
  record: string | null;
  ambiguousChars: string;
};

export interface HenrikMatch {
  meta: {
    map: { name: string };
    started_at: string;
  };
  stats: {
    team: string;
    character: { name: string };
    score: number;
    kills: number;
    deaths: number;
    assists: number;
    shots: {
      head: number;
      body: number;
      leg: number;
    };
    damage: {
      made: number;
      received: number;
    };
  };
  teams: {
    red: { rounds_won: number };
    blue: { rounds_won: number };
  };
}

export interface HenrikResponse {
  status: number;
  data: HenrikMatch[];
  error?: { code: number; message: string };
}

export type PlayerStats = {
  matches: number;
  kd: number;
  kda: string;
  hsPct: number;
  adr: number;
  acs: number;
  wins: number;
  losses: number;
  draws: number;
  streak: string;
  topAgents: { agent: string; games: number }[];
};
