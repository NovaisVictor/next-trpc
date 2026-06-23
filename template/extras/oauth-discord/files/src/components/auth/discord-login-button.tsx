import type { SVGProps } from 'react'
import { Button } from '~/components/ui/button'
import { signIn } from '~/lib/auth-client'
import { trpc } from '~/utils/trpc'

function DiscordIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...props}>
      <path d="M20.32 4.37A19.8 19.8 0 0 0 15.45 3a13.5 13.5 0 0 0-.62 1.27 18.3 18.3 0 0 0-5.66 0A13.5 13.5 0 0 0 8.55 3a19.8 19.8 0 0 0-4.88 1.37C.55 9.04-.3 13.58.13 18.06a19.9 19.9 0 0 0 6.07 3.07c.49-.67.93-1.38 1.3-2.13-.71-.27-1.4-.6-2.05-.99.17-.13.34-.26.5-.4a14.2 14.2 0 0 0 12.1 0c.16.14.33.27.5.4-.65.39-1.34.72-2.05.99.37.75.81 1.46 1.3 2.13a19.9 19.9 0 0 0 6.07-3.07c.5-5.18-.85-9.68-3.55-13.69ZM8.02 15.33c-1.18 0-2.15-1.09-2.15-2.42 0-1.34.95-2.42 2.15-2.42 1.2 0 2.17 1.09 2.15 2.42 0 1.33-.95 2.42-2.15 2.42Zm7.96 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.34.95-2.42 2.15-2.42 1.2 0 2.17 1.09 2.15 2.42 0 1.33-.94 2.42-2.15 2.42Z" />
    </svg>
  )
}

export function DiscordLoginButton() {
  const providers = trpc.auth.enabledProviders.useQuery()

  if (!providers.data?.discord) return null

  async function handleDiscord() {
    await signIn.social({ provider: 'discord', callbackURL: '/' })
  }

  return (
    <Button type="button" variant="outline" onClick={handleDiscord}>
      <DiscordIcon className="mr-2 h-4 w-4" />
      Continuar com Discord
    </Button>
  )
}
