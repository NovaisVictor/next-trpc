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
import { mapAuthError } from '~/lib/auth-errors'
import { authClient } from '~/lib/auth-client'
import type { NextPageWithLayout } from './_app'

const ResetPasswordPage: NextPageWithLayout = () => {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const token =
    typeof router.query.token === 'string' ? router.query.token : null

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!token) {
      setError('Token ausente. Solicite um novo link de redefinição.')
      return
    }

    const formData = new FormData(event.currentTarget)
    const newPassword = formData.get('newPassword') as string
    const confirmPassword = formData.get('confirmPassword') as string

    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem')
      return
    }

    setIsPending(true)

    const { error: resetError } = await authClient.resetPassword({
      newPassword,
      token,
    })

    if (resetError) {
      setError(mapAuthError(resetError))
      setIsPending(false)
      return
    }

    router.push('/login?reset=ok')
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Redefinir senha</CardTitle>
          <CardDescription>
            Escolha uma nova senha de pelo menos 8 caracteres.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="newPassword">Nova senha</Label>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                disabled={isPending}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="confirmPassword">Confirmar senha</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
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

          <CardFooter>
            <Button
              type="submit"
              className="w-full"
              disabled={isPending || !token}
            >
              {isPending ? 'Redefinindo…' : 'Redefinir senha'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}

export default ResetPasswordPage
