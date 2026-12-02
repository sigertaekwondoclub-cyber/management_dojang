'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/Card'
import Link from 'next/link'
import { getJakartaDateParts } from '@/lib/utils'
import { normalizePhone } from '@/lib/smart-ux'

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

export default function PelatihDashboardPage() {
  const [stats, setStats] = useState({
    sesiBulanIni: 0,
    estimasiHonor: 0,
    isOfficialPayroll: false,
    ujianPending: 0
  })
  const [loading, setLoading] = useState(true)
  const [pelatihInfo, setPelatihInfo] = useState<{nama: string, id: string} | null>(null)
  
  // Widget baru states
  const [kehadiranKelas, setKehadiranKelas] = useState<{ kelas: string; pct: number; total: number; hadir: number }[]>([])
  const [alphaWarning, setAlphaWarning] = useState<{ nama: string; count: number; noHpOrtu?: string }[]>([])
  const [riwayatHonor, setRiwayatHonor] = useState<{ bulan: number; tahun: number; total_payout: number; status_dibayar: boolean }[]>([])

  const supabase = createClient()

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: profile } = await supabase.from('profiles').select('pelatih_id').eq('id', user.id).single()
    if (!profile?.pelatih_id) { setLoading(false); return }

    const { data: pData } = await supabase.from('pelatih').select('nama, id').eq('id', profile.pelatih_id).single()
    if (pData) setPelatihInfo(pData)

    const { month: bulan, year: tahun, startOfMonth: startDate, endOfMonth: endDate } = getJakartaDateParts()

    // Cek snapshot payroll_runs resmi untuk bulan/tahun ini
    const { data: runData } = await supabase
      .from('payroll_runs')
      .select('id')
      .eq('bulan', bulan)
      .eq('tahun', tahun)
      .maybeSingle()

    let estimasiHonor = 0
    let isOfficialPayroll = false

    if (runData) {
      const { data: detailData } = await supabase
        .from('payroll_details')
        .select('total_payout')
        .eq('payroll_run_id', runData.id)
        .eq('pelatih_id', profile.pelatih_id)
        .maybeSingle()

      if (detailData) {
        estimasiHonor = Number(detailData.total_payout || 0)
        isOfficialPayroll = true
      }
    }

    if (!isOfficialPayroll) {
      // Hitung estimasi real-time berbasis formula persentase & revenue kelas persis seperti actions.ts
      const [
        pengaturanRes,
        iuranRes,
        classesRes,
        studentsRes,
        absensiRes,
        coachesRes
      ] = await Promise.all([
        supabase.from('pengaturan_club').select('pct_coach_pool, pct_founder_margin').limit(1).maybeSingle(),
        supabase.from('iuran').select('nominal').eq('bulan', bulan).eq('tahun', tahun).eq('status_bayar', 'lunas'),
        supabase.from('program_kelas').select('*').eq('status_aktif', true),
        supabase.from('siswa').select('program_kelas_id').eq('status_aktif', true),
        supabase.from('absensi_pelatih').select('id, program_kelas_id, pelatih_id').gte('tgl', startDate).lte('tgl', endDate),
        supabase.from('pelatih').select('id, is_founder').eq('status_aktif', true)
      ])

      const pctCoachPool = Number(pengaturanRes.data?.pct_coach_pool ?? 0.45)
      const pctFounderMargin = Number(pengaturanRes.data?.pct_founder_margin ?? 0.08)

      const totalIncome = (iuranRes.data || []).reduce((acc, curr) => acc + Number(curr.nominal || 0), 0)
      const coachPoolAmount = totalIncome * pctCoachPool
      const founderMarginAmount = totalIncome * pctFounderMargin

      const activeClasses = classesRes.data || []
      const allActiveStudents = studentsRes.data || []
      const allSessions = absensiRes.data || []
      const allCoaches = coachesRes.data || []

      const classRevenue: Record<string, number> = {}
      let totalClassRevenue = 0

      for (const prog of activeClasses) {
        const count = allActiveStudents.filter(s => s.program_kelas_id === prog.id).length
        const revenue = count * Number(prog.biaya_bulanan || 0)
        classRevenue[prog.id] = revenue
        totalClassRevenue += revenue
      }

      const ratePerSession: Record<string, number> = {}
      for (const prog of activeClasses) {
        const proporsi = totalClassRevenue > 0 ? (classRevenue[prog.id] / totalClassRevenue) : 0
        const classPool = coachPoolAmount * proporsi
        const completedCount = allSessions.filter(s => s.program_kelas_id === prog.id).length
        ratePerSession[prog.id] = completedCount > 0 ? (classPool / completedCount) : 0
      }

      const taughtSessions = allSessions.filter(s => s.pelatih_id === profile.pelatih_id)
      let teachingHonor = 0
      for (const sess of taughtSessions) {
        if (sess.program_kelas_id && ratePerSession[sess.program_kelas_id]) {
          teachingHonor += ratePerSession[sess.program_kelas_id]
        }
      }

      const myCoachInfo = allCoaches.find(c => c.id === profile.pelatih_id)
      const founderCoaches = allCoaches.filter(c => c.is_founder)
      const founderShare = (myCoachInfo?.is_founder && founderCoaches.length > 0)
        ? (founderMarginAmount / founderCoaches.length)
        : 0

      estimasiHonor = Math.round(teachingHonor + founderShare)
    }

    // Parallel fetch metric pendukung dashboard lainnya
    const [
      absensiResult,
      ujianResult,
      absensiSiswaResult,
      alphaSiswaResult,
      honorResult
    ] = await Promise.all([
      supabase.from('absensi_pelatih').select('pelatih_id').gte('tgl', startDate).lte('tgl', endDate),
      supabase.from('ujian_sabuk').select('id').is('hasil', null),
      supabase.from('absensi_siswa').select('kelas, status_hadir').eq('pelatih_id_pengajar', profile.pelatih_id).gte('tgl', startDate).lte('tgl', endDate),
      supabase.from('absensi_siswa').select('siswa_id, status_hadir, siswa:siswa_id(nama, no_hp_ortu)').eq('pelatih_id_pengajar', profile.pelatih_id).eq('status_hadir', 'alpha').gte('tgl', startDate).lte('tgl', endDate),
      supabase.from('payroll_details').select('total_payout, status_dibayar, payroll_runs(bulan, tahun)').eq('pelatih_id', profile.pelatih_id).order('created_at', { ascending: false }).limit(3)
    ])

    const absensiList = absensiResult.data || []
    const mySesi = absensiList.filter(a => a.pelatih_id === profile.pelatih_id).length

    const ujianData = ujianResult.data

    setStats({
      sesiBulanIni: mySesi,
      estimasiHonor,
      isOfficialPayroll,
      ujianPending: ujianData?.length || 0
    })

    // ── Widget 1: Kehadiran per Kelas ──
    const asData = absensiSiswaResult.data || []
    const kelasMap: Record<string, { total: number; hadir: number }> = {}
    asData.forEach((r: any) => {
      if (!kelasMap[r.kelas]) kelasMap[r.kelas] = { total: 0, hadir: 0 }
      kelasMap[r.kelas].total++
      if (r.status_hadir === 'hadir') kelasMap[r.kelas].hadir++
    })
    setKehadiranKelas(Object.entries(kelasMap).map(([kelas, v]) => ({
      kelas, total: v.total, hadir: v.hadir,
      pct: v.total > 0 ? Math.round((v.hadir / v.total) * 100) : 0,
    })).sort((a, b) => b.total - a.total))

    // ── Widget 2: Alpha Warning & Churn Alert ──
    const alphaMap: Record<string, { nama: string; count: number; noHpOrtu?: string }> = {}
    ;(alphaSiswaResult.data || []).forEach((r: any) => {
      const sId = r.siswa_id
      if (!alphaMap[sId]) {
        alphaMap[sId] = {
          nama: (r.siswa as any)?.nama || '-',
          count: 0,
          noHpOrtu: (r.siswa as any)?.no_hp_ortu || '',
        }
      }
      alphaMap[sId].count++
    })
    setAlphaWarning(
      Object.entries(alphaMap)
        .map(([_, v]) => ({ nama: v.nama, count: v.count, noHpOrtu: v.noHpOrtu }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
    )

    // ── Widget 3: Riwayat Honor ──
    const rawHonor = honorResult.data || []
    setRiwayatHonor(rawHonor.map((h: any) => ({
      total_payout: h.total_payout,
      status_dibayar: h.status_dibayar,
      bulan: h.payroll_runs?.bulan || 0,
      tahun: h.payroll_runs?.tahun || 0
    })).filter(h => h.bulan > 0))

    setLoading(false)
  }, [supabase])

  useEffect(() => { fetchDashboard() }, [fetchDashboard])

  const BULAN_NAMES = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

  if (loading) return <div className="p-8 text-center text-dark/50 font-bold font-sans">Memuat Dashboard...</div>
  if (!pelatihInfo) return <div className="p-8 text-center text-dark font-bold font-sans">Akun Anda belum ditautkan ke data pelatih.</div>

  return (
    <div className="flex flex-col gap-6 max-w-5xl mx-auto pb-10">
      <div>
        <h1 className="text-3xl font-bold font-sans text-dark">🏠 Dashboard Pelatih</h1>
        <p className="text-dark/60 font-sans mt-1">Selamat datang, <span className="font-bold text-dark">{pelatihInfo.nama}</span>!</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Sesi Mengajar */}
        <Card className="p-6 border-2 border-dark bg-[#BFDBFE] hover:-translate-y-1 transition-transform">
          <div className="flex justify-between items-start">
            <div>
              <div className="text-sm font-sans font-bold text-dark/60">Sesi Bulan Ini</div>
              <div className="text-4xl font-bold font-sans text-dark mt-1">{stats.sesiBulanIni}</div>
            </div>
            <div className="text-4xl opacity-80">📋</div>
          </div>
          <Link href="/pelatih/absensi" className="text-xs font-bold text-dark mt-4 block hover:underline">Isi Absensi Baru →</Link>
        </Card>

        {/* Estimasi Honor */}
        <Card className="p-6 border-2 border-dark bg-[#BBF7D0] hover:-translate-y-1 transition-transform">
          <div className="flex justify-between items-start">
            <div>
              <div className="text-sm font-sans font-bold text-dark/60">
                {stats.isOfficialPayroll ? 'Honor Bulan Ini (Payroll Resmi)' : 'Estimasi Honor (Real-time)'}
              </div>
              <div className="text-2xl font-bold font-sans text-dark mt-2">{formatRupiah(stats.estimasiHonor)}</div>
            </div>
            <div className="text-4xl opacity-80">💰</div>
          </div>
          <div className="text-xs text-dark/70 mt-3 font-sans">
            {stats.isOfficialPayroll
              ? '*Hasil kalkulasi payroll resmi yang telah dirilis club.'
              : '*Estimasi berdasarkan porsi iuran terbayar & kelas mengajar.'}
          </div>
          <Link href="/pelatih/estimasi" className="text-xs font-bold text-dark mt-3 block hover:underline">
            📊 Lihat rincian kalkulasi detail →
          </Link>
        </Card>


        {/* Ujian Pending */}
        <Card className={`p-6 border-2 border-dark hover:-translate-y-1 transition-transform ${stats.ujianPending > 0 ? 'bg-[#FDE68A]' : 'bg-background'}`}>
          <div className="flex justify-between items-start">
            <div>
              <div className="text-sm font-sans font-bold text-dark/60">Ujian Menunggu Nilai</div>
              <div className="text-4xl font-bold font-sans text-dark mt-1">{stats.ujianPending}</div>
            </div>
            <div className="text-4xl opacity-80">🏅</div>
          </div>
          {stats.ujianPending > 0 && (
            <Link href="/pelatih/ujian" className="text-xs font-bold text-dark mt-4 block hover:underline">
              Input nilai sekarang →
            </Link>
          )}
        </Card>
      </div>

      {/* ── BARIS 2: Widget Baru ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-2">
        {/* Kehadiran per Kelas */}
        <Card className="border-2 border-dark p-6 flex flex-col gap-4">
          <div>
            <h3 className="font-bold text-dark text-lg font-sans">📈 Kehadiran Siswa Bulan Ini</h3>
            <p className="text-xs text-dark/60 font-sans">Persentase kehadiran di kelas yang Anda ajar</p>
          </div>
          {kehadiranKelas.length === 0 ? (
            <div className="text-center py-8 text-dark/40 text-sm font-sans">Belum ada data absensi murid bulan ini</div>
          ) : (
            <div className="flex flex-col gap-4">
              {kehadiranKelas.map(k => (
                <div key={k.kelas} className="flex flex-col gap-1">
                  <div className="flex justify-between items-center text-sm font-bold text-dark font-sans">
                    <span>Kelas {k.kelas}</span>
                    <span className={k.pct >= 85 ? 'text-green-600' : k.pct >= 70 ? 'text-yellow-600' : 'text-red-500'}>{k.pct}%</span>
                  </div>
                  <div className="h-3 bg-dark/10 rounded-full border border-dark/10 overflow-hidden">
                    <div 
                      className={`h-full transition-all ${k.pct >= 85 ? 'bg-primary' : k.pct >= 70 ? 'bg-yellow-400' : 'bg-accent'}`}
                      style={{ width: `${k.pct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-dark/50 font-sans">{k.hadir} hadir dari {k.total} log absensi</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Siswa Alpha Warning */}
        <Card className={`border-2 border-dark p-6 flex flex-col gap-4 ${alphaWarning.length > 0 ? 'border-accent' : ''}`}>
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-bold text-dark text-lg font-sans">⚠️ Murid Alpha Terbanyak</h3>
              <p className="text-xs text-dark/60 font-sans">Siswa yang tidak hadir tanpa keterangan bulan ini</p>
            </div>
            {alphaWarning.length > 0 && <span className="text-2xl animate-wiggle">🚨</span>}
          </div>
          {alphaWarning.length === 0 ? (
            <div className="text-center py-8 text-dark/40 text-sm font-sans">
              <div className="text-3xl mb-2">🎉</div>
              Bagus! Tidak ada murid alpha bulan ini.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {alphaWarning.map((s, idx) => {
                const waPhone = normalizePhone(s.noHpOrtu)
                const waText = encodeURIComponent(
                  `Halo Bapak/Ibu, kami dari tim pelatih Siger Taekwondo Club ingin menanyakan kabar ananda ${s.nama} yang tercatat belum hadir latihan beberapa kali bulan ini. Semoga sehat selalu dan ditunggu kehadirannya di latihan berikutnya!`
                )
                return (
                  <div key={idx} className="flex items-center justify-between gap-2 p-3 bg-background border-2 border-dark/10 rounded-xl hover:border-dark/30 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-bold text-sm text-dark/40 font-mono">#{idx+1}</span>
                      <span className="font-bold text-dark text-sm font-sans truncate">{s.nama}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-accent font-sans">{s.count}× Alpha</span>
                      {waPhone && (
                        <a
                          href={`https://wa.me/${waPhone}?text=${waText}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold bg-primary border border-dark px-2 py-1 rounded-lg hover:shadow-brutal transition-all"
                          title="Sapa orang tua via WhatsApp"
                        >
                          💬 Sapa WA
                        </a>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>

      {/* ── BARIS 3: Riwayat Honor ── */}
      <Card className="border-2 border-dark p-6 flex flex-col gap-4">
        <div>
          <h3 className="font-bold text-dark text-lg font-sans">🏅 Riwayat Honor (3 Bulan Terakhir)</h3>
          <p className="text-xs text-dark/60 font-sans">Status pembayaran rincian honor payroll resmi dari club</p>
        </div>
        {riwayatHonor.length === 0 ? (
          <div className="text-center py-8 text-dark/40 text-sm font-sans">Belum ada slip honor resmi yang dirilis oleh admin.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {riwayatHonor.map((h, idx) => (
              <div key={idx} className="p-4 bg-white border-2 border-dark rounded-xl flex flex-col justify-between gap-3 hover:-translate-y-0.5 transition-transform">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-[10px] font-bold text-dark/50 uppercase tracking-wider font-sans">Periode</p>
                    <p className="font-bold text-dark text-sm font-sans">{BULAN_NAMES[h.bulan]} {h.tahun}</p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 border border-dark rounded-none font-sans ${h.status_dibayar ? 'bg-primary text-dark' : 'bg-accent text-white'}`}>
                    {h.status_dibayar ? 'Lunas Dibayar' : 'Pending'}
                  </span>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-dark/50 uppercase tracking-wider font-sans">Nominal Diterima</p>
                  <p className="text-lg font-bold text-dark font-sans">{formatRupiah(h.total_payout)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
