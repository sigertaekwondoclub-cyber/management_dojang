import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { getJakartaDateParts } from '@/lib/utils'
import { NextResponse } from 'next/server'

export const revalidate = 60

const supabaseAdmin = getSupabaseAdmin()

export async function GET() {
  const { month: bul, year: tah, startOfMonth: startTgl, endOfMonth: endTgl } = getJakartaDateParts()

  const [siswaRes, pelatihRes, absensiRes] = await Promise.all([
    supabaseAdmin
      .from('siswa')
      .select('id', { count: 'exact', head: true })
      .eq('status_aktif', true),
    supabaseAdmin
      .from('pelatih')
      .select('id', { count: 'exact', head: true })
      .eq('status_aktif', true),
    supabaseAdmin
      .from('absensi_siswa')
      .select('siswa_id, siswa!inner(nama, sabuk_saat_ini, status_aktif)')
      .eq('status_hadir', 'hadir')
      .gte('tgl', startTgl)
      .lte('tgl', endTgl)
  ])

  // Count attendance per active student
  const attendanceCounts: Record<string, { nama: string; sabuk: string; totalHadir: number }> = {}
  if (absensiRes.data) {
    for (const row of absensiRes.data) {
      const s = row.siswa as any
      if (!s || !s.status_aktif) continue
      const id = row.siswa_id
      if (!attendanceCounts[id]) {
        attendanceCounts[id] = {
          nama: s.nama,
          sabuk: s.sabuk_saat_ini,
          totalHadir: 0
        }
      }
      attendanceCounts[id].totalHadir += 1
    }
  }

  const topDisiplin = Object.values(attendanceCounts)
    .sort((a, b) => b.totalHadir - a.totalHadir)
    .slice(0, 5)

  return NextResponse.json(
    {
      siswaAktif: siswaRes.count ?? 0,
      pelatihAktif: pelatihRes.count ?? 0,
      topDisiplin,
      periodeBulan: bul,
      periodeTahun: tah,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    }
  )
}
