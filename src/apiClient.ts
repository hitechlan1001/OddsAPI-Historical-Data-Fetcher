import { getApiKey, API_BASE_URL } from "./config.js";
import type {
  HistoricalEventsResponse,
  HistoricalOddsResponse,
  QuotaInfo,
} from "./types.js";

let lastQuota: QuotaInfo = { requestsUsed: null, requestsRemaining: null };

export function getLastQuota(): QuotaInfo {
  return { ...lastQuota };
}

function parseQuota(headers: Headers): QuotaInfo {
  const used = headers.get("x-requests-used");
  const remaining = headers.get("x-requests-remaining");
  lastQuota = {
    requestsUsed: used !== null ? Number(used) : null,
    requestsRemaining: remaining !== null ? Number(remaining) : null,
  };
  return lastQuota;
}

function logQuota(endpoint: string, quiet = false): void {
  const { requestsUsed, requestsRemaining } = lastQuota;
  if (quiet) return;
  if (requestsUsed !== null && requestsRemaining !== null) {
    console.log(
      `[quota] ${endpoint} — used: ${requestsUsed}, remaining: ${requestsRemaining}`,
    );
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  label: string,
  maxRetries = 5,
  quiet = false,
): Promise<Response> {
  let attempt = 0;
  while (true) {
    attempt++;
    const response = await fetch(url);
    parseQuota(response.headers);

    if (response.ok) {
      logQuota(label, quiet);
      return response;
    }

    if (response.status === 401) {
      throw new Error("Invalid API key (401). Check ODDS_API_KEY in .env");
    }

    if (response.status === 402 || response.status === 403) {
      const body = await response.text();
      throw new Error(
        `API access denied (${response.status}). Historical data requires a paid plan. ${body}`,
      );
    }

    if (
      (response.status === 429 || response.status >= 500) &&
      attempt < maxRetries
    ) {
      const delay = Math.min(1000 * 2 ** attempt, 60_000);
      console.warn(
        `[retry] ${label} HTTP ${response.status}, waiting ${delay}ms (attempt ${attempt}/${maxRetries})`,
      );
      await sleep(delay);
      continue;
    }

    const body = await response.text();
    throw new Error(`API error ${response.status} for ${label}: ${body}`);
  }
}

export async function fetchHistoricalEvents(
  sportKey: string,
  date: string,
  options?: { quiet?: boolean },
): Promise<HistoricalEventsResponse> {
  const params = new URLSearchParams({
    apiKey: getApiKey(),
    date,
  });
  const url = `${API_BASE_URL}/historical/sports/${sportKey}/events?${params}`;
  const response = await fetchWithRetry(
    url,
    `events@${date}`,
    5,
    options?.quiet ?? false,
  );
  return (await response.json()) as HistoricalEventsResponse;
}

export async function fetchHistoricalOdds(
  sportKey: string,
  date: string,
  eventIds?: string[],
): Promise<HistoricalOddsResponse> {
  const params = new URLSearchParams({
    apiKey: getApiKey(),
    regions: "us",
    markets: "h2h,spreads,totals",
    oddsFormat: "american",
    date,
  });
  if (eventIds && eventIds.length > 0) {
    params.set("eventIds", eventIds.join(","));
  }
  const url = `${API_BASE_URL}/historical/sports/${sportKey}/odds?${params}`;
  const response = await fetchWithRetry(
    url,
    `odds@${date}${eventIds ? ` (${eventIds.length} events)` : ""}`,
  );
  return (await response.json()) as HistoricalOddsResponse;
}
