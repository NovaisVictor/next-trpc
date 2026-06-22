import { Fingerprint, Mail } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useState } from 'react'
import { GitHubIcon, GoogleIcon } from '~/components/icons'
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
import { mapAuthError } from '~/lib/auth-errors'
import { authClient, signIn } from '~/lib/auth-client'
import { trpc } from '~/utils/trpc'
import type { NextPageWithLayout } from './_app'

const LoginPage: NextPageWithLayout = () => {
  const router = useRouter()
  const providers = trpc.auth.enabledProviders.useQuery()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [magicLinkSent, setMagicLinkSent] = useState(false)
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

    router.push('/')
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

  async function handleMagicLink() {
    setIsPending(true)
    setError(null)

    const email = (document.getElementById('email') as HTMLInputElement)?.value
    if (!email) {
      setError('Informe seu email primeiro')
      setIsPending(false)
      return
    }

    const { error: signInError } = await signIn.magicLink({
      email,
      callbackURL: '/',
    })

    if (signInError) {
      setError(mapAuthError(signInError))
      setIsPending(false)
      return
    }

    setMagicLinkSent(true)
    setIsPending(false)
  }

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

  async function handleSocial(provider: 'google' | 'github') {
    setError(null)
    await signIn.social({ provider, callbackURL: '/' })
  }

  const showGoogle = providers.data?.google
  const showGitHub = providers.data?.github
  const hasOAuth = showGoogle || showGitHub

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Entrar</CardTitle>
          <CardDescription>
            Use email e senha, ou um método sem senha.
          </CardDescription>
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
          {hasOAuth && (
            <div className="grid grid-cols-1 gap-2">
              {showGoogle && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSocial('google')}
                  disabled={isPending}
                >
                  <GoogleIcon className="mr-2 h-4 w-4" />
                  Continuar com Google
                </Button>
              )}
              {showGitHub && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSocial('github')}
                  disabled={isPending}
                >
                  <GitHubIcon className="mr-2 h-4 w-4" />
                  Continuar com GitHub
                </Button>
              )}
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={handlePasskey}
            disabled={isPending}
          >
            <Fingerprint className="mr-2 h-4 w-4" />
            Continuar com passkey
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">
                ou com email
              </span>
            </div>
          </div>

          {magicLinkSent ? (
            <div
              className="rounded-md border border-border bg-muted/40 p-4 text-sm"
              role="status"
            >
              <Mail className="mb-2 h-5 w-5" />
              Confira sua caixa de entrada para o link de acesso.
            </div>
          ) : (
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
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Senha</Label>
                  <button
                    type="button"
                    onClick={handleMagicLink}
                    className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                  >
                    Enviar link mágico
                  </button>
                </div>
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
          )}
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
