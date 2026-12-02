'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
const supabase = createClient()
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import type { Siswa, UjianSabuk } from '@/lib/types'

const BELT_ORDER = ['Putih', 'Kuning', 'Kuning Strip', 'Hijau', 'Hijau Strip', 'Biru', 'Biru Strip', 'Merah', 'Merah Strip 1', 'Merah Strip 2', 'Hitam']

function getNextBelt(currentBelt: string) {
  const index = BELT_ORDER.indexOf(currentBelt)
  if (index === -1 || index === BELT_ORDER.length - 1) return currentBelt
  return BELT_ORDER[index + 1]
}

export default function AdminUjianSabukPage() {
  const [ujianList, setUjianList] = useState<UjianSabuk[]>([])
  const [siswaList, setSiswaList] = useState<Siswa[]>([])
  const [loading, setLoading] = useState(true)
  const { toast, confirm } = useFeedback()

  // Form jadwal baru
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [formTglUjian, setFormTglUjian] = useState('')
  const [formPenguji, setFormPenguji] = useState('')
  const [selectedSiswaIds, setSelectedSiswaIds] = useState<string[]>([])
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Modal evaluasi hasil
  const [evalUjianId, setEvalUjianId] = useState<string | null>(null)
  const [evalHasil, setEvalHasil] = useState<'lulus' | 'tidak_lulus' | null>(null)
  const [evalCatatan, setEvalCatatan] = useState('')
  const [evalNoReg, setEvalNoReg] = useState('')
  const [isRegLocked, setIsRegLocked] = useState(false)
  const [evalUjianData, setEvalUjianData] = useState<UjianSabuk | null>(null)

  const TARGET_SESI_UJIAN = 12
  const [siswaHadirMap, setSiswaHadirMap] = useState<Record<string, number>>({})

  const fetchData = useCallback(async () => {
    setLoading(true)

    // Fetch Ujian — sertakan no_reg_sertifikat
    const { data: uData } = await supabase
      .from('ujian_sabuk')
      .select('*, siswa:siswa_id(nama, no_reg_sertifikat)')
      .order('tgl_ujian', { ascending: false })

    if (uData) setUjianList(uData as UjianSabuk[])

    // Fetch Siswa Aktif — sertakan no_reg_sertifikat
    const { data: sData } = await supabase
      .from('siswa')
      .select('*, program_kelas:program_kelas_id(nama_program, biaya_bulanan)')
      .eq('status_aktif', true)
      .order('nama', { ascending: true })

    if (sData) setSiswaList(sData as Siswa[])

    // Fetch Absensi Siswa untuk hitung kelayakan
    const { data: absData } = await supabase
      .from('absensi_siswa')
      .select('siswa_id, tgl, status_hadir')
      .eq('status_hadir', 'hadir')

    const hadirMap: Record<string, number> = {}
    if (sData && absData) {
      for (const s of sData) {
        const lastPassedExam = (uData || [])
          .filter(u => u.siswa_id === s.id && u.hasil === 'lulus')
          .sort((a, b) => new Date(b.tgl_ujian).getTime() - new Date(a.tgl_ujian).getTime())[0]

        const lastExamDate = lastPassedExam?.tgl_ujian
          ? new Date(lastPassedExam.tgl_ujian).toISOString().split('T')[0]
          : null

        const studentAbsensi = absData.filter(a => {
          if (a.siswa_id !== s.id) return false
          if (lastExamDate) return a.tgl >= lastExamDate
          return true
        })
        hadirMap[s.id] = studentAbsensi.length
      }
    }
    setSiswaHadirMap(hadirMap)
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const toggleSiswaSelection = (siswaId: string) => {
    setSelectedSiswaIds(prev =>
      prev.includes(siswaId) ? prev.filter(id => id !== siswaId) : [...prev, siswaId]
    )
  }

  const handleSelectEligibleStudents = () => {
    const eligibleIds = siswaList
      .filter(s => {
        const targetBelt = getNextBelt(s.sabuk_saat_ini)
        const isMaxBelt = s.sabuk_saat_ini === targetBelt
        const count = siswaHadirMap[s.id] || 0
        return !isMaxBelt && count >= TARGET_SESI_UJIAN
      })
      .map(s => s.id)
    setSelectedSiswaIds(eligibleIds)
  }

  const handleJadwalkan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedSiswaIds.length === 0) {
      setFormError('Pilih minimal 1 siswa untuk dijadwalkan.')
      return
    }

    setFormLoading(true)
    setFormError(null)

    const payload = selectedSiswaIds.map(siswaId => {
      const siswa = siswaList.find(s => s.id === siswaId)
      const sabukAsal = siswa?.sabuk_saat_ini || 'Putih'
      return {
        siswa_id: siswaId,
        tgl_ujian: formTglUjian,
        sabuk_asal: sabukAsal,
        sabuk_tujuan: getNextBelt(sabukAsal),
        penguji: formPenguji,
      }
    })

    const { error } = await supabase.from('ujian_sabuk').insert(payload)

    if (error) {
      setFormError('Gagal menjadwalkan: ' + error.message)
    } else {
      setIsFormOpen(false)
      setFormTglUjian('')
      setFormPenguji('')
      setSelectedSiswaIds([]  )
      await fetchData()
    }
    setFormLoading(false)
  }

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Jadwal Ujian',
      message: 'Apakah Anda yakin ingin menghapus jadwal ujian ini?',
      confirmLabel: 'Hapus',
      variant: 'accent',
    })
    if (!ok) return
    const { error } = await supabase.from('ujian_sabuk').delete().eq('id', id)
    if (error) {
      toast('Gagal menghapus ujian: ' + error.message, 'error')
    } else {
      toast('Jadwal ujian berhasil dihapus.', 'success')
      await fetchData()
    }
  }

  const openEval = (ujian: UjianSabuk) => {
    const siswaData = siswaList.find(s => s.id === ujian.siswa_id)
    // Prioritas: no_reg dari data siswa (permanen), fallback ke ujian sebelumnya
    const existingReg = siswaData?.no_reg_sertifikat || ujian.no_reg_sertifikat || ''
    const locked = Boolean(siswaData?.no_reg_sertifikat)

    setEvalUjianId(ujian.id)
    setEvalUjianData(ujian)
    setEvalHasil(ujian.hasil)
    setEvalCatatan(ujian.catatan || '')
    setEvalNoReg(existingReg)
    setIsRegLocked(locked)
  }

  const submitEval = async () => {
    if (!evalUjianId || !evalHasil || !evalUjianData) return
    setFormLoading(true)

    // Update ujian_sabuk dengan hasil + no_reg
    const { error } = await supabase
      .from('ujian_sabuk')
      .update({
        hasil: evalHasil,
        catatan: evalCatatan || null,
        no_reg_sertifikat: evalNoReg.trim() || null,
      })
      .eq('id', evalUjianId)

    if (!error && evalHasil === 'lulus' && evalNoReg.trim()) {
      // Sinkronisasi no_reg ke siswa hanya jika belum ada (kenaikan pertama)
      const siswaData = siswaList.find(s => s.id === evalUjianData.siswa_id)
      if (!siswaData?.no_reg_sertifikat) {
        await supabase
          .from('siswa')
          .update({ no_reg_sertifikat: evalNoReg.trim() })
          .eq('id', evalUjianData.siswa_id)
      }
    }

    if (!error) {
      setEvalUjianId(null)
      setEvalUjianData(null)
      await fetchData()
    } else {
      alert('Gagal menyimpan hasil: ' + error.message)
    }
    setFormLoading(false)
  }

  // Split ujian by status
  const pendingUjian = ujianList.filter(u => u.hasil === null)
  const completedUjian = ujianList.filter(u => u.hasil !== null)

  return (
    <div className="flex flex-col gap-8 max-w-6xl mx-auto">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold font-sans text-dark">🏅 Manajemen Ujian Sabuk</h1>
          <p className="text-dark/60 font-sans mt-1">Jadwalkan ujian kenaikan tingkat dan input hasil evaluasi</p>
        </div>
        <Button variant="primary" onClick={() => setIsFormOpen(!isFormOpen)}>
          {isFormOpen ? 'Batal' : '➕ Jadwalkan Ujian'}
        </Button>
      </div>

      {isFormOpen && (
        <Card className="border-primary border-2 bg-primary/5">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <h2 className="text-xl font-bold font-sans text-dark">Buat Jadwal Ujian Baru</h2>
            <div className="text-xs bg-white px-3 py-1.5 rounded-xl border border-dark/20 font-bold font-sans text-dark">
              🎯 Syarat Kelayakan: <span className="text-green-700">Minimal {TARGET_SESI_UJIAN} Sesi Latihan</span>
            </div>
          </div>
          {formError && <div className="mb-4 p-3 bg-accent/20 text-accent font-bold rounded-xl text-sm border border-accent">{formError}</div>}

          <form onSubmit={handleJadwalkan} className="flex flex-col gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Tanggal Ujian" type="date" value={formTglUjian} onChange={e => setFormTglUjian(e.target.value)} required />
              <Input label="Nama Penguji" placeholder="Sabeum..." value={formPenguji} onChange={e => setFormPenguji(e.target.value)} required />
            </div>

            <div>
              <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                <label className="font-bold text-dark font-sans text-sm block">
                  Pilih Peserta Ujian ({selectedSiswaIds.length} dipilih)
                </label>
                <button
                  type="button"
                  onClick={handleSelectEligibleStudents}
                  className="text-xs font-bold text-green-800 bg-green-100 hover:bg-green-200 border border-green-400 px-3 py-1 rounded-xl transition-colors"
                >
                  ⚡ Pilih Semua Siswa Memenuhi Syarat (≥ 12 Sesi)
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto border-2 border-dark/20 rounded-xl bg-white p-2 flex flex-col gap-1.5">
                {siswaList.map(siswa => {
                  const targetBelt = getNextBelt(siswa.sabuk_saat_ini)
                  const isMaxBelt = siswa.sabuk_saat_ini === targetBelt
                  const countHadir = siswaHadirMap[siswa.id] || 0
                  const isEligible = countHadir >= TARGET_SESI_UJIAN

                  return (
                    <label key={siswa.id} className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-colors border ${selectedSiswaIds.includes(siswa.id) ? 'bg-primary/10 border-primary' : 'hover:bg-background border-dark/10'}`}>
                      <input
                        type="checkbox"
                        className="w-5 h-5 accent-primary border-2 border-dark shrink-0"
                        checked={selectedSiswaIds.includes(siswa.id)}
                        onChange={() => toggleSiswaSelection(siswa.id)}
                        disabled={isMaxBelt}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold font-sans text-dark">{siswa.nama}</span>
                          {siswa.no_reg_sertifikat && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                              🪪 {siswa.no_reg_sertifikat}
                            </span>
                          )}
                          {isEligible ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-100 text-green-800 border border-green-300">
                              🟢 Siap Ujian ({countHadir}/{TARGET_SESI_UJIAN} Sesi)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-yellow-100 text-yellow-800 border border-yellow-300">
                              🟡 Belum Memenuhi ({countHadir}/{TARGET_SESI_UJIAN} Sesi)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-dark/60 font-sans mt-0.5">
                          {isMaxBelt ? (
                            <span className="text-accent font-bold">Sudah sabuk tertinggi ({siswa.sabuk_saat_ini})</span>
                          ) : (
                            <span>Target Kenaikan: {siswa.sabuk_saat_ini} → <strong className="text-dark">{targetBelt}</strong></span>
                          )}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={formLoading || selectedSiswaIds.length === 0}>
                {formLoading ? 'Menyimpan...' : '💾 Simpan Jadwal'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Menunggu Evaluasi */}
      <Card>
        <h2 className="font-bold font-sans text-dark mb-4 text-lg border-b-2 border-dark pb-2">⏳ Menunggu Hasil Ujian</h2>

        {loading ? <p className="py-4 text-center text-dark/50 font-sans">Memuat data...</p> :
         pendingUjian.length === 0 ? <p className="py-4 text-center text-dark/50 font-sans">Tidak ada ujian yang menunggu hasil.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans text-sm">
              <thead className="bg-dark text-white">
                <tr>
                  <th className="p-3 font-bold">Tanggal</th>
                  <th className="p-3 font-bold">Siswa</th>
                  <th className="p-3 font-bold">Ujian Sabuk</th>
                  <th className="p-3 font-bold">Penguji</th>
                  <th className="p-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pendingUjian.map(u => (
                  <tr key={u.id} className="border-b border-dark/10 hover:bg-background">
                    <td className="p-3">{new Date(u.tgl_ujian).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year:'numeric'})}</td>
                    <td className="p-3 font-bold text-dark">{u.siswa?.nama}</td>
                    <td className="p-3">
                      {u.sabuk_asal} → <span className="font-bold">{u.sabuk_tujuan}</span>
                    </td>
                    <td className="p-3 text-dark/70">{u.penguji}</td>
                    <td className="p-3 text-right">
                      <div className="flex gap-2 justify-end">
                        <Button variant="secondary" onClick={() => openEval(u)}>📝 Input Hasil</Button>
                        <button
                          onClick={() => handleDelete(u.id)}
                          className="text-white bg-accent hover:bg-red-700 px-3 py-1.5 rounded-lg font-bold text-xs border border-dark transition-colors"
                        >
                          🗑️ Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Riwayat Ujian (Selesai) */}
      <Card>
        <h2 className="font-bold font-sans text-dark mb-4 text-lg border-b-2 border-dark pb-2">✅ Riwayat Ujian (Selesai)</h2>

        {loading ? <p className="py-4 text-center text-dark/50 font-sans">Memuat data...</p> :
         completedUjian.length === 0 ? <p className="py-4 text-center text-dark/50 font-sans">Belum ada riwayat ujian.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans text-sm">
              <thead className="bg-background border-b-2 border-dark">
                <tr>
                  <th className="p-3 font-bold text-dark">Tanggal</th>
                  <th className="p-3 font-bold text-dark">Siswa</th>
                  <th className="p-3 font-bold text-dark">Ujian Sabuk</th>
                  <th className="p-3 font-bold text-dark">No. Reg Sertifikat</th>
                  <th className="p-3 font-bold text-dark">Hasil</th>
                  <th className="p-3 font-bold text-dark">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {completedUjian.map(u => (
                  <tr key={u.id} className="border-b border-dark/10">
                    <td className="p-3">{new Date(u.tgl_ujian).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year:'numeric'})}</td>
                    <td className="p-3 font-bold text-dark">{u.siswa?.nama}</td>
                    <td className="p-3">{u.sabuk_asal} → <span className="font-bold">{u.sabuk_tujuan}</span></td>
                    <td className="p-3">
                      {u.no_reg_sertifikat ? (
                        <span className="px-2 py-1 rounded-lg text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300 font-mono">
                          {u.no_reg_sertifikat}
                        </span>
                      ) : (
                        <span className="text-dark/30 text-xs italic">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      {u.hasil === 'lulus' ? (
                        <Badge color="primary">Lulus</Badge>
                      ) : (
                        <Badge color="accent">Tidak Lulus</Badge>
                      )}
                    </td>
                    <td className="p-3 text-dark/70 italic text-xs">{u.catatan || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Modal Input Hasil */}
      {evalUjianId && evalUjianData && (
        <div className="fixed inset-0 bg-dark/50 flex items-center justify-center p-4 z-50">
          <Card className="max-w-md w-full flex flex-col gap-4">
            <h3 className="font-bold font-sans text-xl text-dark">Input Hasil Ujian</h3>

            {/* Info Ujian */}
            <div className="bg-background rounded-xl p-3 border border-dark/10 text-sm font-sans text-dark/70">
              <span className="font-bold text-dark">{evalUjianData.siswa?.nama}</span>
              {' — '}
              {evalUjianData.sabuk_asal} → <span className="font-bold text-dark">{evalUjianData.sabuk_tujuan}</span>
            </div>

            {/* No. Registrasi Sertifikat */}
            <div className="flex flex-col gap-1.5">
              <label className="font-bold text-dark font-sans text-sm flex items-center gap-2">
                🪪 No. Registrasi Sertifikat
                {isRegLocked && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-100 text-green-800 border border-green-400">
                    ✅ Tersimpan Permanen
                  </span>
                )}
              </label>
              {isRegLocked ? (
                <div className="w-full px-4 py-2.5 rounded-xl border-2 border-green-400 bg-green-50 font-mono font-bold text-green-900 text-sm flex items-center gap-2">
                  <span className="flex-1">{evalNoReg}</span>
                  <span className="text-xs text-green-600">🔒 Terkunci</span>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    className="w-full px-4 py-2.5 rounded-xl border-2 border-dark bg-white font-sans text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="Contoh: PBTI-2026-0001 atau kosongkan jika belum ada"
                    value={evalNoReg}
                    onChange={e => setEvalNoReg(e.target.value)}
                  />
                  {evalUjianData.sabuk_asal === 'Putih' && (
                    <p className="text-xs text-primary font-bold font-sans">
                      ⭐ Ini kenaikan pertama. No. registrasi yang diisi di sini akan tersimpan permanen untuk siswa ini.
                    </p>
                  )}
                  {evalUjianData.sabuk_asal !== 'Putih' && (
                    <p className="text-xs text-dark/50 font-sans">
                      Nomor registrasi otomatis diambil dari kenaikan pertama (Putih → Kuning). Isi jika belum pernah diinput.
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Hasil */}
            <div className="flex flex-col gap-2">
              <label className="font-bold text-dark font-sans text-sm">Hasil Keputusan</label>
              <div className="flex gap-2">
                <button
                  onClick={() => setEvalHasil('lulus')}
                  className={`flex-1 py-3 rounded-xl border-2 font-bold font-sans transition-all ${evalHasil === 'lulus' ? 'bg-primary border-dark shadow-brutal' : 'bg-white border-dark/30 hover:border-dark'}`}
                >✅ Lulus</button>
                <button
                  onClick={() => setEvalHasil('tidak_lulus')}
                  className={`flex-1 py-3 rounded-xl border-2 font-bold font-sans transition-all ${evalHasil === 'tidak_lulus' ? 'bg-accent border-dark shadow-brutal text-white' : 'bg-white border-dark/30 hover:border-dark'}`}
                >❌ Tidak Lulus</button>
              </div>
            </div>

            <Input
              label="Catatan Penguji (Opsional)"
              placeholder="Perbaiki kuda-kuda..."
              value={evalCatatan}
              onChange={e => setEvalCatatan(e.target.value)}
            />

            <div className="flex justify-end gap-3 mt-2 pt-4 border-t-2 border-dark/10">
              <Button variant="secondary" onClick={() => { setEvalUjianId(null); setEvalUjianData(null) }}>Batal</Button>
              <Button variant="primary" onClick={submitEval} disabled={!evalHasil || formLoading}>
                {formLoading ? 'Menyimpan...' : 'Simpan Hasil'}
              </Button>
            </div>

            {evalHasil === 'lulus' && (
              <p className="text-xs font-bold text-primary font-sans text-center">
                *Sabuk siswa akan otomatis diperbarui ke {evalUjianData.sabuk_tujuan}.
              </p>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
