import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env ? import.meta.env.VITE_SUPABASE_URL : undefined) as string | undefined;
const supabaseAnonKey = (import.meta.env ? import.meta.env.VITE_SUPABASE_ANON_KEY : undefined) as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('SEU-PROJETO') &&
    !supabaseAnonKey.includes('SUA_CHAVE')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function signInWithGoogle() {
  if (!supabase) {
    throw new Error('Supabase não configurado neste ambiente. Modo Local ativo.');
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  if (error) throw error;
}

export async function signOutSupabase() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function uploadCardArtToStorage(file: File, slug: string): Promise<string> {
  if (!supabase) {
    throw new Error('Storage disponível apenas com Supabase configurado.');
  }
  const ext = file.name.split('.').pop() || 'jpg';
  const filePath = `cards/${slug}_${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('card-art').upload(filePath, file, {
    upsert: true,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('card-art').getPublicUrl(filePath);
  return data.publicUrl;
}
