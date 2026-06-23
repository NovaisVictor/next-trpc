import { Fingerprint } from 'lucide-react'
import { useRouter } from 'next/router'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import { mapAuthError } from '~/lib/auth-errors'
import { authClient } from '~/lib/auth-client'

export function PasskeyLoginButton() {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handlePasskey() {
    setIsPending(true)
    setError(null)

    const result = await authClient.signIn.passkey()

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    router.push('/')
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handlePasskey}
        disabled={isPending}
      >
        <Fingerprint className="mr-2 h-4 w-4" />
        Continuar com passkey
      </Button>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
