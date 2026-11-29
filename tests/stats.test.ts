import { describe, it, expect } from "vitest";
import { aggregateStats } from "../api/_lib/stats";
import type { HenrikMatch } from "../api/_lib/types";

describe("Stats aggregation", () => {
  it("handles empty matches", () => {
    const stats = aggregateStats([]);

    expect(stats.matches).toBe(0);
    expect(stats.kd).toBe(0);
    expect(stats.kda).toBe("0/0/0");
    expect(stats.hsPct).toBe(0);
    expect(stats.adr).toBe(0);
    expect(stats.acs).toBe(0);
    expect(stats.wins).toBe(0);
    expect(stats.losses).toBe(0);
    expect(stats.draws).toBe(0);
    expect(stats.streak).toBe("");
    expect(stats.topAgents).toEqual([]);
  });

  it("aggregates single match correctly", () => {
    const matches: HenrikMatch[] = [
      {
        meta: {
          map: { name: "Ascent" },
          started_at: "2024-01-01T00:00:00Z",
        },
        stats: {
          team: "Red",
          character: { name: "Jett" },
          score: 5000,
          kills: 20,
          deaths: 10,
          assists: 5,
          shots: {
            head: 50,
            body: 100,
            leg: 20,
          },
          damage: {
            made: 3000,
            received: 2000,
          },
        },
        teams: {
          red: { rounds_won: 13 },
          blue: { rounds_won: 10 },
        },
      },
    ];

    const stats = aggregateStats(matches);

    expect(stats.matches).toBe(1);
    expect(stats.kd).toBe(2);
    expect(stats.kda).toBe("20.0/10.0/5.0");
    expect(stats.hsPct).toBeCloseTo(29.4, 1);
    expect(stats.adr).toBeCloseTo(130.4, 1);
    expect(stats.acs).toBeCloseTo(217.4, 1);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(0);
    expect(stats.draws).toBe(0);
    expect(stats.streak).toBe("W1");
    expect(stats.topAgents).toEqual([{ agent: "Jett", games: 1 }]);
  });

  it("calculates win/loss correctly for blue team", () => {
    const matches: HenrikMatch[] = [
      {
        meta: {
          map: { name: "Bind" },
          started_at: "2024-01-01T00:00:00Z",
        },
        stats: {
          team: "Blue",
          character: { name: "Sage" },
          score: 4000,
          kills: 15,
          deaths: 15,
          assists: 10,
          shots: {
            head: 40,
            body: 80,
            leg: 10,
          },
          damage: {
            made: 2500,
            received: 2500,
          },
        },
        teams: {
          red: { rounds_won: 13 },
          blue: { rounds_won: 8 },
        },
      },
    ];

    const stats = aggregateStats(matches);

    expect(stats.wins).toBe(0);
    expect(stats.losses).toBe(1);
    expect(stats.streak).toBe("L1");
  });

  it("tracks streak correctly", () => {
    const matches: HenrikMatch[] = [
      // Most recent match (W)
      {
        meta: { map: { name: "Ascent" }, started_at: "2024-01-03T00:00:00Z" },
        stats: {
          team: "Red",
          character: { name: "Jett" },
          score: 5000,
          kills: 20,
          deaths: 10,
          assists: 5,
          shots: { head: 50, body: 100, leg: 20 },
          damage: { made: 3000, received: 2000 },
        },
        teams: { red: { rounds_won: 13 }, blue: { rounds_won: 10 } },
      },
      // Second match (W)
      {
        meta: { map: { name: "Bind" }, started_at: "2024-01-02T00:00:00Z" },
        stats: {
          team: "Red",
          character: { name: "Jett" },
          score: 4500,
          kills: 18,
          deaths: 12,
          assists: 7,
          shots: { head: 45, body: 90, leg: 15 },
          damage: { made: 2800, received: 2200 },
        },
        teams: { red: { rounds_won: 13 }, blue: { rounds_won: 11 } },
      },
      // Third match (L)
      {
        meta: { map: { name: "Haven" }, started_at: "2024-01-01T00:00:00Z" },
        stats: {
          team: "Red",
          character: { name: "Sage" },
          score: 3000,
          kills: 10,
          deaths: 15,
          assists: 8,
          shots: { head: 30, body: 70, leg: 10 },
          damage: { made: 2000, received: 2800 },
        },
        teams: { red: { rounds_won: 8 }, blue: { rounds_won: 13 } },
      },
    ];

    const stats = aggregateStats(matches);

    expect(stats.streak).toBe("W2");
    expect(stats.wins).toBe(2);
    expect(stats.losses).toBe(1);
  });

  it("tracks top agents correctly", () => {
    const matches: HenrikMatch[] = [
      {
        meta: { map: { name: "Ascent" }, started_at: "2024-01-05T00:00:00Z" },
        stats: {
          team: "Red",
          character: { name: "Jett" },
          score: 5000,
          kills: 20,
          deaths: 10,
          assists: 5,
          shots: { head: 50, body: 100, leg: 20 },
          damage: { made: 3000, received: 2000 },
        },
        teams: { red: { rounds_won: 13 }, blue: { rounds_won: 10 } },
      },
      {
        meta: { map: { name: "Bind" }, started_at: "2024-01-04T00:00:00Z" },
        stats: {
          team: "Red",
          character: { name: "Jett" },
          score: 4500,
          kills: 18,
          deaths: 12,
          assists: 7,
          shots: { head: 45, body: 90, leg: 15 },
          damage: { made: 2800, received: 2200 },
        },
        teams: { red: { rounds_won: 13 }, blue: { rounds_won: 11 } },
      },
      {
        meta: { map: { name: "Haven" }, started_at: "2024-01-03T00:00:00Z" },
        stats: {
          team: "Red",
          character: { name: "Sage" },
          score: 3000,
          kills: 10,
          deaths: 15,
          assists: 8,
          shots: { head: 30, body: 70, leg: 10 },
          damage: { made: 2000, received: 2800 },
        },
        teams: { red: { rounds_won: 8 }, blue: { rounds_won: 13 } },
      },
      {
        meta: { map: { name: "Split" }, started_at: "2024-01-02T00:00:00Z" },
        stats: {
          team: "Blue",
          character: { name: "Omen" },
          score: 4000,
          kills: 15,
          deaths: 15,
          assists: 10,
          shots: { head: 40, body: 80, leg: 10 },
          damage: { made: 2500, received: 2500 },
        },
        teams: { red: { rounds_won: 13 }, blue: { rounds_won: 8 } },
      },
    ];

    const stats = aggregateStats(matches);

    expect(stats.topAgents).toEqual([
      { agent: "Jett", games: 2 },
      { agent: "Sage", games: 1 },
      { agent: "Omen", games: 1 },
    ]);
  });
});
