/**
 * The two sellable versions of a demo (lib/versions.ts tells the story).
 *
 * Kept apart from lib/versions.ts on purpose: that module is "use client", and
 * server code that imports a value from it gets a client reference — a function
 * that throws — instead of the value. FITT Billing's project detail looped over
 * VERSION_KEYS that way and answered 500 on every call. Server and browser
 * alike read the keys from here.
 */
export const VERSION_KEYS = ["standard", "premium"] as const;
export type VersionKey = (typeof VERSION_KEYS)[number];
