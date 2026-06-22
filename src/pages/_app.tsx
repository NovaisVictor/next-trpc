import type { NextPage } from 'next'
import type { AppProps, AppType } from 'next/app'
import { JetBrains_Mono } from 'next/font/google'
import { ThemeProvider } from 'next-themes'
import type { ReactElement, ReactNode } from 'react'

import { DefaultLayout } from '~/components/default-layout'
import '~/styles/globals.css'
import '~/lib/zod-config'
import { trpc } from '~/utils/trpc'

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

export type NextPageWithLayout<
  TProps = Record<string, unknown>,
  TInitialProps = TProps,
> = NextPage<TProps, TInitialProps> & {
  getLayout?: (page: ReactElement) => ReactNode
}

type AppPropsWithLayout = AppProps & {
  Component: NextPageWithLayout
}

const MyApp = (({ Component, pageProps }: AppPropsWithLayout) => {
  const getLayout =
    Component.getLayout ?? ((page) => <DefaultLayout>{page}</DefaultLayout>)

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
    >
      <div className={`${fontMono.variable} font-mono`}>
        {getLayout(<Component {...pageProps} />)}
      </div>
    </ThemeProvider>
  )
}) as AppType

export default trpc.withTRPC(MyApp)
