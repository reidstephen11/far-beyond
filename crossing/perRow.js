/**
 * Tracks are built a row at a time, so the same distance along the track comes up hundreds of
 * times in a row. Keep the last answer from a function of that distance, for each branch and side.
 * Only for functions that give the same answer every time for the same arguments.
 */
export function perRow(fn) {
  const at = Array(9).fill(NaN),
    last = Array(9).fill(0);
  return (s, branch = 0, side = 0) => {
    const i = branch * 3 + side + 1;
    if (at[i] !== s) {
      last[i] = fn(s, branch, side);
      at[i] = s;
    }
    return last[i];
  };
}
