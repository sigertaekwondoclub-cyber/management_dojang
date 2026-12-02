/**
 * Smart UX pure helper functions for Siger TKD Manager.
 */

export function normalizePhone(phone?: string | null): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return '62' + digits.slice(1)
  if (digits.startsWith('8')) return '62' + digits
  return digits
}

export function recommendMerchantSize(
  beratBadan?: number | null,
  tglLahir?: string | null,
  varianList: { id: string; ukuran: string; stok: number }[] = []
): { label: string; matchedVarianId?: string } | null {
  if (!beratBadan && !tglLahir) return null

  let age = 0
  if (tglLahir) {
    const birth = new Date(tglLahir)
    if (!isNaN(birth.getTime())) {
      const now = new Date()
      age = now.getFullYear() - birth.getFullYear()
    }
  }

  // Determine canonical dobok cm size & apparel size from weight (primary) or age (fallback)
  let dobokSize = '150'
  let apparelSize = 'M'

  if (beratBadan && beratBadan > 0) {
    if (beratBadan < 20) { dobokSize = '110'; apparelSize = 'XS' }
    else if (beratBadan < 26) { dobokSize = '120'; apparelSize = 'XS' }
    else if (beratBadan < 33) { dobokSize = '130'; apparelSize = 'S' }
    else if (beratBadan < 42) { dobokSize = '140'; apparelSize = 'S' }
    else if (beratBadan < 52) { dobokSize = '150'; apparelSize = 'M' }
    else if (beratBadan < 64) { dobokSize = '160'; apparelSize = 'L' }
    else if (beratBadan < 76) { dobokSize = '170'; apparelSize = 'XL' }
    else { dobokSize = '180'; apparelSize = 'XXL' }
  } else if (age > 0) {
    if (age <= 6) { dobokSize = '110'; apparelSize = 'XS' }
    else if (age <= 8) { dobokSize = '120'; apparelSize = 'XS' }
    else if (age <= 10) { dobokSize = '130'; apparelSize = 'S' }
    else if (age <= 12) { dobokSize = '140'; apparelSize = 'S' }
    else if (age <= 15) { dobokSize = '150'; apparelSize = 'M' }
    else if (age <= 18) { dobokSize = '160'; apparelSize = 'L' }
    else { dobokSize = '170'; apparelSize = 'XL' }
  }

  // Try matching against available in-stock variants
  const inStock = varianList.filter(v => (v.stok || 0) > 0)
  const matched =
    inStock.find(v => v.ukuran.toUpperCase().includes(dobokSize)) ||
    inStock.find(v => v.ukuran.toUpperCase() === apparelSize) ||
    inStock.find(v => v.ukuran.toUpperCase().includes(apparelSize))

  return {
    label: matched ? matched.ukuran : `${dobokSize} / ${apparelSize}`,
    matchedVarianId: matched?.id,
  }
}

export interface RaportScoresInput {
  skor_str: number
  skor_agi: number
  skor_flx: number
  skor_sta: number
  skor_tec: number
  skor_dis: number
}

const ASPECT_LABELS: Record<keyof RaportScoresInput, string> = {
  skor_str: 'Power & Strength (STR)',
  skor_agi: 'Kecepatan & Agility (AGI)',
  skor_flx: 'Kelenturan (FLX)',
  skor_sta: 'Stamina & Daya Tahan (STA)',
  skor_tec: 'Ketepatan Teknik (TEC)',
  skor_dis: 'Kedisiplinan (DIS)',
}

export function generateRaportFeedbackChips(scores: RaportScoresInput): string[] {
  const entries = (Object.keys(ASPECT_LABELS) as (keyof RaportScoresInput)[]).map(k => ({
    key: k,
    label: ASPECT_LABELS[k],
    val: Number(scores[k] || 0),
  }))

  const sortedDesc = [...entries].sort((a, b) => b.val - a.val)
  const sortedAsc = [...entries].sort((a, b) => a.val - b.val)
  const strongest = sortedDesc[0]
  const weakest = sortedAsc[0]
  const avg = entries.reduce((acc, e) => acc + e.val, 0) / entries.length

  const chips: string[] = []
  if (strongest) {
    chips.push(`Menonjol di ${strongest.label} (${strongest.val}/100), pertahankan konsistensinya.`)
  }
  if (weakest && weakest.key !== strongest?.key) {
    chips.push(`Perlu latihan tambahan pada aspek ${weakest.label} agar lebih seimbang.`)
  }
  if (avg >= 80) {
    chips.push('Performa bulan ini sangat baik dan siap dipersiapkan untuk ujian/kejuaraan berikutnya.')
  } else if (avg >= 65) {
    chips.push('Perkembangan cukup stabil; tingkatkan intensitas drilling dan fokus saat sesi latihan.')
  } else {
    chips.push('Perlu pendampingan dasar lebih rutin dan kehadiran penuh di setiap sesi latihan.')
  }
  chips.push('Semangat berlatih terus! Jaga pola istirahat dan latihan mandiri di rumah.')

  return chips
}

export interface ParsedMutationRow {
  tgl: string
  keterangan: string
  nominal: number
  jenis: 'income' | 'expense'
}

