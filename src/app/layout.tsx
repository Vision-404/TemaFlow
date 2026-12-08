import '@/styles/globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/toaster'
import { WorkspaceProvider } from '@/hooks/use-workspace'
import { UserProvider } from '@/hooks/use-user'

export const metadata = {
  title: 'TeamFlow',
  description: 'Connect teams. Collaborate. Get things done.',
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head />
      <body className="min-h-screen bg-background font-sans antialiased">
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="system"
          storageKey="teamflow-theme"
        >
          <UserProvider>
            <WorkspaceProvider>
              {children}
            </WorkspaceProvider>
          </UserProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}