import type { Metadata, Viewport } from 'next'
import { Inter, Noto_Sans_SC } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { AppProviders } from '@/components/app-providers'
import { ThemeProvider } from '@/components/theme-provider'
import { resolveInitialAuthUser } from '@/lib/server/dev-auth'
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
  const initialAuthUser = await resolveInitialAuthUser()

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${notoSansSC.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <AppProviders initialAuthUser={initialAuthUser}>
            {children}
          </AppProviders>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
