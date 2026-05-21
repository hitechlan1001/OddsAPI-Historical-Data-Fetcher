import { fetchHistoricalOdds, getLastQuota } from "./apiClient.js";
import { CLOSING_QUOTA_COST } from "./config.js";
import { buildConsensusRow } from "./consensus.js";
import { groupEventsForClosing } from "./discovery.js";
import { appendRows, rebuildCombinedFile } from "./export.js";
import { saveState } from "./state.js";
import type { CheckpointState, GameRow } from "./types.js";

function getBucketMinutes(): number {
  const raw = process.env.COMMENCE_BUCKET_MINUTES?.trim();
  if (!raw) return 5;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

export async function runClosingLines(state: CheckpointState): Promise<void> {
  const bucketMinutes = getBucketMinutes();
  const groups = groupEventsForClosing(state.events, bucketMinutes);
  const groupKeys = [...groups.keys()].sort();
  const processedSet = new Set(state.processedCommenceTimes);
  const exportedSet = new Set(state.exportedEventIds);
  const gameCount = Object.keys(state.events).length;

  const pending = groupKeys.filter((k) => !processedSet.has(k));
  console.log(
    `[closing] ${gameCount} games → ${groupKeys.length} API batches` +
      (bucketMinutes > 0 ? ` (${bucketMinutes}-min buckets)` : " (exact start times)") +
      `, ${pending.length} pending`,
  );

  let batchCount = 0;
  let saveCounter = 0;

  for (const groupKey of pending) {
    const { snapshotDate, eventIds } = groups.get(groupKey)!;
    const unexported = eventIds.filter((id) => !exportedSet.has(id));
    if (unexported.length === 0) {
      processedSet.add(groupKey);
      state.processedCommenceTimes = [...processedSet];
      continue;
    }

    const response = await fetchHistoricalOdds(
      state.sportKey,
      snapshotDate,
      eventIds,
    );

    const quota = getLastQuota();
    if (quota.requestsRemaining === 0) {
      console.error("[closing] API quota exhausted. Stopping — rerun to resume.");
      state.lastQuota = quota;
      await saveState(state);
      return;
    }

    const rows: GameRow[] = [];
    const returnedIds = new Set(response.data.map((e) => e.id));

    for (const event of response.data) {
      if (!unexported.includes(event.id)) continue;
      rows.push(
        buildConsensusRow(event, state.slug, response.timestamp),
      );
      exportedSet.add(event.id);
    }

    for (const id of unexported) {
      if (!returnedIds.has(id)) {
        console.warn(
          `[closing] No odds returned for event ${id} at ${snapshotDate}`,
        );
      }
    }

    await appendRows(state.slug, rows);

    processedSet.add(groupKey);
    state.processedCommenceTimes = [...processedSet];
    state.exportedEventIds = [...exportedSet];
    state.lastQuota = quota;
    saveCounter++;
    if (saveCounter % 10 === 0) {
      await saveState(state);
    }

    batchCount++;
    if (batchCount % 25 === 0) {
      console.log(
        `[closing] Progress: ${batchCount}/${pending.length} groups, ${exportedSet.size} games exported`,
      );
    }
  }

  await saveState(state);
  await rebuildCombinedFile(state.slug);
  console.log(`[closing] Complete. ${exportedSet.size} games exported.`);
}

export function estimateClosingQuota(
  eventCount: number,
  bucketMinutes = 5,
): number {
  if (bucketMinutes <= 0) {
    return eventCount * CLOSING_QUOTA_COST;
  }
  const batches = Math.max(1, Math.ceil(eventCount / 3));
  return batches * CLOSING_QUOTA_COST;
}
