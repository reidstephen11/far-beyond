// Body builders normally bake in the parked blades. A vehicle with moving
// blades supplies them separately. Scope the change to that vehicle alone.
export let movingWipers = false;
export function withMovingWipers<T>(build: () => T): T {
  movingWipers = true;
  try {
    return build();
  } finally {
    movingWipers = false;
  }
}
