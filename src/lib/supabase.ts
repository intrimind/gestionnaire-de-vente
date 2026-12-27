import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppState } from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseKey && /^https?:\/\//i.test(supabaseUrl)
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudSnapshot {
  data: AppState;
  updatedAt: string;
}

export function isValidAppState(raw: unknown): raw is Partial<AppState> {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  return (
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.sales) &&
    candidate.settings !== undefined &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null
  );
}

export async function pullStoreState(userId: string): Promise<CloudSnapshot | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('store_state')
    .select('data, updated_at')
    .eq('owner_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data || !isValidAppState(data.data)) {
    return null;
  }
  return {
    data: data.data as AppState,
    updatedAt: String(data.updated_at),
  };
}

export async function pushStoreState(userId: string, state: AppState): Promise<string> {
  if (!supabase) {
    throw new Error('Le service cloud n’est pas configuré.');
  }
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('store_state')
    .upsert(
      {
        owner_id: userId,
        data: state,
        updated_at: nowIso,
      },
      { onConflict: 'owner_id' }
    )
    .select('updated_at')
    .single();

  if (error) {
    throw error;
  }
  return String(data?.updated_at ?? nowIso);
}
