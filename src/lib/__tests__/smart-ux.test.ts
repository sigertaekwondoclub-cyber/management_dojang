import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizePhone,
  recommendMerchantSize,
  generateRaportFeedbackChips,
  parseBankMutationText,
  autoMatchBankMutations,
  computeBeltReadiness,
} from '../smart-ux'

test('normalizePhone normalizes Indonesian numbers to 628...', () => {
  assert.equal(normalizePhone('0812-3456-7890'), '6281234567890')
  assert.equal(normalizePhone('+62 812 3456 7890'), '6281234567890')
  assert.equal(normalizePhone('81234567890'), '6281234567890')
  assert.equal(normalizePhone(null), '')
})

test('recommendMerchantSize matches in-stock variant based on weight', () => {
  const varian = [
    { id: 'v1', ukuran: '130', stok: 0 },
    { id: 'v2', ukuran: '140', stok: 5 },
    { id: 'v3', ukuran: '150', stok: 3 },
  ]
  const rec = recommendMerchantSize(38, '2015-05-10', varian)
  assert.ok(rec)
  assert.equal(rec.label, '140')
  assert.equal(rec.matchedVarianId, 'v2')
})

test('generateRaportFeedbackChips highlights strongest and weakest aspects', () => {
  const chips = generateRaportFeedbackChips({
    skor_str: 85,
    skor_agi: 90,
    skor_flx: 78,
    skor_sta: 60,
    skor_tec: 80,
    skor_dis: 88,
  })
  assert.equal(chips.length, 4)
  assert.ok(chips[0].includes('Agility'))
  assert.ok(chips[1].includes('Stamina'))
})

test('parseBankMutationText and autoMatchBankMutations match unreconciled items', () => {
  const raw = `
    2026-12-01, Iuran Budi Santoso, 150000
    2026-12-02; Beli Target Pad; -250000
  `
  const parsed = parseBankMutationText(raw)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].jenis, 'income')
  assert.equal(parsed[1].jenis, 'expense')

  const systemItems = [
    { id: 'iuran_1', tgl: '2026-12-01', jenis: 'income' as const, keterangan: 'Iuran Budi Santoso', nominal: 150000, is_reconciled: false },
    { id: 'kas_2', tgl: '2026-12-03', jenis: 'expense' as const, keterangan: 'Beli Target Pad', nominal: 250000, is_reconciled: false },
    { id: 'kas_3', tgl: '2026-12-01', jenis: 'income' as const, keterangan: 'Lainnya', nominal: 50000, is_reconciled: true },
  ]

  const result = autoMatchBankMutations(parsed, systemItems)
  assert.equal(result.matchedCount, 2)
  assert.deepEqual(result.matchedIds, ['iuran_1', 'kas_2'])
})

test('computeBeltReadiness computes percentage and readiness status', () => {
  const ready = computeBeltReadiness({ hadirCount: 8, targetSesi: 8, iuranLunas: true, raportAvg: 82 })
  assert.equal(ready.percent, 100)
  assert.equal(ready.statusLabel, 'Siap Ujian Sabuk')

  const notReady = computeBeltReadiness({ hadirCount: 2, targetSesi: 8, iuranLunas: false, raportAvg: 65 })
  assert.ok(notReady.percent < 60)
  assert.equal(notReady.statusLabel, 'Perlu Persiapan')
})
