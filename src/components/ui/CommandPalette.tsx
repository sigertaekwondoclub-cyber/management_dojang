'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

interface MenuItem {
  label: string
  path: string
}

interface QuickEntity {
  id: string
  nama: string
  sub: string
  path: string
  kind: 'siswa' | 'pelatih'
}

const supabase = createClient()

export function CommandPalette({ menu }: { menu: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [entities, setEntities] = useState<QuickEntity[]>([])
  const [loadingEntities, setLoadingEntities] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(prev => !prev)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    const onOpenEvent = () => setOpen(true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('open-command-palette', onOpenEvent)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('open-command-palette', onOpenEvent)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (q.length < 2) {
      setEntities([])
      return
    }

    const timer = setTimeout(async () => {
      setLoadingEntities(true)
      const [siswaRes, pelatihRes] = await Promise.all([
        supabase
          .from('siswa')
          .select('id, nama, sabuk_saat_ini, status_aktif')
          .ilike('nama', `%${q}%`)
          .limit(5),
        supabase
          .from('pelatih')
          .select('id, nama, sabuk, status_aktif')
          .ilike('nama', `%${q}%`)
          .limit(3),
      ])

      const list: QuickEntity[] = []
      for (const s of siswaRes.data || []) {
        list.push({
          id: `siswa-${s.id}`,
          nama: s.nama,
          sub: `Siswa · Sabuk ${s.sabuk_saat_ini}${s.status_aktif ? '' : ' (Nonaktif)'}`,
          path: `/admin/siswa?q=${encodeURIComponent(s.nama)}`,
          kind: 'siswa',
        })
      }
      for (const p of pelatihRes.data || []) {
        list.push({
          id: `pelatih-${p.id}`,
          nama: p.nama,
          sub: `Pelatih · Sabuk ${p.sabuk}`,
          path: `/admin/pelatih`,
          kind: 'pelatih',
        })
      }
      setEntities(list)
      setLoadingEntities(false)
    }, 200)

    return () => clearTimeout(timer)
  }, [query, open])

  const filteredMenus = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return menu.slice(0, 6)
    return menu.filter(m => m.label.toLowerCase().includes(q) || m.path.toLowerCase().includes(q))
  }, [menu, query])

  const combinedItems = useMemo(() => {
    const items: { id: string; title: string; subtitle: string; path: string }[] = []
    for (const e of entities) {
      items.push({
        id: e.id,
        title: `${e.kind === 'siswa' ? '🥋' : '🏅'} ${e.nama}`,
        subtitle: e.sub,
        path: e.path,
      })
    }
    for (const m of filteredMenus) {
      items.push({
        id: `menu-${m.path}`,
        title: m.label,
        subtitle: `Halaman ${m.path}`,
        path: m.path,
      })
    }
    return items
  }, [entities, filteredMenus])

  useEffect(() => {
    setActiveIndex(0)
  }, [combinedItems.length])

  const handleSelect = (path: string) => {
    setOpen(false)
    router.push(path)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex(prev => (combinedItems.length ? (prev + 1) % combinedItems.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex(prev => (combinedItems.length ? (prev - 1 + combinedItems.length) % combinedItems.length : 0))
    } else if (e.key === 'Enter' && combinedItems[activeIndex]) {
      e.preventDefault()
      handleSelect(combinedItems[activeIndex].path)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 mb-3 rounded-xl border-[2px] border-dark bg-background/80 hover:bg-primary/20 text-xs font-sans font-semibold text-dark/70 transition-colors"
        title="Cari cepat menu, siswa, atau pelatih (Ctrl+K)"
      >
        <span>🔍 Cari Cepat...</span>
        <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-dark/40 rounded">Ctrl+K</kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-dark/60 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
          onClick={e => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="w-full max-w-lg bg-white border-[4px] border-dark rounded-2xl shadow-[8px_8px_0px_#1E2A38] overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b-[3px] border-dark bg-background/50">
              <span className="text-lg">🔍</span>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ketik nama siswa, pelatih, atau menu (misal: iuran, raport)..."
                className="w-full bg-transparent text-sm font-sans font-semibold text-dark placeholder:text-dark/40 focus:outline-none"
              />
              {loadingEntities && (
                <span className="text-[11px] font-sans text-dark/50 animate-pulse">Mencari...</span>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-mono px-2 py-0.5 border border-dark/30 rounded text-dark/60 hover:text-dark"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-dark/10">
              {combinedItems.length === 0 ? (
                <div className="p-6 text-center text-sm font-sans text-dark/50">
                  Tidak ada hasil yang cocok.
                </div>
              ) : (
                combinedItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.path)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                      idx === activeIndex ? 'bg-primary/25 text-dark' : 'hover:bg-background text-dark/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-sans font-bold truncate">{item.title}</div>
                      <div className="text-[11px] font-sans text-dark/55 truncate">{item.subtitle}</div>
                    </div>
                    <span className="text-xs font-mono text-dark/40 shrink-0">↵</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

