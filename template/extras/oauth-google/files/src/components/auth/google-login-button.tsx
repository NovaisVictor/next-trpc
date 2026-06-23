import { useState } from 'react'
import { GoogleIcon } from '~/components/icons'
import { Button } from '~/components/ui/button'
import { mapAuthError } from '~/lib/auth-errors'
import { signIn } from '~/lib/auth-client'
import { trpc } from '~/utils/trpc'

export function GoogleLoginButton() {
  const { data } = trpc.auth.enabledProviders.useQuery()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!data?.google) return null

  async function handleSocial() {
    setIsPending(true)
    setError(null)

    const { error: signInError } = await signIn.social({
      provider: 'google',
      callbackURL: '/',
    })

    if (signInError) {
      setError(mapAuthError(signInError))
      setIsPending(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handleSocial}
        disabled={isPending}
      >
        <GoogleIcon className="mr-2 h-4 w-4" />
        Continuar com Google
      </Button>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
