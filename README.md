# Odds API Historical Data Fetcher

Node.js / TypeScript CLI that pulls **historical closing lines** from [The Odds API](https://the-odds-api.com/historical-odds-data/) and writes **per-season + combined CSVs**.

## Requirements

- Node.js 20+
- Paid Odds API subscription (historical endpoints)
- `ODDS_API_KEY` in `.env`

## Setup

```bash
cp .env.example .env
npm install
npm run build
```

Edit `.env`:

```env
ODDS_API_KEY=your_key_here
SPORT=nfl
PERIOD=2024-7-4,2024-7-9
RESET=true
```

Then run:

```bash
npm start
```

## Usage

### From `.env` (recommended)

Set `SPORT`, `PERIOD`, and optional `RESET=true` in `.env`, then:

```bash
npm start
```

| Variable | Example | Meaning |
|----------|---------|---------|
| `ODDS_API_KEY` | (your key) | API key |
| `SPORT` | `nfl` | Sport slug: nfl, nba, mlb, … |
| `PERIOD` | `2024-7-4,2024-7-9` | Start and end date (inclusive) |
| `RESET` | `true` | Clear checkpoint before run |
| `DRY_RUN` | `true` | Discovery only, no closing lines |

Omit `PERIOD` for a full backfill from the sport’s historical start through today.

### From command line (overrides)

```bash
npm run fetch -- nfl --reset
npm run fetch -- nfl --start-date 2024-09-01T00:00:00Z --end-date 2024-09-15T00:00:00Z
npm run status nfl
```

## Output

```
output/
  nfl/
    nfl_2020.csv
    nfl_2021.csv
    ...
    nfl_all.csv
  nba/
  mlb/
```

Each row = one game with **US-book consensus** closing:

| Column | Description |
|--------|-------------|
| `closing_ml_home` / `closing_ml_away` | Consensus moneyline (American) |
| `closing_spread_*` | Median spread, mean price |
| `closing_total` / `closing_over_price` / `closing_under_price` | Median total, mean prices |
| `home_score` / `away_score` | Empty — see below |

## How it works

1. **Discover** games via `/v4/historical/sports/{sport}/events` (daily scan)
2. **Refine** commence times for delayed games
3. **Closing snapshot** at each game's `commence_time` via `/v4/historical/sports/{sport}/odds` with `regions=us`, `markets=h2h,spreads,totals`
4. **Consensus** across all US bookmakers in the snapshot
5. **Export** to CSV by season + rebuild `{sport}_all.csv`

Checkpoints: `data/state/{sport_key}.json`

## Quota (approximate)

| Phase | Cost |
|-------|------|
| Event discovery | ~1 credit per day scanned |
| Closing lines | **30 credits** per commence-time batch (3 markets × 1 region × 10) |

Full backfill (2020→now): NFL ~48k, NBA ~180k, MLB ~360k closing credits.

Run `--dry-run` first to see game count and estimate.

## Scores limitation

The Odds API `/scores` endpoint only returns completed games for ~3 days. **Historical final scores are not filled** — columns are reserved for a future external merge.

## Supported sports

| Slug | Sport key | Historical from |
|------|-----------|-----------------|
| `nfl` | americanfootball_nfl | 2020-06-06 |
| `nba` | basketball_nba | 2020-06-27 |
| `mlb` | baseball_mlb | 2020-06-30 |
| `cfb` | americanfootball_ncaaf | 2020-06-06 |
| `cfl` | americanfootball_cfl | 2022-07-02 |
| `nhl` | icehockey_nhl | 2020-06-29 |
| `wnba` | basketball_wnba | 2022-05-21 |
| `cbb` | basketball_ncaab | 2020-11-16 |
