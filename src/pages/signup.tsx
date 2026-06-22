import { Mail } from 'lucide-react'
import Link from 'next/link'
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
import { Checkbox } from '~/components/ui/checkbox'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { mapAuthError } from '~/lib/auth-errors'
import { signIn, signUp } from '~/lib/auth-client'
import { trpc } from '~/utils/trpc'
import type { NextPageWithLayout } from './_app'

type SentMode = 'magic-link' | 'verify-email' | null

const SignupPage: NextPageWithLayout = () => {
  const providers = trpc.auth.enabledProviders.useQuery()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<SentMode>(null)
  const [termsAccepted, setTermsAccepted] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!termsAccepted) {
      setError('Você precisa aceitar os Termos e a Política de Privacidade')
      return
    }
    setIsPending(true)
    setError(null)

    const formData = new FormData(event.currentTarget)
    const name = formData.get('name') as string
    const email = formData.get('email') as string
    const password = formData.get('password') as string

    const { error: signUpError } = await signUp.email({
      name,
      email,
      password,
      callbackURL: '/',
    })

    if (signUpError) {
      setError(mapAuthError(signUpError))
      setIsPending(false)
      return
    }

    setSent('verify-email')
    setIsPending(false)
  }

  async function handleMagicLink() {
    if (!termsAccepted) {
      setError('Você precisa aceitar os Termos e a Política de Privacidade')
      return
    }
    setError(null)
    const name = (document.getElementById('name') as HTMLInputElement)?.value
    const email = (document.getElementById('email') as HTMLInputElement)?.value

    if (!name || !email) {
      setError('Informe nome e email primeiro')
      return
    }

    setIsPending(true)

    const { error: signInError } = await signIn.magicLink({
      name,
      email,
      callbackURL: '/',
    })

    if (signInError) {
      setError(mapAuthError(signInError))
      setIsPending(false)
      return
    }

    setSent('magic-link')
    setIsPending(false)
  }

  async function handleSocial(provider: 'google' | 'github') {
    if (!termsAccepted) {
      setError('Você precisa aceitar os Termos e a Política de Privacidade')
      return
    }
    setError(null)
    await signIn.social({ provider, callbackURL: '/' })
  }

  const showGoogle = providers.data?.google
  const showGitHub = providers.data?.github
  const hasOAuth = showGoogle || showGitHub
  const disableActions = isPending || !termsAccepted

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Criar conta</CardTitle>
          <CardDescription>
            Cadastre-se com email + senha, link mágico ou um provedor OAuth.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {sent === 'verify-email' && (
            <div
              className="rounded-md border border-border bg-muted/40 p-4 text-sm"
              role="status"
            >
              <Mail className="mb-2 h-5 w-5" />
              Conta criada. Enviamos um email de confirmação. Clique no link
              para ativar sua conta.
            </div>
          )}

          {sent === 'magic-link' && (
            <div
              className="rounded-md border border-border bg-muted/40 p-4 text-sm"
              role="status"
            >
              <Mail className="mb-2 h-5 w-5" />
              Confira sua caixa de entrada para concluir o cadastro.
            </div>
          )}

          {!sent && (
            <>
              {hasOAuth && (
                <div className="grid grid-cols-1 gap-2">
                  {showGoogle && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleSocial('google')}
                      disabled={disableActions}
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
                      disabled={disableActions}
                    >
                      <GitHubIcon className="mr-2 h-4 w-4" />
                      Continuar com GitHub
                    </Button>
                  )}
                </div>
              )}

              {hasOAuth && (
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
              )}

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
                    autoComplete="new-password"
                    minLength={8}
                    required
                    disabled={isPending}
                  />
                  <p className="text-xs text-muted-foreground">
                    Mínimo 8 caracteres.
                  </p>
                </div>

                <div className="flex items-start gap-2 pt-1">
                  <Checkbox
                    id="terms"
                    checked={termsAccepted}
                    onCheckedChange={(value) => setTermsAccepted(value === true)}
                    disabled={isPending}
                  />
                  <Label
                    htmlFor="terms"
                    className="text-sm font-normal leading-tight"
                  >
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

                <Button
                  type="submit"
                  className="w-full"
                  disabled={disableActions}
                >
                  {isPending ? 'Criando conta…' : 'Criar conta'}
                </Button>
              </form>
            </>
          )}
        </CardContent>

        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Já tem conta?{' '}
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Entrar
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}

export default SignupPage