export function parseBankMutationText(raw: string): ParsedMutationRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)

  const parsed: ParsedMutationRow[] = []
  for (const line of lines) {
    // Support comma, semicolon, or tab separated
    const parts = line.split(/[;\t,]/).map(p => p.trim().replace(/^"|"$/g, ''))
    if (parts.length < 2) continue

    // Find date-like token (YYYY-MM-DD or DD/MM/YYYY or DD-MM-YYYY)
    let tgl = ''
    let nominal = 0
    let jenis: 'income' | 'expense' = 'income'
    const descParts: string[] = []

    for (const part of parts) {
      if (!tgl && /^\d{4}-\d{2}-\d{2}$/.test(part)) {
        tgl = part
        continue
      }
      if (!tgl && /^\d{2}[/-]\d{2}[/-]\d{4}$/.test(part)) {
        const [d, m, y] = part.split(/[/-]/)
        tgl = `${y}-${m}-${d}`
        continue
      }

      const cleanedNum = part.replace(/Rp/gi, '').replace(/\./g, '').replace(/,/g, '').trim()
      if (/^-?\d+$/.test(cleanedNum) && Math.abs(Number(cleanedNum)) >= 1000) {
        const val = Number(cleanedNum)
        if (val < 0) {
          jenis = 'expense'
          nominal = Math.abs(val)
        } else {
          nominal = val
        }
        continue
      }

      if (/^(db|debet|debit|keluar|expense)$/i.test(part)) {
        jenis = 'expense'
        continue
      }
      if (/^(cr|kredit|credit|masuk|income)$/i.test(part)) {
        jenis = 'income'
        continue
      }
      descParts.push(part)
    }

    if (nominal > 0) {
      parsed.push({
        tgl: tgl || new Date().toISOString().split('T')[0],
        keterangan: descParts.join(' ').trim() || 'Mutasi Bank',
        nominal,
        jenis,
      })
    }
  }
  return parsed
}

export interface ReconcileCandidate {
  id: string
  tgl: string
  jenis: 'income' | 'expense'
  keterangan: string
  nominal: number
  is_reconciled?: boolean
}

export function autoMatchBankMutations(
  mutations: ParsedMutationRow[],
  systemItems: ReconcileCandidate[]
): { matchedIds: string[]; matchedCount: number; unmatchedMutations: ParsedMutationRow[] } {
  const usedIds = new Set<string>()
  const matchedIds: string[] = []
  const unmatchedMutations: ParsedMutationRow[] = []

  const unreconciled = systemItems.filter(s => !s.is_reconciled)

  for (const mut of mutations) {
    const mutTime = new Date(mut.tgl + 'T00:00:00').getTime()
    const mutWords = mut.keterangan.toLowerCase().split(/\s+/).filter(w => w.length >= 3)

    let bestCandidate: ReconcileCandidate | null = null
    let bestScore = -1

    for (const cand of unreconciled) {
      if (usedIds.has(cand.id)) continue
      if (cand.jenis !== mut.jenis) continue
      if (Math.round(cand.nominal) !== Math.round(mut.nominal)) continue

      const candTime = new Date(cand.tgl + 'T00:00:00').getTime()
      const diffDays = isNaN(mutTime) || isNaN(candTime)
        ? 0
        : Math.abs(mutTime - candTime) / (1000 * 60 * 60 * 24)

      if (diffDays > 5) continue

      let score = 10 - diffDays
      const candText = cand.keterangan.toLowerCase()
      for (const w of mutWords) {
        if (candText.includes(w)) score += 5
      }

      if (score > bestScore) {
        bestScore = score
        bestCandidate = cand
      }
    }

    if (bestCandidate) {
      usedIds.add(bestCandidate.id)
      matchedIds.push(bestCandidate.id)
    } else {
      unmatchedMutations.push(mut)
    }
  }

  return {
    matchedIds,
    matchedCount: matchedIds.length,
    unmatchedMutations,
  }
}

export function computeBeltReadiness(params: {
  hadirCount: number
  targetSesi?: number
  iuranLunas: boolean
  raportAvg?: number | null
}): {
  percent: number
  statusLabel: string
  checks: { label: string; ok: boolean; detail: string }[]
} {
  const targetSesi = params.targetSesi ?? 12
  const absensiOk = params.hadirCount >= targetSesi
  const raportOk = params.raportAvg === null || params.raportAvg === undefined ? true : params.raportAvg >= 70

  const absensiScore = Math.min(1, params.hadirCount / targetSesi) * 50
  const iuranScore = params.iuranLunas ? 30 : 0
  const raportScore = params.raportAvg ? Math.min(1, params.raportAvg / 80) * 20 : 10
  const percent = Math.round(absensiScore + iuranScore + raportScore)

  const checks = [
    {
      label: 'Kehadiran Latihan',
      ok: absensiOk,
      detail: `${params.hadirCount}/${targetSesi} sesi hadir`,
    },
    {
      label: 'Administrasi Iuran',
      ok: params.iuranLunas,
      detail: params.iuranLunas ? 'Lunas bulan ini' : 'Ada tagihan belum lunas',
    },
    {
      label: 'Evaluasi Teknik & Disiplin',
      ok: raportOk,
      detail: params.raportAvg ? `Rata-rata nilai ${Math.round(params.raportAvg)}/100` : 'Menunggu penilaian pelatih',
    },
  ]

  const statusLabel =
    percent >= 85 && params.iuranLunas
      ? 'Siap Ujian Sabuk'
      : percent >= 60
        ? 'Hampir Siap'
        : 'Perlu Persiapan'

  return { percent, statusLabel, checks }
}
