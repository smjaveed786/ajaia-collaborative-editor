import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { StorageMode, WorkspaceAdapter } from '../types/document'
import { LocalDemoStorageAdapter } from './localStorageAdapter'
import { SupabaseStorageAdapter } from './supabaseAdapter'

export function getActiveStorageMode(): StorageMode {
  return isSupabaseConfigured ? 'supabase' : 'local-demo'
}

let cachedAdapter: WorkspaceAdapter | null = null

export function getWorkspaceAdapter(): WorkspaceAdapter {
  if (cachedAdapter) {
    return cachedAdapter
  }
  if (isSupabaseConfigured && supabase) {
    cachedAdapter = new SupabaseStorageAdapter(supabase)
  } else {
    cachedAdapter = new LocalDemoStorageAdapter()
  }
  return cachedAdapter
}
