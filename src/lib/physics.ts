/**
 * Flat-road steady-state speed estimate from power.
 * Uses rolling resistance + aerodynamic drag, with rider + bike mass from weightKg.
 */
export function estimateSpeedKmh(powerWatts: number, weightKg: number): number {
  if (!Number.isFinite(powerWatts) || powerWatts <= 0) return 0;
  const drivetrainEfficiency = 0.95;
  const mass = Math.max(40, weightKg) + 8; // rider + bike
  const gravity = 9.81;
  const rollingResistance = 0.005;
  const airDensity = 1.225;
  const dragArea = 0.32;
  const availablePower = Math.max(0, powerWatts) * drivetrainEfficiency;

  let low = 0;
  let high = 30; // m/s
  for (let i = 0; i < 32; i += 1) {
    const mid = (low + high) / 2;
    const required =
      mass * gravity * rollingResistance * mid +
      0.5 * airDensity * dragArea * mid * mid * mid;
    if (required < availablePower) low = mid;
    else high = mid;
  }
  return low * 3.6;
}

/** Integrate the workout power-percentage curve into a planned distance. */
export function estimateWorkoutDistanceKm(
  curve: [number, number][],
  ftp: number,
  weightKg: number
): number {
  let distanceKm = 0;
  for (let i = 1; i < curve.length; i += 1) {
    const [prevTime, prevPct] = curve[i - 1];
    const [time, pct] = curve[i];
    const dt = Math.max(0, time - prevTime);
    if (!dt) continue;
    const watts = ((prevPct + pct) / 2 / 100) * ftp;
    const speedKmh = estimateSpeedKmh(watts, weightKg);
    distanceKm += (speedKmh / 3.6) * dt / 1000;
  }
  return distanceKm;
}

/**
 * Normalized Power (Coggan): 30 s rolling average, mean of 4th powers, 4th root.
 * `samples` should be one average power value per second.
 */
export function normalizedPower(samples: number[]): number {
  const values = samples.filter((v) => Number.isFinite(v));
  if (!values.length) return 0;
  if (values.length < 30) {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return Math.round(mean);
  }
  let rolling = 0;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    rolling += values[i];
    if (i >= 30) rolling -= values[i - 30];
    const window = Math.min(i + 1, 30);
    sum += (rolling / window) ** 4;
  }
  return Math.round((sum / values.length) ** 0.25);
}

/** Training Stress Score from actual normalized power and duration. */
export function trainingStressScore(normalizedPowerWatts: number, durationSec: number, ftp: number): number {
  if (!ftp || !durationSec) return 0;
  const intensity = normalizedPowerWatts / ftp;
  return (durationSec * normalizedPowerWatts * intensity) / (ftp * 3600) * 100;
}

/**
 * A rider is "pedalling" when the crank is turning or the trainer reports power.
 * Used to decide whether workout time should keep advancing.
 */
export function isPedaling(cadence: number | null, power: number | null): boolean {
  return (cadence ?? 0) > 0 || (power ?? 0) > 5;
}
