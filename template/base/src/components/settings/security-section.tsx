import { useEffect, useState } from 'react'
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
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'
// @extras:security-imports

type AccountListItem = { providerId?: string; provider?: string }

export function SecuritySection() {
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/auth/list-accounts', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : []))
      .then((accounts: unknown) => {
        if (cancelled) return
        if (!Array.isArray(accounts)) return setHasPassword(false)
        setHasPassword(
          (accounts as AccountListItem[]).some(
            (a) => a.providerId === 'credential' || a.provider === 'credential',
          ),
        )
      })
      .catch(() => {
        if (!cancelled) setHasPassword(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSuccess(false)

    const form = event.currentTarget
    const formData = new FormData(form)
    const currentPassword = formData.get('currentPassword') as string
    const newPassword = formData.get('newPassword') as string
    const confirmPassword = formData.get('confirmPassword') as string

    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem')
      return
    }
    if (newPassword.length < 8) {
      setError('Mínimo 8 caracteres')
      return
    }

    setIsPending(true)
    const result = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    setSuccess(true)
    setIsPending(false)
    form.reset()
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Segurança</CardTitle>
          <CardDescription>Senha da sua conta.</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {/* @extras:security-2fa-block */}

          {/* Change password */}
          {hasPassword === null ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : hasPassword === false ? (
            <div className="rounded-md border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
              Sua conta ainda não tem senha definida.
            </div>
          ) : (
            <form
              onSubmit={handleChangePassword}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Alterar senha</h3>
                <p className="text-xs text-muted-foreground">
                  Outras sessões serão encerradas automaticamente.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="currentPassword">Senha atual</Label>
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={isPending}
                />
              </div>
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
                <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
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
              {success && (
                <p className="text-sm text-muted-foreground" role="status">
                  Senha alterada. Outras sessões foram encerradas.
                </p>
              )}
              <CardFooter className="px-0 pb-0 justify-end">
                <Button type="submit" disabled={isPending}>
                  {isPending ? 'Alterando…' : 'Alterar senha'}
                </Button>
              </CardFooter>
            </form>
          )}
        </CardContent>
      </Card>
      {/* @extras:security-2fa-dialog */}
    </>
  )
}
