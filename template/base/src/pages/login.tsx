import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { authClient, signIn } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'
import type { NextPageWithLayout } from './_app'
// @extras:login-imports

// Only accept relative paths (start with a single `/`) to avoid open-redirect
// via `//evil.com` or absolute URLs in the `callbackUrl` query param.
function safeCallbackUrl(value: unknown): string {
  if (typeof value !== 'string') return '/'
  if (!value.startsWith('/') || value.startsWith('//')) return '/'
  return value
}

const LoginPage: NextPageWithLayout = () => {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [verificationSent, setVerificationSent] = useState(false)
  const [emailForResend, setEmailForResend] = useState<string | null>(null)

  async function handlePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsPending(true)
    setError(null)

    const formData = new FormData(event.currentTarget)
    const email = formData.get('email') as string
    const password = formData.get('password') as string

    const { error: signInError } = await signIn.email({ email, password })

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
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Entrar</CardTitle>
          <CardDescription>Use seu email e senha.</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {router.query.reset === 'ok' && (
            <div
              className="rounded-md border border-border bg-muted/40 p-3 text-sm"
              role="status"
            >
              Senha redefinida com sucesso. Entre com sua nova senha.
            </div>
          )}
          {/* @extras:login-oauth */}
          {/* @extras:login-passkey */}

          <form onSubmit={handlePassword} className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="voce@exemplo.com"
                autoComplete="email"
                required
                disabled={isPending}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Senha</Label>
              {/* @extras:login-magic-link */}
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
        </CardContent>

        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Novo aqui?{' '}
            <Link
              href="/signup"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Criar conta
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}

export default LoginPage
