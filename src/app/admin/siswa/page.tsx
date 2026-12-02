'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
const supabase = createClient()
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { sanitizeFokusPrestasi } from '@/lib/absensi'
import type { Siswa } from '@/lib/types'

const SABUK_OPTIONS = ['Putih', 'Kuning', 'Kuning Strip', 'Hijau', 'Hijau Strip', 'Biru', 'Biru Strip', 'Merah', 'Merah Strip 1', 'Merah Strip 2', 'Hitam']

export default function SiswaAdminPage() {
  const [siswaList, setSiswaList] = useState<Siswa[]>([])
  const [programList, setProgramList] = useState<{id: string, nama_program: string, biaya_bulanan: number}[]>([])
  const [loading, setLoading] = useState(true)
  const { toast, confirm } = useFeedback()

  // Search & Filter (sinkron dengan URL ?q=...)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterSabuk, setFilterSabuk] = useState('Semua')
  const [filterStatus, setFilterStatus] = useState<'semua' | 'aktif' | 'nonaktif'>('semua')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const q = params.get('q')
    const s = params.get('sabuk')
    const st = params.get('status')
    if (q) setSearchQuery(q)
    if (s) setFilterSabuk(s)
    if (st === 'aktif' || st === 'nonaktif' || st === 'semua') setFilterStatus(st)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams()
    if (searchQuery.trim()) params.set('q', searchQuery.trim())
    if (filterSabuk !== 'Semua') params.set('sabuk', filterSabuk)
    if (filterStatus !== 'semua') params.set('status', filterStatus)
    const qs = params.toString()
    const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname
    window.history.replaceState(null, '', newUrl)
  }, [searchQuery, filterSabuk, filterStatus])

  const filteredSiswa = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return siswaList.filter(s => {
      if (q && !s.nama.toLowerCase().includes(q) && !(s.no_hp_ortu || '').includes(q) && !(s.no_reg_sertifikat || '').toLowerCase().includes(q)) {
        return false
      }
      if (filterSabuk !== 'Semua' && s.sabuk_saat_ini !== filterSabuk) return false
      if (filterStatus === 'aktif' && !s.status_aktif) return false
      if (filterStatus === 'nonaktif' && s.status_aktif) return false
      return true
    })
  }, [siswaList, searchQuery, filterSabuk, filterStatus])

  // Form State
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    nama: '',
    tgl_lahir: '',
    sabuk_saat_ini: 'Putih',
    tgl_gabung: new Date().toISOString().split('T')[0],
    no_hp_ortu: '',
    status_aktif: true,
    program_kelas_id: '',
    fokus_prestasi: '' as 'pomsae' | 'kyurugi' | '',
    no_reg_sertifikat: ''
  })
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    
    // Fetch Siswa
    const { data: sData } = await supabase
      .from('siswa')
      .select('*, program_kelas(nama_program, biaya_bulanan)')
      .order('nama', { ascending: true })
    
    if (sData) setSiswaList(sData as Siswa[])

    // Fetch Program Kelas
    const { data: pData } = await supabase
      .from('program_kelas')
      .select('id, nama_program, biaya_bulanan')
      .eq('status_aktif', true)
    
    if (pData) setProgramList(pData)

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const openAddForm = () => {
    setEditingId(null)
    setFormData({
      nama: '',
      tgl_lahir: '',
      sabuk_saat_ini: 'Putih',
      tgl_gabung: new Date().toISOString().split('T')[0],
      no_hp_ortu: '',
      status_aktif: true,
      program_kelas_id: programList[0]?.id || '',
      fokus_prestasi: '',
      no_reg_sertifikat: ''
    })
    setIsFormOpen(true)
    setFormError(null)
    setFormSuccess(null)
  }

  const openEditForm = (siswa: Siswa) => {
    setEditingId(siswa.id)
    const prog = programList.find(p => p.id === siswa.program_kelas_id)
    const sanitizedFokus = sanitizeFokusPrestasi(prog?.nama_program, siswa.fokus_prestasi)
    setFormData({
      nama: siswa.nama,
      tgl_lahir: siswa.tgl_lahir,
      sabuk_saat_ini: siswa.sabuk_saat_ini,
      tgl_gabung: siswa.tgl_gabung,
      no_hp_ortu: siswa.no_hp_ortu,
      status_aktif: siswa.status_aktif,
      program_kelas_id: siswa.program_kelas_id || '',
      fokus_prestasi: sanitizedFokus || '',
      no_reg_sertifikat: siswa.no_reg_sertifikat || ''
    })
    setIsFormOpen(true)
    setFormError(null)
    setFormSuccess(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormLoading(true)
    setFormError(null)
    setFormSuccess(null)

    const selectedProgram = programList.find(p => p.id === formData.program_kelas_id)
    const sanitizedFokus = sanitizeFokusPrestasi(selectedProgram?.nama_program, formData.fokus_prestasi)

    const payload = {
      nama: formData.nama,
      tgl_lahir: formData.tgl_lahir,
      sabuk_saat_ini: formData.sabuk_saat_ini,
      tgl_gabung: formData.tgl_gabung,
      no_hp_ortu: formData.no_hp_ortu,
      status_aktif: formData.status_aktif,
      program_kelas_id: formData.program_kelas_id || null,
      fokus_prestasi: sanitizedFokus,
      no_reg_sertifikat: formData.no_reg_sertifikat.trim() || null
    }

    let error;

    if (editingId) {
      const { error: updateError } = await supabase
        .from('siswa')
        .update(payload)
        .eq('id', editingId)
      error = updateError

      if (!error) {
        if (!payload.status_aktif) {
          // Jika siswa dinonaktifkan: batalkan/hapus tagihan iuran yang belum bayar
          await supabase
            .from('iuran')
            .delete()
            .eq('siswa_id', editingId)
            .in('status_bayar', ['belum_bayar', 'ditolak'])
        } else if (payload.program_kelas_id) {
          // Jika siswa aktif dan program kelas diperbarui: sesuaikan tarif tagihan belum bayar
          const prog = programList.find(p => p.id === payload.program_kelas_id)
          if (prog && typeof prog.biaya_bulanan === 'number') {
            await supabase
              .from('iuran')
              .update({ nominal: prog.biaya_bulanan })
              .eq('siswa_id', editingId)
              .in('status_bayar', ['belum_bayar', 'ditolak'])
          }
        }
      }
    } else {
      const { data: newSiswa, error: insertError } = await supabase
        .from('siswa')
        .insert([payload])
        .select()
        .single()
      error = insertError

      if (!error && newSiswa && payload.status_aktif && payload.program_kelas_id) {
        const now = new Date()
        const prog = programList.find(p => p.id === payload.program_kelas_id)
        const nominal = prog?.biaya_bulanan || 100000

        await supabase.from('iuran').insert({
          siswa_id: newSiswa.id,
          bulan: now.getMonth() + 1,
          tahun: now.getFullYear(),
          nominal: nominal,
          status_bayar: 'belum_bayar'
        })
      }
    }

    if (error) {
      setFormError('Gagal menyimpan data: ' + error.message)
    } else {
      let successText = editingId ? 'Data siswa berhasil diperbarui!' : 'Siswa baru berhasil ditambahkan!'
      if (editingId && !payload.status_aktif) {
        successText = 'Data siswa diperbarui (Status: Nonaktif). Tagihan bulanan belum bayar otomatis dibatalkan.'
      } else if (editingId && payload.status_aktif) {
        successText = 'Data siswa diperbarui (Status: Aktif). Tagihan bulanan dan kelas telah disinkronkan.'
      }
      setFormSuccess(successText)
      await fetchData()
      setTimeout(() => {
        setIsFormOpen(false)
      }, 1500)
    }
    setFormLoading(false)
  }

  const handleDelete = async (id: string, nama: string) => {
    const ok = await confirm({
      title: 'Hapus Data Siswa',
      message: `Apakah Anda yakin ingin menghapus data siswa ${nama}? Data terkait seperti iuran dan riwayat ujian juga akan ikut terhapus.`,
      confirmLabel: 'Hapus',
      variant: 'accent',
    })
    if (!ok) return

    const { error } = await supabase.from('siswa').delete().eq('id', id)
    if (error) {
      toast('Gagal menghapus data: ' + error.message, 'error')
    } else {
      toast(`Data siswa ${nama} berhasil dihapus.`, 'success')
      await fetchData()
    }
  }

  const handleExportCSV = () => {
    const headers = ['Nama', 'Tanggal Lahir', 'Sabuk Saat Ini', 'Tanggal Gabung', 'No HP Ortu', 'Status Aktif', 'Program Kelas', 'Fokus Prestasi'];
    const rows = siswaList.map(s => [
      s.nama,
      s.tgl_lahir,
      s.sabuk_saat_ini,
      s.tgl_gabung,
      s.no_hp_ortu,
      s.status_aktif ? 'Aktif' : 'Nonaktif',
      s.program_kelas?.nama_program || '',
      s.fokus_prestasi || ''
    ]);
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `data_siswa_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const lines = text.split('\n').map(l => l.trim()).filter(l => l);
        if (lines.length <= 1) return alert('File CSV kosong atau tidak valid!');

        // parse simple csv
        const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim().toLowerCase());
        const importedSiswa: any[] = [];

        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/^"|"$/g, '').trim());
          if (cols.length < headers.length) continue;

          const sObj: any = {};
          headers.forEach((h, idx) => {
            sObj[h] = cols[idx];
          });
          importedSiswa.push(sObj);
        }

        // Simpan ke Supabase
        const payload = importedSiswa.map(s => ({
          nama: s['nama'] || '',
          tgl_lahir: s['tanggal lahir'] || new Date().toISOString().split('T')[0],
          sabuk_saat_ini: s['sabuk saat ini'] || 'Putih',
          tgl_gabung: s['tanggal gabung'] || new Date().toISOString().split('T')[0],
          no_hp_ortu: s['no hp ortu'] || '',
          status_aktif: s['status aktif']?.toLowerCase() === 'aktif',
          fokus_prestasi: s['fokus prestasi'] || null,
        }));

        const { error } = await supabase.from('siswa').insert(payload);
        if (error) throw error;

        alert(`Berhasil mengimpor ${payload.length} siswa!`);
        fetchData();
      } catch (err: any) {
        alert('Gagal mengimpor: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col gap-6 max-w-6xl mx-auto">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold font-sans text-dark">Data Siswa</h1>
          <p className="text-dark/60 font-sans mt-1">Kelola data master anggota Taekwondo</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <label className="bg-secondary border-2 border-dark rounded-xl px-4 py-2.5 font-bold font-sans text-sm cursor-pointer shadow-brutal hover:translate-x-[-2px] hover:translate-y-[-2px] hover:shadow-brutal-lg transition-all text-dark">
            📥 Import CSV
            <input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
          </label>
          <Button variant="secondary" onClick={handleExportCSV}>📤 Export CSV</Button>
          <Button variant="primary" onClick={openAddForm}>➕ Tambah Siswa Manual</Button>
        </div>
      </div>
      
      {isFormOpen && (
        <Card className="border-secondary border-2 bg-secondary/5">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold font-sans text-dark">
              {editingId ? 'Edit Data Siswa' : 'Tambah Siswa Manual'}
            </h2>
            <button onClick={() => setIsFormOpen(false)} className="text-dark hover:text-accent font-bold text-lg">✕</button>
          </div>
          
          {formError && <div className="mb-4 p-3 bg-accent/20 text-accent font-bold rounded-xl text-sm border border-accent">{formError}</div>}
          {formSuccess && <div className="mb-4 p-3 bg-primary/20 text-dark font-bold rounded-xl text-sm border border-primary">{formSuccess}</div>}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Nama Lengkap" value={formData.nama} onChange={e => setFormData({...formData, nama: e.target.value})} required />
              <Input label="Tanggal Lahir" type="date" value={formData.tgl_lahir} onChange={e => setFormData({...formData, tgl_lahir: e.target.value})} required />
              
              <div className="flex flex-col gap-2">
                <label className="font-bold text-dark font-sans text-sm">Program Kelas</label>
                <select 
                  className="border-2 border-dark rounded-xl px-4 py-2.5 bg-white text-dark font-sans focus:ring-2 focus:ring-secondary outline-none"
                  value={formData.program_kelas_id}
                  onChange={e => {
                    const newProgId = e.target.value
                    const prog = programList.find(p => p.id === newProgId)
                    const isPrestasi = prog?.nama_program.toLowerCase().includes('prestasi')
                    setFormData({
                      ...formData,
                      program_kelas_id: newProgId,
                      fokus_prestasi: isPrestasi ? formData.fokus_prestasi : ''
                    })
                  }}
                  required
                >
                  <option value="">-- Pilih Program --</option>
                  {programList.map(p => <option key={p.id} value={p.id}>{p.nama_program}</option>)}
                </select>
              </div>

              {(() => {
                const selectedProgram = programList.find(p => p.id === formData.program_kelas_id);
                if (selectedProgram && selectedProgram.nama_program.toLowerCase().includes('prestasi')) {
                  return (
                    <div className="flex flex-col gap-2">
                      <label className="font-bold text-dark font-sans text-sm">Fokus Prestasi</label>
                      <select 
                        className="border-2 border-dark rounded-xl px-4 py-2.5 bg-white text-dark font-sans focus:ring-2 focus:ring-secondary outline-none"
                        value={formData.fokus_prestasi}
                        onChange={e => setFormData({...formData, fokus_prestasi: e.target.value as any})}
                        required
                      >
                        <option value="">-- Pilih Fokus --</option>
                        <option value="pomsae">Poomsae</option>
                        <option value="kyurugi">Kyorugi</option>
                      </select>
                    </div>
                  )
                }
                return null;
              })()}

              <div className="flex flex-col gap-2">
                <label className="font-bold text-dark font-sans text-sm">Sabuk Saat Ini</label>
                <select 
                  className="border-2 border-dark rounded-xl px-4 py-2.5 bg-white text-dark font-sans focus:ring-2 focus:ring-secondary outline-none"
                  value={formData.sabuk_saat_ini}
                  onChange={e => setFormData({...formData, sabuk_saat_ini: e.target.value})}
                >
                  {SABUK_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <Input label="Tanggal Gabung" type="date" value={formData.tgl_gabung} onChange={e => setFormData({...formData, tgl_gabung: e.target.value})} required />
              <Input label="No HP Orang Tua" type="tel" value={formData.no_hp_ortu} onChange={e => setFormData({...formData, no_hp_ortu: e.target.value})} required />
              
              <div className="md:col-span-2">
                <Input 
                  label="No. Registrasi Sertifikat (Opsional / Permanen)" 
                  placeholder="Contoh: PBTI-2026-0001 (otomatis terisi saat ujian kenaikan sabuk)" 
                  value={formData.no_reg_sertifikat} 
                  onChange={e => setFormData({...formData, no_reg_sertifikat: e.target.value})} 
                />
                <p className="text-xs text-dark/50 font-sans mt-1">
                  *Nomor ini umumnya diisi otomatis saat ujian kenaikan Putih ke Kuning. Isi manual jika siswa sudah punya sertifikat sebelumnya.
                </p>
              </div>
              
              <div className="flex flex-col gap-2 justify-center mt-2 md:col-span-2">
                <label className="flex items-center gap-3 cursor-pointer p-4 border-2 border-dark/20 rounded-xl bg-white hover:bg-background transition-colors w-max">
                  <input 
                    type="checkbox" 
                    className="w-5 h-5 border-2 border-dark rounded accent-secondary"
                    checked={formData.status_aktif}
                    onChange={e => setFormData({...formData, status_aktif: e.target.checked})}
                  />
                  <span className="font-bold font-sans text-dark">Status Aktif (Ditagih iuran bulan berjalan)</span>
                </label>
              </div>
            </div>
            
            <div className="flex justify-end gap-3 mt-4">
              <Button type="button" variant="secondary" onClick={() => setIsFormOpen(false)}>Batal</Button>
              <Button type="submit" variant="primary" disabled={formLoading} className="bg-secondary hover:bg-secondary/80">
                {formLoading ? 'Menyimpan...' : '💾 Simpan Data'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Search & Filter Bar */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="🔍 Cari nama siswa, no HP ortu, atau no reg..."
          className="flex-1 border-2 border-dark rounded-xl px-3 py-2 text-sm font-sans bg-white text-dark focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <select
          value={filterSabuk}
          onChange={e => setFilterSabuk(e.target.value)}
          className="border-2 border-dark rounded-xl px-3 py-2 text-sm font-sans bg-white text-dark"
        >
          <option value="Semua">Semua Sabuk</option>
          {SABUK_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value as 'semua' | 'aktif' | 'nonaktif')}
          className="border-2 border-dark rounded-xl px-3 py-2 text-sm font-sans bg-white text-dark"
        >
          <option value="semua">Semua Status</option>
          <option value="aktif">Aktif</option>
          <option value="nonaktif">Nonaktif</option>
        </select>
        {(searchQuery || filterSabuk !== 'Semua' || filterStatus !== 'semua') && (
          <button
            type="button"
            onClick={() => { setSearchQuery(''); setFilterSabuk('Semua'); setFilterStatus('semua') }}
            className="text-xs font-bold text-accent underline px-2"
          >
            Reset
          </button>
        )}
      </Card>

      <Card className="overflow-x-auto p-0">
        {loading ? (
          <p className="p-8 text-center text-dark/50 font-sans">Memuat data...</p>
        ) : (
          <table className="w-full text-left font-sans text-sm">
            <thead className="bg-dark text-white">
              <tr>
                <th className="p-4 font-bold">Nama</th>
                <th className="p-4 font-bold">Program</th>
                <th className="p-4 font-bold">Sabuk</th>
                <th className="p-4 font-bold">No. Reg</th>
                <th className="p-4 font-bold">No HP Ortu</th>
                <th className="p-4 font-bold">Umur</th>
                <th className="p-4 font-bold text-center">Status</th>
                <th className="p-4 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredSiswa.map((item, i) => {
                const umur = new Date().getFullYear() - new Date(item.tgl_lahir).getFullYear()
                return (
                  <tr key={item.id} className="border-b border-dark/10 hover:bg-background transition-colors">
                    <td className="p-4 font-bold text-dark">{item.nama}</td>
                    <td className="p-4 text-dark/70">
                      {item.program_kelas?.nama_program || '-'}
                      {item.fokus_prestasi && <div className="text-xs font-bold text-primary mt-1">{item.fokus_prestasi === 'pomsae' ? '🥋 Poomsae' : '🥊 Kyorugi'}</div>}
                    </td>
                    <td className="p-4">{item.sabuk_saat_ini}</td>
                    <td className="p-4">
                      {item.no_reg_sertifikat ? (
                        <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300 font-mono">
                          {item.no_reg_sertifikat}
                        </span>
                      ) : (
                        <span className="text-dark/30 text-xs italic">—</span>
                      )}
                    </td>
                    <td className="p-4">{item.no_hp_ortu}</td>
                    <td className="p-4">{umur} thn</td>
                    <td className="p-4 text-center">
                      {item.status_aktif ? (
                        <Badge color="primary">Aktif</Badge>
                      ) : (
                        <Badge color="accent">Nonaktif</Badge>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex gap-2 justify-end">
                        <button 
                          onClick={() => openEditForm(item)}
                          className="text-dark bg-secondary hover:bg-dark hover:text-white px-3 py-1.5 rounded-lg font-bold text-xs border border-dark transition-colors"
                        >
                          ✏️ Edit
                        </button>
                        <button 
                          onClick={() => handleDelete(item.id, item.nama)}
                          className="text-white bg-accent hover:bg-red-700 px-3 py-1.5 rounded-lg font-bold text-xs border border-dark transition-colors"
                        >
                          🗑️ Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {siswaList.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-dark/50">Belum ada data siswa.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
