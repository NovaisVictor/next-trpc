import type { SVGProps } from 'react'
import { Button } from '~/components/ui/button'
import { signIn } from '~/lib/auth-client'
import { trpc } from '~/utils/trpc'

function AppleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...props}>
      <path d="M16.37 12.78c.03 3.2 2.8 4.26 2.83 4.27-.02.08-.44 1.52-1.46 3-.88 1.28-1.79 2.56-3.23 2.58-1.41.03-1.87-.83-3.48-.83-1.61 0-2.12.81-3.46.86-1.39.05-2.45-1.38-3.34-2.66-1.82-2.63-3.21-7.43-1.34-10.67.93-1.61 2.58-2.63 4.38-2.66 1.36-.02 2.65.92 3.48.92.83 0 2.4-1.14 4.04-.97.69.03 2.62.28 3.86 2.1-.1.06-2.3 1.35-2.28 4.02M13.74 3.6c.73-.89 1.22-2.12 1.09-3.35-1.05.04-2.32.7-3.08 1.58-.68.78-1.27 2.04-1.11 3.24 1.17.09 2.37-.59 3.1-1.47" />
    </svg>
  )
}

export function AppleLoginButton() {
  const providers = trpc.auth.enabledProviders.useQuery()

  if (!providers.data?.apple) return null

  async function handleApple() {
    await signIn.social({ provider: 'apple', callbackURL: '/' })
  }

  return (
    <Button type="button" variant="outline" onClick={handleApple}>
      <AppleIcon className="mr-2 h-4 w-4" />
      Continuar com Apple
    </Button>
  )
}
