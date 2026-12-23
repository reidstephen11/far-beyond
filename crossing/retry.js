// Two retries can happen before either driver sees the other's new position.
// Reserve a different place for each driver, even when a third truck is parked
// in the way. A disconnected truck remains solid until it leaves the track.
const queue = [0];
for (let d = 7; d <= 56; d += 7) queue.push(-d, d);
export function retrySpot(stop, seat, peers, dry) {
  const places = queue.map((d) => stop + d).filter(dry);
  const free = (s) => s !== undefined && !peers.some((p) => Math.abs(s - p.s) < 6.5);
  return reservePlace(places, seat, peers, free);
}
export function reservePlace(places, seat, peers, free) {
  const active = new Set([seat, ...peers.filter((p) => !p.away).map((p) => p.seat)]);
  if (free(places[seat])) return places[seat];
  // Use unreserved places in seat order. Never fall back to an occupied stop.
  const spare = places.filter((s, i) => !active.has(i) && free(s));
  const ahead = [...active].filter((i) => i < seat && !free(places[i])).length;
  return spare[ahead];
}
