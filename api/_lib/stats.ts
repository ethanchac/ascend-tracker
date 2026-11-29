import type { HenrikMatch, PlayerStats } from "./types";

export function aggregateStats(matches: HenrikMatch[]): PlayerStats {
  if (matches.length === 0) {
    return {
      matches: 0,
      kd: 0,
      kda: "0/0/0",
      hsPct: 0,
      adr: 0,
      acs: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      streak: "",
      topAgents: [],
    };
  }

  let totalKills = 0;
  let totalDeaths = 0;
  let totalAssists = 0;
  let totalHeadshots = 0;
  let totalBodyshots = 0;
  let totalLegshots = 0;
  let totalDamage = 0;
  let totalScore = 0;
  let totalRounds = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;

  const agentCounts = new Map<string, number>();
  const matchResults: ("W" | "L" | "D")[] = [];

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

    const roundsWon = teams.red.rounds_won + teams.blue.rounds_won;
    totalRounds += roundsWon;

    const playerTeam = stats.team.toLowerCase();
    const redWon = teams.red.rounds_won > teams.blue.rounds_won;
    const blueWon = teams.blue.rounds_won > teams.red.rounds_won;

    let result: "W" | "L" | "D";
    if (teams.red.rounds_won === teams.blue.rounds_won) {
      result = "D";
      draws++;
    } else if (
      (playerTeam === "red" && redWon) ||
      (playerTeam === "blue" && blueWon)
    ) {
      result = "W";
      wins++;
    } else {
      result = "L";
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

  let streak = "";
  if (matchResults.length > 0) {
    const lastResult = matchResults[0];
    let count = 1;
    for (let i = 1; i < matchResults.length; i++) {
      if (matchResults[i] === lastResult) {
        count++;
      } else {
        break;
      }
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
