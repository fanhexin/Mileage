export interface RiderProfile {
  weightKg: number;
  ftp: number;
  savedAt: number;
}

export const RIDER_PROFILE_KEY = 'mileage:rider:v1';

export function loadRiderProfile(): RiderProfile | null {
  try {
    const raw = localStorage.getItem(RIDER_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RiderProfile>;
    const weightKg = Number(parsed.weightKg);
    const ftp = Number(parsed.ftp);
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) return null;
    if (!Number.isFinite(ftp) || ftp < 50 || ftp > 600) return null;
    return { weightKg, ftp, savedAt: Number(parsed.savedAt) || Date.now() };
  } catch {
    return null;
  }
}

export function saveRiderProfile(weightKg: number, ftp: number): RiderProfile {
  const profile: RiderProfile = {
    weightKg: Math.round(weightKg * 10) / 10,
    ftp: Math.round(ftp),
    savedAt: Date.now()
  };
  localStorage.setItem(RIDER_PROFILE_KEY, JSON.stringify(profile));
  return profile;
}
