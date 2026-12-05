/**
 * Feature switches.
 *
 * Strava binding / ride upload is postponed to a later release: the implementation
 * stays in the codebase (lib/strava.ts, StravaBindDialog, TCX export) but every UI
 * entry point is hidden and the profile-step routing ignores the Strava state while
 * this flag is false.
 */
export const STRAVA_ENABLED = false;
