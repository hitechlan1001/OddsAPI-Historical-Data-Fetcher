import { DISCOVERY_INTERVAL_MS } from "./config.js";
import { fetchHistoricalEvents } from "./apiClient.js";
import type { CheckpointState } from "./types.js";
import { saveState } from "./state.js";

function parseIso(iso: string): number {
  return new Date(iso).getTime();
}

function formatIso(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function inRange(
  commenceTime: string,
  startDate: string,
  endDate: string,
): boolean {
  const t = parseIso(commenceTime);
  return t >= parseIso(startDate) && t <= parseIso(endDate);
}

export function extractEventsInRange(
  events: { id: string; commence_time: string }[],
  startDate: string,
  endDate: string,
  target: Record<string, string>,
): void {
  for (const event of events) {
    if (inRange(event.commence_time, startDate, endDate)) {
      target[event.id] = event.commence_time;
    }
  }
}

export async function runDiscovery(state: CheckpointState): Promise<void> {
  const endMs = parseIso(state.endDate);
  let cursorMs = state.discoveryCursor
    ? parseIso(state.discoveryCursor)
    : parseIso(state.startDate);

  const totalDays = Math.ceil((endMs - parseIso(state.startDate)) / DISCOVERY_INTERVAL_MS);
  let dayIndex = Math.floor(
    (cursorMs - parseIso(state.startDate)) / DISCOVERY_INTERVAL_MS,
  );

  console.log(
    `[discovery] Scanning ${state.slug} from ${formatIso(cursorMs)} to ${state.endDate} (~${totalDays} days)`,
  );

  while (cursorMs <= endMs) {
    const dateParam = formatIso(cursorMs);
    if (dayIndex % 7 === 0 || totalDays <= 14) {
      const pct = totalDays > 0 ? Math.round((dayIndex / totalDays) * 100) : 0;
      console.log(
        `[discovery] Day ${dayIndex + 1}/${totalDays} (${pct}%) — ${dateParam} — ${Object.keys(state.events).length} events so far`,
      );
    }

    const response = await fetchHistoricalEvents(state.sportKey, dateParam, {
      quiet: dayIndex % 7 !== 0 && totalDays > 14,
    });

    extractEventsInRange(
      response.data,
      state.startDate,
      state.endDate,
      state.events,
    );

    const nextFromApi = response.next_timestamp
      ? parseIso(response.next_timestamp)
      : null;
    const intervalAdvance = cursorMs + DISCOVERY_INTERVAL_MS;
    cursorMs = Math.max(intervalAdvance, nextFromApi ?? intervalAdvance);

    state.discoveryCursor = formatIso(cursorMs);
    await saveState(state);
    dayIndex++;

    if (cursorMs > endMs) break;
  }

  state.discoveryComplete = true;
  state.discoveryCursor = null;
  await saveState(state);

  console.log(
    `[discovery] Complete. Found ${Object.keys(state.events).length} events.`,
  );
}

function getNextCommenceTime(
  commenceTimes: string[],
  current: string,
): string | null {
  const sorted = [...new Set(commenceTimes)].sort();
  for (const t of sorted) {
    if (t > current) return t;
  }
  return null;
}

export async function refineCommenceTimes(
  state: CheckpointState,
): Promise<void> {
  const uniqueTimes = [...new Set(Object.values(state.events))].sort();
  if (uniqueTimes.length === 0) return;

  console.log(`[refine] Refining ${uniqueTimes.length} unique commence times...`);

  let current = uniqueTimes[0]!;
  const refinedSet = new Set(state.refinedEventIds);

  while (current !== null) {
    const response = await fetchHistoricalEvents(state.sportKey, current);
    extractEventsInRange(
      response.data,
      state.startDate,
      state.endDate,
      state.events,
    );

    for (const event of response.data) {
      if (inRange(event.commence_time, state.startDate, state.endDate)) {
        state.events[event.id] = event.commence_time;
        refinedSet.add(event.id);
      }
    }

    const allTimes = Object.values(state.events);
    const next = getNextCommenceTime(allTimes, current);
    if (next === null) break;
    current = next;
  }

  state.refinedEventIds = [...refinedSet];
  await saveState(state);
  console.log(`[refine] Done. ${Object.keys(state.events).length} events.`);
}

export function groupEventsByCommenceTime(
  events: Record<string, string>,
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const [eventId, commenceTime] of Object.entries(events)) {
    const list = groups.get(commenceTime) ?? [];
    list.push(eventId);
    groups.set(commenceTime, list);
  }
  return groups;
}

/**
 * Batch games into time buckets (e.g. 5 min) so MLB evening slates share one odds API call.
 * snapshotDate = latest commence_time in the bucket (closing snapshot just before last kickoff).
 */
export function groupEventsForClosing(
  events: Record<string, string>,
  bucketMinutes: number,
): Map<string, { snapshotDate: string; eventIds: string[] }> {
  if (bucketMinutes <= 0) {
    const exact = groupEventsByCommenceTime(events);
    const result = new Map<string, { snapshotDate: string; eventIds: string[] }>();
    for (const [time, ids] of exact) {
      result.set(time, { snapshotDate: time, eventIds: ids });
    }
    return result;
  }

  const bucketMs = bucketMinutes * 60 * 1000;
  const buckets = new Map<
    number,
    { snapshotDate: string; snapshotMs: number; eventIds: string[] }
  >();

  for (const [eventId, commenceTime] of Object.entries(events)) {
    const ms = parseIso(commenceTime);
    const bucketKey = Math.floor(ms / bucketMs) * bucketMs;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = { snapshotDate: commenceTime, snapshotMs: ms, eventIds: [] };
      buckets.set(bucketKey, bucket);
    }
    bucket.eventIds.push(eventId);
    if (ms > bucket.snapshotMs) {
      bucket.snapshotMs = ms;
      bucket.snapshotDate = commenceTime;
    }
  }

  const result = new Map<string, { snapshotDate: string; eventIds: string[] }>();
  for (const bucket of buckets.values()) {
    result.set(bucket.snapshotDate, {
      snapshotDate: bucket.snapshotDate,
      eventIds: bucket.eventIds,
    });
  }
  return result;
}
