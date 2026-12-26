/** The ranked ladder: five ranks of three steps each, then Waker. Seasons last four weeks. */
export const RANKS = ['Fallow', 'Furrow', 'Sheaf', 'Beacon', 'Hoard', 'Waker'];
export const STEP = 50;
export const RANK_SIZE = STEP * 3;
export const SEASON_WEEKS = 4;
const POINTS = [30, 20, 10, -5, -12, -20];
const SAFE_RANKS = 2; // the first ranks never lose points

export function rankOf(points) {
  const rank = Math.min(RANKS.length - 1, Math.floor(points / RANK_SIZE));
  const within = points - rank * RANK_SIZE;
  const top = rank === RANKS.length - 1;
  return {
    rank, name: RANKS[rank], step: top ? 0 : 1 + Math.floor(within / STEP),
    into: top ? within : within % STEP, of: top ? 0 : STEP,
  };
}

/**
 * Points after a finish. A rank once reached is kept for the season. Matches against
 * computer-made clans give half points above the ranks that never lose any.
 */
export function afterMatch(points, place, { computerMade = true } = {}) {
  const { rank } = rankOf(points);
  let change = POINTS[place - 1] ?? 0;
  if (rank < SAFE_RANKS) change = Math.max(0, change);
  else if (computerMade) change = change > 0 ? Math.floor(change / 2) : Math.ceil(change / 2);
  const next = Math.max(rank * RANK_SIZE, points + change);
  return { points: next, change: next - points };
}

/** How well computer-made clans play against someone of this rank, from 0 to 1. */
export const keeperSkill = (points) => Math.min(1, 0.15 + points / 850);
