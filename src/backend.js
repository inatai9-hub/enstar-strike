import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const isOnlineConfigured = Boolean(url && anonKey);
export const supabase = isOnlineConfigured ? createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  realtime: { params: { eventsPerSecond: 8 } }
}) : null;

export async function getConnectionStatus() {
  if (!supabase) return { online: false, label: 'DEMO MODE' };
  const { data, error } = await supabase.auth.getSession();
  if (error) return { online: false, label: 'CONNECTION ERROR' };
  return { online: true, label: data.session ? 'ONLINE' : 'AUTH READY' };
}

export async function sendMagicLink(email) {
  if (!supabase) throw new Error('Supabaseの接続設定がありません。');
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
  if (error) throw error;
}
