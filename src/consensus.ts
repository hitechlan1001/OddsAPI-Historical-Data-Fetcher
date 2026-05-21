import type {
  Bookmaker,
  GameRow,
  HistoricalOddsEvent,
} from "./types.js";
import { getSeasonYear } from "./seasons.js";

function americanToImplied(price: number): number {
  if (price > 0) return 100 / (price + 100);
  return Math.abs(price) / (Math.abs(price) + 100);
}

function impliedToAmerican(prob: number): number {
  if (prob <= 0 || prob >= 1) return 0;
  if (prob >= 0.5) return Math.round(-100 * prob / (1 - prob));
  return Math.round(100 * (1 - prob) / prob);
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2;
  }
  return sorted[mid]!;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface BookLines {
  mlHome?: number;
  mlAway?: number;
  spreadHomePoint?: number;
  spreadHomePrice?: number;
  spreadAwayPoint?: number;
  spreadAwayPrice?: number;
  totalPoint?: number;
  overPrice?: number;
  underPrice?: number;
}

function extractBookLines(
  bookmaker: Bookmaker,
  homeTeam: string,
  awayTeam: string,
): BookLines {
  const lines: BookLines = {};

  for (const market of bookmaker.markets) {
    if (market.key === "h2h") {
      for (const o of market.outcomes) {
        if (o.name === homeTeam) lines.mlHome = o.price;
        if (o.name === awayTeam) lines.mlAway = o.price;
      }
    } else if (market.key === "spreads") {
      for (const o of market.outcomes) {
        if (o.name === homeTeam && o.point !== undefined) {
          lines.spreadHomePoint = o.point;
          lines.spreadHomePrice = o.price;
        }
        if (o.name === awayTeam && o.point !== undefined) {
          lines.spreadAwayPoint = o.point;
          lines.spreadAwayPrice = o.price;
        }
      }
    } else if (market.key === "totals") {
      for (const o of market.outcomes) {
        if (o.name === "Over" && o.point !== undefined) {
          lines.totalPoint = o.point;
          lines.overPrice = o.price;
        }
        if (o.name === "Under") {
          lines.underPrice = o.price;
        }
      }
    }
  }

  return lines;
}

export function buildConsensusRow(
  event: HistoricalOddsEvent,
  slug: string,
  snapshotTimestamp: string,
): GameRow {
  const bookLines = event.bookmakers.map((b) =>
    extractBookLines(b, event.home_team, event.away_team),
  );

  const mlHomeProbs = bookLines
    .map((b) => b.mlHome)
    .filter((p): p is number => p !== undefined)
    .map(americanToImplied);
  const mlAwayProbs = bookLines
    .map((b) => b.mlAway)
    .filter((p): p is number => p !== undefined)
    .map(americanToImplied);

  const spreadHomePoints = bookLines
    .map((b) => b.spreadHomePoint)
    .filter((p): p is number => p !== undefined);
  const spreadHomePrices = bookLines
    .map((b) => b.spreadHomePrice)
    .filter((p): p is number => p !== undefined);
  const spreadAwayPoints = bookLines
    .map((b) => b.spreadAwayPoint)
    .filter((p): p is number => p !== undefined);
  const spreadAwayPrices = bookLines
    .map((b) => b.spreadAwayPrice)
    .filter((p): p is number => p !== undefined);

  const totalPoints = bookLines
    .map((b) => b.totalPoint)
    .filter((p): p is number => p !== undefined);
  const overPrices = bookLines
    .map((b) => b.overPrice)
    .filter((p): p is number => p !== undefined);
  const underPrices = bookLines
    .map((b) => b.underPrice)
    .filter((p): p is number => p !== undefined);

  const consensusSpreadPoint =
    spreadHomePoints.length > 0 ? median(spreadHomePoints) : null;
  const consensusTotalPoint =
    totalPoints.length > 0 ? median(totalPoints) : null;

  return {
    event_id: event.id,
    sport: slug,
    season: getSeasonYear(slug, event.commence_time),
    game_date: event.commence_time,
    home_team: event.home_team,
    away_team: event.away_team,
    closing_ml_home:
      mlHomeProbs.length > 0 ? impliedToAmerican(mean(mlHomeProbs)) : "",
    closing_ml_away:
      mlAwayProbs.length > 0 ? impliedToAmerican(mean(mlAwayProbs)) : "",
    closing_spread_home:
      consensusSpreadPoint !== null ? round2(consensusSpreadPoint) : "",
    closing_spread_home_price:
      spreadHomePrices.length > 0 ? Math.round(mean(spreadHomePrices)) : "",
    closing_spread_away:
      spreadAwayPoints.length > 0 ? round2(median(spreadAwayPoints)) : "",
    closing_spread_away_price:
      spreadAwayPrices.length > 0 ? Math.round(mean(spreadAwayPrices)) : "",
    closing_total:
      consensusTotalPoint !== null ? round2(consensusTotalPoint) : "",
    closing_over_price:
      overPrices.length > 0 ? Math.round(mean(overPrices)) : "",
    closing_under_price:
      underPrices.length > 0 ? Math.round(mean(underPrices)) : "",
    bookmaker_count: event.bookmakers.length,
    snapshot_timestamp: snapshotTimestamp,
    spread_min:
      spreadHomePoints.length > 0 ? round2(Math.min(...spreadHomePoints)) : "",
    spread_max:
      spreadHomePoints.length > 0 ? round2(Math.max(...spreadHomePoints)) : "",
    total_min: totalPoints.length > 0 ? round2(Math.min(...totalPoints)) : "",
    total_max: totalPoints.length > 0 ? round2(Math.max(...totalPoints)) : "",
    home_score: "",
    away_score: "",
  };
}
