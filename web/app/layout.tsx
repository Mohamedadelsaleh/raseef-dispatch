import type { Metadata, Viewport } from 'next'
import { Archivo, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'
import { TopRail } from '@/components/top-rail'

const archivo = Archivo({ subsets: ['latin'], variable: '--font-archivo', display: 'swap' })
const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  openGraph: {
    images: [
      {
        url: "https://raseef-dispatch.vercel.app/og.png",
        width: 1200,
        height: 630,
        alt: "Raseef last-mile dispatch board: routes out, on-time rate and the plan view",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["https://raseef-dispatch.vercel.app/og.png"],
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon-180.png', type: 'image/png', sizes: '180x180' },
    ],
    apple: [{ url: '/apple-touch-180.png', type: 'image/png', sizes: '180x180' }],
  },
  title: 'Raseef — last-mile dispatch',
  description:
    'Dispatch console for independent courier fleets: orders in, routes out, driven by a Python route solver.',
}

export const viewport: Viewport = { themeColor: '#F2EFE8' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${plexMono.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <TopRail />
        <main className="mx-auto w-full max-w-[1320px] px-5 pb-24 pt-6 md:px-8">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-2 px-5 py-5 md:px-8">
            <span className="label">Raseef · Cairo pilot · demo data</span>
            <span className="label">Solver: Python / FastAPI</span>
          </div>
        </footer>
      </body>
    </html>
  )
}
