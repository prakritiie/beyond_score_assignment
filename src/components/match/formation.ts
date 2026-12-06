/**
 * 4-3-3 spots by shirt number, as [x %, y %] on an upright pitch
 * with this team's goal at the bottom.
 */
export const SPOTS: Record<number, [number, number]> = {
  1: [50, 91],
  2: [87, 70],
  4: [63, 75],
  5: [37, 75],
  3: [13, 70],
  6: [50, 56],
  8: [75, 46],
  10: [25, 46],
  7: [83, 22],
  9: [50, 13],
  11: [17, 22],
};

/** Both sides on the broadcast pitch: u runs goal to goal, v far to near. */
export const BROADCAST_DOTS = (["home", "away"] as const).flatMap((team) =>
  Object.values(SPOTS).map(([x, y]) => {
    const depth = (100 - y) / 100;
    return team === "home"
      ? { u: 0.03 + depth * 0.52, v: x / 100, team }
      : { u: 0.97 - depth * 0.52, v: 1 - x / 100, team };
  }),
);
