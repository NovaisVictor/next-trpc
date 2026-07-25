import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { authClient, signIn } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

// Only accept relative paths (start with a single `/`) to avoid open-redirect
// via `//evil.com` or absolute URLs in the `callbackUrl` query param.
function safeCallbackUrl(value: unknown): string {
  if (typeof value !== 'string') return '/'
  if (!value.startsWith('/') || value.startsWith('//')) return '/'
  return value
}

/**
 * Email + password sign-in. The email field lives in the parent page (shared
 * with magic-link/passkey), so this reads it from the DOM — same strategy as
 * `MagicLinkButton`. Removed entirely by the `passwordless` combo.
 */
export function PasswordSignIn() {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [verificationSent, setVerificationSent] = useState(false)
  const [emailForResend, setEmailForResend] = useState<string | null>(null)

  async function handlePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const email = (document.getElementById('email') as HTMLInputElement | null)
      ?.value
    if (!email) {
      setError('Informe seu email primeiro')
      return
    }

    setIsPending(true)
    setError(null)

    const formData = new FormData(event.currentTarget)
    const password = formData.get('password') as string

    const { data, error: signInError } = await signIn.email({ email, password })

    if (signInError) {
      setError(mapAuthError(signInError))
      const code = (signInError as { code?: string }).code
      if (code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true)
        setEmailForResend(email)
      }
      setIsPending(false)
      return
    }

    // With 2FA the sign-in is not complete: the response carries
    // `twoFactorRedirect` and the twoFactorClient plugin navigates to the 2FA
    // page. Pushing home here would flash it before that redirect. Without 2FA
    // this field is always undefined, so the check is inert in other combos.
    if ((data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
      return
    }

    router.push(safeCallbackUrl(router.query.callbackUrl))
  }

  async function handleResendVerification() {
    if (!emailForResend) return
    setIsPending(true)
    setError(null)
    const { error: resendError } = await authClient.sendVerificationEmail({
      email: emailForResend,
      callbackURL: '/',
    })
    if (resendError) {
      setError(mapAuthError(resendError))
      setIsPending(false)
      return
    }
    setVerificationSent(true)
    setIsPending(false)
  }

  return (
    <form onSubmit={handlePassword} className="flex flex-col gap-3">
      {router.query.reset === 'ok' && (
        <div
          className="rounded-md border border-border bg-muted/40 p-3 text-sm"
          role="status"
        >
          Senha redefinida com sucesso. Entre com sua nova senha.
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={isPending}
        />
        <Link
          href="/forgot-password"
          className="self-end text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Esqueci minha senha
        </Link>
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {needsVerification && !verificationSent && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleResendVerification}
          disabled={isPending}
        >
          <Mail className="mr-2 h-4 w-4" />
          Reenviar email de verificação
        </Button>
      )}

      {verificationSent && (
        <div
          className="rounded-md border border-border bg-muted/40 p-3 text-sm"
          role="status"
        >
          Email de verificação enviado. Confira sua caixa de entrada.
        </div>
      )}

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  )
}
