import { getSport } from "./config.js";

/** Parse YYYY-M-D or YYYY-MM-DD into ISO8601 UTC midnight */
export function parseDateToIso(dateStr: string): string {
  const trimmed = dateStr.trim();
  const parts = trimmed.split(/[-/]/).map((p) => p.trim());
  if (parts.length !== 3) {
    throw new Error(
      `Invalid date "${dateStr}". Use YYYY-M-D (e.g. 2024-7-4 or 2024-07-04)`,
    );
  }
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) {
    throw new Error(`Invalid date "${dateStr}"`);
  }
  const d = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date "${dateStr}"`);
  }
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export interface EnvRunConfig {
  sport: string;
  startDate?: string;
  endDate?: string;
  reset: boolean;
  dryRun: boolean;
}

/**
 * Read run settings from .env:
 *   SPORT=nfl
 *   PERIOD=2024-7-4,2024-7-9
 *
 * Optional: START_DATE / END_DATE (same formats), RESET=true, DRY_RUN=true
 */
export function getEnvRunConfig(): EnvRunConfig {
  const sport = (process.env.SPORT ?? process.env.SPORTS ?? "").trim().toLowerCase();
  if (!sport) {
    throw new Error(
      "SPORT is not set in .env. Example: SPORT=nfl",
    );
  }
  getSport(sport);

  let startDate: string | undefined;
  let endDate: string | undefined;

  const period = process.env.PERIOD?.trim();
  if (period) {
    const parts = period.split(",").map((p) => p.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new Error(
        'PERIOD must be two dates separated by a comma. Example: PERIOD=2024-7-4,2024-7-9',
      );
    }
    startDate = parseDateToIso(parts[0]);
    endDate = parseDateToIso(parts[1]);
    // End of last day: use end of day UTC or keep as start of end day?
    // User likely means inclusive range through July 9 - use end of day
    const endParts = parts[1].split(/[-/]/).map((p) => p.trim());
    const endD = new Date(
      Date.UTC(Number(endParts[0]), Number(endParts[1]) - 1, Number(endParts[2]), 23, 59, 59),
    );
    endDate = endD.toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  if (process.env.START_DATE?.trim()) {
    startDate = parseDateToIso(process.env.START_DATE);
  }
  if (process.env.END_DATE?.trim()) {
    const endRaw = process.env.END_DATE.trim();
    const endParts = endRaw.split(/[-/]/).map((p) => p.trim());
    const endD = new Date(
      Date.UTC(Number(endParts[0]), Number(endParts[1]) - 1, Number(endParts[2]), 23, 59, 59),
    );
    endDate = endD.toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  const reset =
    process.env.RESET === "true" ||
    process.env.RESET === "1" ||
    process.env.RESET === "yes";

  const dryRun =
    process.env.DRY_RUN === "true" ||
    process.env.DRY_RUN === "1" ||
    process.env.DRY_RUN === "yes";

  return { sport, startDate, endDate, reset, dryRun };
}
