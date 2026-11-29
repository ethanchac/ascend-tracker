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

export type PlayerCardData = {
  player: ParsedPlayer;
  stats: PlayerStats | null;
  error: string | null;
  loading: boolean;
  corrected?: boolean;
  correctedName?: string;
};
