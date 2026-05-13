import type { Metadata, Viewport } from 'next'
import { Inter, Noto_Sans_SC } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import type { User } from '@supabase/supabase-js'
import { AppProviders } from '@/components/app-providers'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import './globals.css'

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
})

const notoSansSC = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sc",
})

export const metadata: Metadata = {
  title: 'Global Bridge - Find a Mentor Who Has Walked Your Path',
  description: 'Connect with international mentors from the Chinese-speaking diaspora. Get guidance on visas, career transitions, and life abroad.',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#ffffff',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  let initialAuthUser: User | null | undefined
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    initialAuthUser = user ?? null
  } catch {
    initialAuthUser = undefined
  }

  return (
    <html lang="en">
      <body className={`${inter.variable} ${notoSansSC.variable} font-sans antialiased`}>
        <AppProviders initialAuthUser={initialAuthUser}>
          {children}
        </AppProviders>
        <Analytics />
      </body>
    </html>
  )
}
