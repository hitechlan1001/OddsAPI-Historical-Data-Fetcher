#!/usr/bin/env node
import "dotenv/config";
import { Command } from "commander";
import { SPORTS } from "./config.js";
import { getEnvRunConfig } from "./env.js";
import { fetchSport } from "./fetch.js";
import { loadState } from "./state.js";

const program = new Command();

program
  .name("odds-fetcher")
  .description("Fetch historical closing odds from The Odds API → CSV")
  .version("1.0.0");

async function runFetch(
  sport: string,
  opts: {
    startDate?: string;
    endDate?: string;
    dryRun?: boolean;
    reset?: boolean;
  },
): Promise<void> {
  await fetchSport(sport, {
    startDate: opts.startDate,
    endDate: opts.endDate,
    dryRun: opts.dryRun,
    reset: opts.reset,
  });
}

/** Run using SPORT, PERIOD, RESET from .env */
program
  .command("start")
  .description("Fetch using SPORT and PERIOD from .env")
  .action(async () => {
    const cfg = getEnvRunConfig();
    console.log(`[env] SPORT=${cfg.sport}`);
    if (cfg.startDate && cfg.endDate) {
      console.log(`[env] PERIOD=${cfg.startDate} → ${cfg.endDate}`);
    } else {
      console.log("[env] PERIOD not set — using full historical range for sport");
    }
    if (cfg.reset) console.log("[env] RESET=true");
    if (cfg.dryRun) console.log("[env] DRY_RUN=true");

    await runFetch(cfg.sport, {
      startDate: cfg.startDate,
      endDate: cfg.endDate,
      dryRun: cfg.dryRun,
      reset: cfg.reset,
    });
  });

program
  .command("fetch [sport]")
  .description(
    `Fetch historical odds (${Object.keys(SPORTS).join(", ")}). Omit sport to use SPORT from .env`,
  )
  .option("--start-date <iso>", "Start date (ISO8601 UTC)")
  .option("--end-date <iso>", "End date (ISO8601 UTC)")
  .option("--dry-run", "Discovery only; estimate quota without closing lines")
  .option("--reset", "Clear checkpoint and start fresh")
  .action(async (sport: string | undefined, opts) => {
    let slug: string;
    let startDate = opts.startDate as string | undefined;
    let endDate = opts.endDate as string | undefined;
    let dryRun = Boolean(opts.dryRun);
    let reset = Boolean(opts.reset);

    if (sport) {
      slug = sport.toLowerCase();
    } else {
      const cfg = getEnvRunConfig();
      slug = cfg.sport;
      startDate ??= cfg.startDate;
      endDate ??= cfg.endDate;
      dryRun ||= cfg.dryRun;
      reset ||= cfg.reset;
    }

    await runFetch(slug, { startDate, endDate, dryRun, reset });
  });

program
  .command("status [sport]")
  .description("Show checkpoint state and last known API quota")
  .action(async (sport?: string) => {
    const slugs = sport ? [sport.toLowerCase()] : Object.keys(SPORTS);

    for (const slug of slugs) {
      const config = SPORTS[slug];
      if (!config) {
        console.log(`Unknown sport: ${slug}`);
        continue;
      }

      const state = await loadState(config.sportKey);
      if (!state) {
        console.log(`\n${slug.toUpperCase()}: no checkpoint (not started)`);
        continue;
      }

      const eventCount = Object.keys(state.events).length;
      const exported = state.exportedEventIds.length;
      const processed = state.processedCommenceTimes.length;

      console.log(`\n${slug.toUpperCase()} (${config.sportKey})`);
      console.log(`  Range: ${state.startDate} → ${state.endDate}`);
      console.log(`  Discovery: ${state.discoveryComplete ? "complete" : "in progress"}`);
      console.log(`  Events found: ${eventCount}`);
      console.log(`  Commence groups processed: ${processed}`);
      console.log(`  Games exported: ${exported}`);
      if (state.lastQuota) {
        console.log(
          `  Last quota — used: ${state.lastQuota.requestsUsed}, remaining: ${state.lastQuota.requestsRemaining}`,
        );
      }
      console.log(`  Updated: ${state.updatedAt}`);
    }
  });

program.parse();
