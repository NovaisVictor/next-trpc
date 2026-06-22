import Head from 'next/head'
import type { ReactNode } from 'react'
import { PasskeyPrompt } from './passkey-prompt'
import { SiteHeader } from './site-header'

interface DefaultLayoutProps {
  children: ReactNode
}

export function DefaultLayout({ children }: DefaultLayoutProps) {
  return (
    <>
      <Head>
        <title>Next · tRPC</title>
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <SiteHeader />
        <main className="container mx-auto flex-1 px-4 py-8">{children}</main>
        <PasskeyPrompt />
      </div>
    </>
  )
}
