import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { signUp } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

/**
 * Name + password sign-up. The email field lives in the parent page (shared
 * with magic-link/OAuth), so this reads it from the DOM — same strategy as
 * `MagicLinkButton`. Removed entirely by the `passwordless` combo.
 */
export function PasswordSignUp() {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!termsAccepted) {
      setError('Você precisa aceitar os Termos e a Política de Privacidade')
      return
    }

    const email = (document.getElementById('email') as HTMLInputElement | null)
      ?.value
    if (!email) {
      setError('Informe seu email primeiro')
      return
    }

    setIsPending(true)
    setError(null)

    const formData = new FormData(event.currentTarget)
    const name = formData.get('name') as string
    const password = formData.get('password') as string

    const { error: signUpError } = await signUp.email({
      name,
      email,
      password,
      // @extras:signup-callback-start
      callbackURL: '/',
      // @extras:signup-callback-end
    })

    if (signUpError) {
      setError(mapAuthError(signUpError))
      setIsPending(false)
      return
    }

    setSent(true)
    setIsPending(false)
  }

  if (sent) {
    return (
      <div
        className="rounded-md border border-border bg-muted/40 p-4 text-sm"
        role="status"
      >
        <Mail className="mb-2 h-5 w-5" />
        Conta criada. Enviamos um email de confirmação. Clique no link para
        ativar sua conta.
      </div>
    )
  }

  const disableActions = isPending || !termsAccepted

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Nome</Label>
        <Input
          id="name"
          name="name"
          type="text"
          placeholder="João Silva"
          autoComplete="name"
          required
          disabled={isPending}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={isPending}
        />
        <p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
      </div>

      <div className="flex items-start gap-2 pt-1">
        <Checkbox
          id="terms"
          checked={termsAccepted}
          onCheckedChange={(value) => setTermsAccepted(value === true)}
          disabled={isPending}
        />
        <Label htmlFor="terms" className="text-sm font-normal leading-tight">
          Aceito os{' '}
          <Link
            href="/termos"
            target="_blank"
            className="underline underline-offset-4"
          >
            Termos de Uso
          </Link>{' '}
          e a{' '}
          <Link
            href="/privacidade"
            target="_blank"
            className="underline underline-offset-4"
          >
            Política de Privacidade
          </Link>
        </Label>
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={disableActions}>
        {isPending ? 'Criando conta…' : 'Criar conta'}
      </Button>
    </form>
  )
}
