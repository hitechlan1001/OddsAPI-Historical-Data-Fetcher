/**
 * Derive season year from commence_time (UTC).
 * NFL: Sep–Dec = that calendar year; Jan–Jul = previous year (playoffs / Super Bowl).
 * NBA: Oct–Jun spans; season labeled by start year (Oct–Dec = year, Jan–Sep = year-1).
 * MLB: Mar–Oct; Jan–Feb = previous year.
 */
export function getSeasonYear(
  slug: string,
  commenceTimeIso: string,
): number {
  const d = new Date(commenceTimeIso);
  const month = d.getUTCMonth() + 1;
  const year = d.getUTCFullYear();

  switch (slug) {
    case "nfl":
    case "cfb":
    case "cfl":
      if (month >= 9) return year;
      if (month <= 2) return year - 1;
      return year;

    case "nba":
    case "wnba":
    case "cbb":
      if (month >= 10) return year;
      if (month <= 6) return year - 1;
      return year;

    case "mlb":
      if (month >= 3 && month <= 10) return year;
      if (month <= 2) return year - 1;
      return year;

    case "nhl":
      if (month >= 10) return year;
      if (month <= 6) return year - 1;
      return year;

    default:
      return month >= 7 ? year : year - 1;
  }
}
