import type { SportConfig } from "./types.js";

export const API_BASE_URL = "https://api.the-odds-api.com/v4";
export const DISCOVERY_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const MARKETS = "h2h,spreads,totals";
export const REGIONS = "us";
export const ODDS_FORMAT = "american";
export const CLOSING_QUOTA_COST = 30;

export const SPORTS: Record<string, SportConfig> = {
  nfl: {
    slug: "nfl",
    sportKey: "americanfootball_nfl",
    historicalStart: "2020-06-06T10:05:00Z",
  },
  nba: {
    slug: "nba",
    sportKey: "basketball_nba",
    historicalStart: "2020-06-27T03:55:00Z",
  },
  mlb: {
    slug: "mlb",
    sportKey: "baseball_mlb",
    historicalStart: "2020-06-30T20:55:00Z",
  },
  cfb: {
    slug: "cfb",
    sportKey: "americanfootball_ncaaf",
    historicalStart: "2020-06-06T10:05:00Z",
  },
  cfl: {
    slug: "cfl",
    sportKey: "americanfootball_cfl",
    historicalStart: "2022-07-02T00:45:00Z",
  },
  nhl: {
    slug: "nhl",
    sportKey: "icehockey_nhl",
    historicalStart: "2020-06-29T19:25:00Z",
  },
  wnba: {
    slug: "wnba",
    sportKey: "basketball_wnba",
    historicalStart: "2022-05-21T09:05:00Z",
  },
  cbb: {
    slug: "cbb",
    sportKey: "basketball_ncaab",
    historicalStart: "2020-11-16T09:15:00Z",
  },
};

export function getSport(slug: string): SportConfig {
  const sport = SPORTS[slug.toLowerCase()];
  if (!sport) {
    const available = Object.keys(SPORTS).join(", ");
    throw new Error(`Unknown sport "${slug}". Available: ${available}`);
  }
  return sport;
}

export function getApiKey(): string {
  const key = process.env.ODDS_API_KEY;
  if (!key) {
    throw new Error("ODDS_API_KEY is not set. Copy .env.example to .env and add your key.");
  }
  return key;
}
