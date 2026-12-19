/**
 * Self-hosted server backend configuration helper.
 * External Supabase has been replaced by the built-in Express API (/api/*).
 */

export const isServerBackendEnabled = true;
// Compatibility flag kept for legacy components that check backend availability
export const isSupabaseConfigured = true;

export { fetchServerHealth } from './serverApi';
