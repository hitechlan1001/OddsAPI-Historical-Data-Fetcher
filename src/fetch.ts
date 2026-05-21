import { unlink } from "node:fs/promises";
import { getSport } from "./config.js";
import { getLastQuota } from "./apiClient.js";
import { runDiscovery, refineCommenceTimes } from "./discovery.js";
import { runClosingLines, estimateClosingQuota } from "./closing.js";
import {
  createInitialState,
  loadState,
  saveState,
  statePath,
} from "./state.js";

export interface FetchOptions {
  startDate?: string;
  endDate?: string;
  dryRun?: boolean;
  reset?: boolean;
}

function defaultEndDate(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function shouldSkipRefine(): boolean {
  const v = process.env.SKIP_REFINE?.trim().toLowerCase();
  if (v === "false" || v === "0" || v === "no") return false;
  if (v === "true" || v === "1" || v === "yes") return true;
  return true;
}

function elapsed(start: number): string {
  return `${((Date.now() - start) / 1000).toFixed(1)}s`;
}

export async function fetchSport(
  slug: string,
  options: FetchOptions = {},
): Promise<void> {
  const sport = getSport(slug);
  const startDate = options.startDate ?? sport.historicalStart;
  const endDate = options.endDate ?? defaultEndDate();

  if (options.reset) {
    try {
      await unlink(statePath(sport.sportKey));
      console.log(`[reset] Cleared checkpoint for ${sport.slug}`);
    } catch {
      /* no checkpoint */
    }
  }

  let state = await loadState(sport.sportKey);
  if (!state) {
    state = createInitialState(sport.sportKey, sport.slug, startDate, endDate);
  } else {
    const datesChanged =
      (options.startDate && options.startDate !== state.startDate) ||
      (options.endDate && options.endDate !== state.endDate);
    if (datesChanged && !options.reset) {
      console.warn(
        "[warn] Date range changed but checkpoint exists. Use --reset to start fresh.",
      );
    }
    if (options.startDate) state.startDate = options.startDate;
    if (options.endDate) state.endDate = options.endDate;
  }

  const runStart = Date.now();

  console.log(`\n=== Fetching ${sport.slug.toUpperCase()} ===`);
  console.log(`Sport key: ${sport.sportKey}`);
  console.log(`Range: ${state.startDate} → ${state.endDate}`);

  const t0 = Date.now();
  if (!state.discoveryComplete) {
    await runDiscovery(state);
  } else {
    console.log(
      `[discovery] Skipped (already complete, ${Object.keys(state.events).length} events)`,
    );
  }
  console.log(`[timing] Discovery: ${elapsed(t0)}`);

  if (shouldSkipRefine()) {
    console.log("[refine] Skipped (SKIP_REFINE=true — saves 1 API call per unique start time)");
  } else {
    const t1 = Date.now();
    await refineCommenceTimes(state);
    console.log(`[timing] Refine: ${elapsed(t1)}`);
  }

  const eventCount = Object.keys(state.events).length;
  const bucketMin = Number(process.env.COMMENCE_BUCKET_MINUTES ?? "5");
  const estimatedQuota = estimateClosingQuota(eventCount, bucketMin);

  console.log(`\n[estimate] ~${eventCount} games`);
  console.log(
    `[estimate] Closing-line quota ≈ ${estimatedQuota.toLocaleString()} credits (batches × 30, see COMMENCE_BUCKET_MINUTES)`,
  );

  if (options.dryRun) {
    console.log("\n[dry-run] Stopping before closing-line fetch.");
    state.lastQuota = getLastQuota();
    await saveState(state);
    return;
  }

  const t2 = Date.now();
  await runClosingLines(state);
  console.log(`[timing] Closing lines: ${elapsed(t2)}`);
  console.log(`[timing] Total: ${elapsed(runStart)}`);

  const quota = getLastQuota();
  console.log(
    `\nDone. Requests remaining: ${quota.requestsRemaining ?? "unknown"}`,
  );
}
