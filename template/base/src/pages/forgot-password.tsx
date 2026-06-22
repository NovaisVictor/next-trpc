import { Mail } from 'lucide-react'
import Link from 'next/link'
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
import { mapAuthError } from '~/lib/auth-errors'
import { authClient } from '~/lib/auth-client'
import type { NextPageWithLayout } from './_app'

const ForgotPasswordPage: NextPageWithLayout = () => {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsPending(true)
    setError(null)

    const email = new FormData(event.currentTarget).get('email') as string

    const { error: resetError } = await authClient.requestPasswordReset({
      email,
      redirectTo: '/reset-password',
    })

    if (resetError) {
      setError(mapAuthError(resetError))
      setIsPending(false)
      return
    }

    setSent(true)
    setIsPending(false)
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Esqueci minha senha</CardTitle>
          <CardDescription>
            Informe seu email. Se houver uma conta associada, enviaremos um link
            para redefinir sua senha.
          </CardDescription>
        </CardHeader>

        {sent ? (
          <CardContent>
            <div
              className="rounded-md border border-border bg-muted/40 p-4 text-sm"
              role="status"
            >
              <Mail className="mb-2 h-5 w-5" />
              Se existe uma conta com este email, enviamos um link de
              redefinição. Confira sua caixa de entrada.
            </div>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardContent className="flex flex-col gap-4">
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

              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
            </CardContent>

            <CardFooter className="flex flex-col gap-3">
              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending ? 'Enviando…' : 'Enviar link'}
              </Button>
            </CardFooter>
          </form>
        )}

        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Lembrou da senha?{' '}
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Voltar para o login
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}

export default ForgotPasswordPage
