export interface SportConfig {
  slug: string;
  sportKey: string;
  historicalStart: string;
}

export interface HistoricalSnapshotMeta {
  timestamp: string;
  previous_timestamp: string | null;
  next_timestamp: string | null;
}

export interface HistoricalEvent {
  id: string;
  sport_key: string;
  sport_title?: string;
  commence_time: string;
  home_team: string;
  away_team: string;
}

export interface Outcome {
  name: string;
  price: number;
  point?: number;
  description?: string;
}

export interface Market {
  key: string;
  last_update?: string;
  outcomes: Outcome[];
}

export interface Bookmaker {
  key: string;
  title: string;
  last_update: string;
  markets: Market[];
}

export interface HistoricalOddsEvent extends HistoricalEvent {
  bookmakers: Bookmaker[];
}

export interface HistoricalEventsResponse extends HistoricalSnapshotMeta {
  data: HistoricalEvent[];
}

export interface HistoricalOddsResponse extends HistoricalSnapshotMeta {
  data: HistoricalOddsEvent[];
}

export interface QuotaInfo {
  requestsUsed: number | null;
  requestsRemaining: number | null;
}

export interface GameRow {
  event_id: string;
  sport: string;
  season: number;
  game_date: string;
  home_team: string;
  away_team: string;
  closing_ml_home: number | "";
  closing_ml_away: number | "";
  closing_spread_home: number | "";
  closing_spread_home_price: number | "";
  closing_spread_away: number | "";
  closing_spread_away_price: number | "";
  closing_total: number | "";
  closing_over_price: number | "";
  closing_under_price: number | "";
  bookmaker_count: number | "";
  snapshot_timestamp: string;
  spread_min: number | "";
  spread_max: number | "";
  total_min: number | "";
  total_max: number | "";
  home_score: number | "";
  away_score: number | "";
}

export interface CheckpointState {
  sportKey: string;
  slug: string;
  startDate: string;
  endDate: string;
  discoveryCursor: string | null;
  discoveryComplete: boolean;
  events: Record<string, string>;
  refinedEventIds: string[];
  processedCommenceTimes: string[];
  exportedEventIds: string[];
  lastQuota: QuotaInfo | null;
  updatedAt: string;
}
