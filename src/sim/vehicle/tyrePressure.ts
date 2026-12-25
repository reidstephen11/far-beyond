import type { VehicleCondition } from './condition';

/** The pressures on offer: a last resort for soft ground, then rock and mud, trails and the road. */
export const tyrePressures = [12, 18, 24, 36] as const;

/** The next pressure down, and from the lowest back up to the road's. */
export function nextPressure(psi: number): number {
  return [...tyrePressures].reverse().find((p) => p < psi) ?? 36;
}

export function pressurePsi(c: Pick<VehicleCondition, 'lowPressure' | 'tyrePressurePsi'>): number {
  return c.tyrePressurePsi ?? (c.lowPressure ? 18 : 36);
}

/** 0 at road pressure, 1 at 18 psi and below. */
export function pressureSoftness(c: Pick<VehicleCondition, 'lowPressure' | 'tyrePressurePsi'>): number {
  return Math.max(0, Math.min(1, (36 - pressurePsi(c)) / 18));
}

/** 0 at 18 psi and above, 1 at 12: a longer footprint still, on a sidewall too slack to look after itself. */
export function pressureSlack(c: Pick<VehicleCondition, 'lowPressure' | 'tyrePressurePsi'>): number {
  return Math.max(0, Math.min(1, (18 - pressurePsi(c)) / 6));
}

export function setPressure(c: VehicleCondition, psi: number): void {
  c.tyrePressurePsi = psi;
  c.lowPressure = psi < 36;
}

/** A puncture's air loss is independent of the chosen pressure: pumping never repairs it. */
export function wheelPsi(c: VehicleCondition, wheel: number): number {
  return pressurePsi(c) * Math.max(0, Math.min(1, c.tyres[wheel]));
}

/**
 * Soft sand and tyre pressure (v1.96): let down to 18 psi the tyre spreads and floats over
 * the sand; hard at 36 psi it digs in and drags. At 12 psi it floats best of all. Multipliers on
 * the sand's sink and drag.
 */
export function sandPressure(c: Pick<VehicleCondition, 'lowPressure' | 'tyrePressurePsi'>): {
  sink: number;
  drag: number;
} {
  const hard = 1 - pressureSoftness(c),
    slack = pressureSlack(c);
  return { sink: 0.7 + 0.8 * hard - 0.2 * slack, drag: 0.7 + 0.9 * hard - 0.15 * slack };
}
