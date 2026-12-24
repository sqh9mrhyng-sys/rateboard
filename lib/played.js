/* Was this game-log row a game he played? (2026-12-24, Dennis: "fix all data problems")
   Real lists every game a basketball player was on the roster for, so one he sat out is a row with 0 minutes, 0 rating
   and 0 rax - and counted as a game: Giannis 2025-26 read 83 games at 2.05 rax when he played 36 at 4.72. Preseason and
   summer league games pay no rax and don't count either. The G League does pay, so it counts. */
export const PLAYED_SQL = `(CASE WHEN COALESCE(rax, 0) <> 0 THEN 1
  WHEN COALESCE(seasonType, '') IN ('preseason', 'offseason') THEN 0
  WHEN sport IN ('nba', 'wnba', 'ncaam') AND COALESCE(min, 0) = 0 AND COALESCE(rating, 0) = 0 THEN 0 ELSE 1 END)`;
/* A rated game that shows no rax is a game whose earnings weren't read, not a zero: in the complete 2025 and 2026 seasons
   a game rated 0.5 or better was paid 0 four times in more than 200,000. Real posts some earnings a day or more late, and not
   always in order, so these stay blank and are asked about again (functions/api/rax.js, raxGapTick). */
export const PAID_RATING = 0.5;
