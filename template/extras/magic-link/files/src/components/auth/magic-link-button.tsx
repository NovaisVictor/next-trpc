import { Mail } from 'lucide-react'
import { useState } from 'react'
import { signIn } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

export function MagicLinkButton() {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleMagicLink() {
    // O form de login/signup usa inputs não-controlados; lê o email do DOM (mesma estratégia do template base).
    const email = (
      document.getElementById('email') as HTMLInputElement | null
    )?.value
    if (!email) {
      setError('Informe seu email primeiro')
      return
    }

    setIsPending(true)
    setError(null)

    const { error: signInError } = await signIn.magicLink({
      email,
      callbackURL: '/',
    })

    if (signInError) {
      setError(mapAuthError(signInError))
      setIsPending(false)
      return
    }

    setSent(true)
    setIsPending(false)
  }

  if (sent) {
    return (
      <div
        className="rounded-md border border-border bg-muted/40 p-3 text-sm"
        role="status"
      >
        <Mail className="mb-2 h-5 w-5" />
        Confira sua caixa de entrada para o link de acesso.
      </div>
    )
  }

  return (
    <div className="flex items-center justify-end">
      <button
        type="button"
        onClick={handleMagicLink}
        disabled={isPending}
        className="text-sm text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50"
      >
        {isPending ? 'Enviando…' : 'Enviar link mágico'}
      </button>
      {error && (
        <p className="ml-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
