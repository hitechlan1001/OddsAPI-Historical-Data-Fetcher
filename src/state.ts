import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CheckpointState, QuotaInfo } from "./types.js";

const STATE_DIR = path.resolve("data", "state");

export function statePath(sportKey: string): string {
  return path.join(STATE_DIR, `${sportKey}.json`);
}

export async function loadState(sportKey: string): Promise<CheckpointState | null> {
  try {
    const raw = await readFile(statePath(sportKey), "utf-8");
    return JSON.parse(raw) as CheckpointState;
  } catch {
    return null;
  }
}

export async function saveState(state: CheckpointState): Promise<void> {
  await mkdir(STATE_DIR, { recursive: true });
  state.updatedAt = new Date().toISOString();
  await writeFile(statePath(state.sportKey), JSON.stringify(state, null, 2));
}

export function createInitialState(
  sportKey: string,
  slug: string,
  startDate: string,
  endDate: string,
): CheckpointState {
  return {
    sportKey,
    slug,
    startDate,
    endDate,
    discoveryCursor: startDate,
    discoveryComplete: false,
    events: {},
    refinedEventIds: [],
    processedCommenceTimes: [],
    exportedEventIds: [],
    lastQuota: null,
    updatedAt: new Date().toISOString(),
  };
}

export async function updateQuotaInState(
  state: CheckpointState,
  quota: QuotaInfo,
): Promise<void> {
  state.lastQuota = quota;
  await saveState(state);
}
