export function formatRupiah(n: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

export function formatTanggal(s: string): string {
  return new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export interface JakartaDateParts {
  year: number
  month: number
  day: number
  isoDate: string // YYYY-MM-DD in Asia/Jakarta
  startOfMonth: string // YYYY-MM-01
  endOfMonth: string // YYYY-MM-DD
}

/**
 * Returns date components in Asia/Jakarta (WIB) regardless of server/browser timezone.
 */
export function getJakartaDateParts(date: Date = new Date()): JakartaDateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const isoDate = formatter.format(date) // e.g. "2026-12-02"
  const [yStr, mStr, dStr] = isoDate.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const day = Number(dStr)
  const lastDay = new Date(year, month, 0).getDate()

  return {
    year,
    month,
    day,
    isoDate,
    startOfMonth: `${yStr}-${mStr}-01`,
    endOfMonth: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  }
}
