'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const router = useRouter()
  const supabase = createClient()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) throw authError

      if (authData.user) {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .single()

        if (profileError) throw profileError

        if (profile) {
          switch (profile.role) {
            case 'admin':
              router.push('/admin/dashboard')
              break
            case 'pelatih':
              router.push('/pelatih/dashboard')
              break
            case 'ortu':
              router.push('/ortu/dashboard')
              break
            default:
              throw new Error('Role tidak dikenali')
          }
        }
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : ''
      const lower = raw.toLowerCase()
      let message = 'Terjadi kesalahan saat login. Silakan coba lagi.'
      if (lower.includes('invalid login credentials')) {
        message = 'Email atau password salah. Periksa kembali atau hubungi admin jika lupa password.'
      } else if (lower.includes('email not confirmed')) {
        message = 'Email belum terkonfirmasi. Hubungi admin club untuk aktivasi akun.'
      } else if (lower.includes('too many requests') || lower.includes('rate limit')) {
        message = 'Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba lagi.'
      } else if (raw) {
        message = raw
      }
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 relative overflow-hidden bg-[#12151B]">
      {/* Background App Wallpaper */}
      <div 
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-35 filter blur-[0.5px]"
        style={{ backgroundImage: "url('/bg-app.png')" }}
      />
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#12151B] via-[#12151B]/60 to-[#12151B]/80 pointer-events-none" />

      {/* Subtle scanline overlay */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-[0.04]" style={{
        backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.2) 2px, rgba(255,255,255,0.2) 4px)',
      }} />

      <Card className="w-full max-w-md p-8 flex flex-col gap-6 items-center animate-scale-in relative z-10 bg-[#FDF6EC] border-4 border-dark shadow-[8px_8px_0px_#1E2A38]">
        <div className="text-center flex flex-col items-center gap-4">
          <Link href="/" title="Kembali ke Beranda" className="hover:scale-105 transition-transform duration-150">
            <div className="w-24 h-24 rounded-full bg-white border-4 border-dark shadow-brutal flex items-center justify-center overflow-hidden animate-bounce-in p-1">
              <img 
                src="/logo-siger.png" 
                alt="Logo Siger Taekwondo Club" 
                className="w-full h-full object-contain" 
              />
            </div>
          </Link>
          <div className="animate-fade-in-up stagger-2">
            <h1 className="text-3xl font-bold font-sans text-dark">Siger TKD Manager</h1>
            <p className="text-dark/80 mt-2 font-sans">Masuk ke akun Anda</p>
          </div>
        </div>

        {error && (
          <div className="bg-accent/20 border-2 border-accent text-dark p-3 rounded-xl font-sans text-sm animate-wiggle">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="flex flex-col gap-4 animate-fade-in-up stagger-3">
          <Input 
            label="Email" 
            type="email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required 
            placeholder="nama@email.com"
          />
          <div className="relative">
            <Input 
              label="Password" 
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required 
              placeholder="••••••••"
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword(prev => !prev)}
              className="absolute right-3 bottom-2.5 text-xs font-bold font-sans px-2 py-1 rounded-lg bg-background border border-dark/20 text-dark/70 hover:text-dark"
              title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          </div>
          <Button type="submit" variant="primary" disabled={loading} className="mt-4">
            {loading ? 'Memproses...' : 'Masuk'}
          </Button>
        </form>
      </Card>
    </main>
  )
}
