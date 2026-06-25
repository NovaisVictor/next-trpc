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
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

interface ProfileSectionProps {
  user: { id: string; name: string; email: string }
}

export function ProfileSection({ user }: ProfileSectionProps) {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const [emailOpen, setEmailOpen] = useState(false)
  const [emailPending, setEmailPending] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [emailSent, setEmailSent] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSuccess(false)
    setIsPending(true)

    const name = new FormData(event.currentTarget).get('name') as string

    const result = await authClient.updateUser({ name })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    setSuccess(true)
    setIsPending(false)
  }

  async function handleChangeEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setEmailError(null)
    setEmailSent(false)
    setEmailPending(true)

    const newEmail = new FormData(event.currentTarget).get('newEmail') as string

    const result = await authClient.changeEmail({
      newEmail,
      callbackURL: '/settings',
    })

    if (result?.error) {
      setEmailError(mapAuthError(result.error))
      setEmailPending(false)
      return
    }

    setEmailSent(true)
    setEmailPending(false)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Perfil</CardTitle>
        <CardDescription>Atualize seu nome e veja seu email.</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Nome</Label>
            <Input
              id="name"
              name="name"
              type="text"
              defaultValue={user.name}
              required
              maxLength={100}
              disabled={isPending}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={user.email}
              disabled
              readOnly
            />
            {!emailOpen && !emailSent && (
              <button
                type="button"
                onClick={() => setEmailOpen(true)}
                className="self-start text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                Alterar email
              </button>
            )}
          </div>

          {emailSent ? (
            <div
              className="rounded-md border border-border bg-muted/40 p-3 text-sm"
              role="status"
            >
              Enviamos um link de confirmação para seu email atual.
            </div>
          ) : (
            emailOpen && (
              <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                <Label htmlFor="newEmail">Novo email</Label>
                <Input
                  id="newEmail"
                  name="newEmail"
                  type="email"
                  form="change-email-form"
                  placeholder="novo@exemplo.com"
                  autoComplete="email"
                  required
                  disabled={emailPending}
                />
                {emailError && (
                  <p className="text-sm text-destructive" role="alert">
                    {emailError}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    form="change-email-form"
                    size="sm"
                    disabled={emailPending}
                  >
                    {emailPending ? 'Enviando…' : 'Enviar confirmação'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEmailOpen(false)
                      setEmailError(null)
                    }}
                    disabled={emailPending}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          {success && (
            <p className="text-sm text-muted-foreground" role="status">
              Perfil atualizado.
            </p>
          )}
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </CardFooter>
      </form>
      {/* Standalone form associated to the change-email inputs via their
          `form` attribute (can't nest inside the name form above). */}
      <form id="change-email-form" onSubmit={handleChangeEmail} hidden />
    </Card>
  )
}
