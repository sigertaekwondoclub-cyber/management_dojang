import { createClient as createServerClient } from '@/lib/supabase/server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import type { Profile } from '@/lib/types'

export interface AuthUserContext {
  userId: string
  email: string
  profile: Profile
}

export function verifyChildBelongsToParent(
  primarySiswaId: string | null,
  targetSiswaId: string,
  siblingIds: string[] = []
): boolean {
  if (!primarySiswaId || !targetSiswaId) return false
  if (primarySiswaId === targetSiswaId) return true
  return siblingIds.includes(targetSiswaId)
}

export async function requireUser(): Promise<AuthUserContext> {
  const supabase = createServerClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    throw new Error('UNAUTHORIZED: Harap login terlebih dahulu.')
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { data: profile, error: pErr } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (pErr || !profile) {
    throw new Error('PROFILE_NOT_FOUND: Profil pengguna tidak ditemukan.')
  }

  return {
    userId: user.id,
    email: user.email || '',
    profile: profile as Profile,
  }
}

export async function requireAdmin(): Promise<AuthUserContext> {
  const ctx = await requireUser()
  if (ctx.profile.role !== 'admin') {
    throw new Error('FORBIDDEN: Tindakan ini memerlukan hak akses Admin.')
  }
  return ctx
}

export async function requirePelatih(): Promise<AuthUserContext> {
  const ctx = await requireUser()
  if (ctx.profile.role !== 'pelatih' && ctx.profile.role !== 'admin') {
    throw new Error('FORBIDDEN: Tindakan ini memerlukan hak akses Pelatih.')
  }
  return ctx
}

export async function requireOrtu(): Promise<AuthUserContext> {
  const ctx = await requireUser()
  if (ctx.profile.role !== 'ortu' && ctx.profile.role !== 'admin') {
    throw new Error('FORBIDDEN: Tindakan ini memerlukan hak akses Orang Tua.')
  }
  return ctx
}
