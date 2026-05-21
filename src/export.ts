import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { stringify } from "csv-stringify/sync";
import type { GameRow } from "./types.js";

export const CSV_COLUMNS: (keyof GameRow)[] = [
  "event_id",
  "sport",
  "season",
  "game_date",
  "home_team",
  "away_team",
  "closing_ml_home",
  "closing_ml_away",
  "closing_spread_home",
  "closing_spread_home_price",
  "closing_spread_away",
  "closing_spread_away_price",
  "closing_total",
  "closing_over_price",
  "closing_under_price",
  "bookmaker_count",
  "snapshot_timestamp",
  "spread_min",
  "spread_max",
  "total_min",
  "total_max",
  "home_score",
  "away_score",
];

const OUTPUT_DIR = path.resolve("output");

function outputDirForSport(slug: string): string {
  return path.join(OUTPUT_DIR, slug);
}

function seasonFilePath(slug: string, season: number): string {
  return path.join(outputDirForSport(slug), `${slug}_${season}.csv`);
}

function combinedFilePath(slug: string): string {
  return path.join(outputDirForSport(slug), `${slug}_all.csv`);
}

function rowToRecord(row: GameRow): string[] {
  return CSV_COLUMNS.map((col) => {
    const v = row[col];
    return v === "" ? "" : String(v);
  });
}

async function readExistingEventIds(filePath: string): Promise<Set<string>> {
  try {
    const content = await readFile(filePath, "utf-8");
    const lines = content.trim().split("\n");
    if (lines.length <= 1) return new Set();
    const ids = new Set<string>();
    for (let i = 1; i < lines.length; i++) {
      const id = lines[i]!.split(",")[0]?.replace(/^"|"$/g, "");
      if (id) ids.add(id);
    }
    return ids;
  } catch {
    return new Set();
  }
}

export async function appendRows(
  slug: string,
  rows: GameRow[],
): Promise<void> {
  if (rows.length === 0) return;

  const dir = outputDirForSport(slug);
  await mkdir(dir, { recursive: true });

  const bySeason = new Map<number, GameRow[]>();
  for (const row of rows) {
    const list = bySeason.get(row.season) ?? [];
    list.push(row);
    bySeason.set(row.season, list);
  }

  for (const [season, seasonRows] of bySeason) {
    const filePath = seasonFilePath(slug, season);
    const existingIds = await readExistingEventIds(filePath);
    const newRows = seasonRows.filter((r) => !existingIds.has(r.event_id));
    if (newRows.length === 0) continue;

    const records = newRows.map(rowToRecord);
    const fileExists = existingIds.size > 0;

    const csvBody = stringify(records, {
      header: !fileExists,
      columns: CSV_COLUMNS,
    });

    if (fileExists) {
      await writeFile(filePath, csvBody, { flag: "a" });
    } else {
      await writeFile(filePath, csvBody);
    }

    console.log(`[export] Wrote ${newRows.length} rows → ${filePath}`);
  }
}

export async function rebuildCombinedFile(slug: string): Promise<void> {
  const dir = outputDirForSport(slug);
  await mkdir(dir, { recursive: true });

  let files: string[];
  try {
    files = await readdir(dir);
  } catch {
    return;
  }

  const seasonFiles = files
    .filter((f) => f.match(new RegExp(`^${slug}_\\d{4}\\.csv$`)))
    .sort();

  const allRows: GameRow[] = [];

  for (const file of seasonFiles) {
    const content = await readFile(path.join(dir, file), "utf-8");
    const lines = content.trim().split("\n");
    if (lines.length <= 1) continue;

    const header = lines[0]!.split(",");
    for (let i = 1; i < lines.length; i++) {
      const values = parseCsvLine(lines[i]!);
      const row = {} as GameRow;
      CSV_COLUMNS.forEach((col, idx) => {
        const val = values[idx] ?? "";
        if (
          col === "season" ||
          col === "closing_ml_home" ||
          col === "closing_ml_away" ||
          col === "closing_spread_home" ||
          col === "closing_spread_home_price" ||
          col === "closing_spread_away" ||
          col === "closing_spread_away_price" ||
          col === "closing_total" ||
          col === "closing_over_price" ||
          col === "closing_under_price" ||
          col === "bookmaker_count" ||
          col === "spread_min" ||
          col === "spread_max" ||
          col === "total_min" ||
          col === "total_max" ||
          col === "home_score" ||
          col === "away_score"
        ) {
          (row[col] as number | "") = val === "" ? "" : Number(val);
        } else {
          (row[col] as string) = val;
        }
      });
      allRows.push(row);
    }
    void header;
  }

  allRows.sort(
    (a, b) => new Date(a.game_date).getTime() - new Date(b.game_date).getTime(),
  );

  const records = allRows.map(rowToRecord);
  const csv = stringify(records, {
    header: true,
    columns: CSV_COLUMNS,
  });

  const outPath = combinedFilePath(slug);
  await writeFile(outPath, csv);
  console.log(`[export] Combined ${allRows.length} rows → ${outPath}`);
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      inQuotes = !inQuotes;
    } else if (c === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += c;
    }
  }
  result.push(current);
  return result;
}
