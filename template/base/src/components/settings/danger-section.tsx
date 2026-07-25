import { Mail } from 'lucide-react'
import { useRouter } from 'next/router'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

type AccountListItem = { providerId?: string; provider?: string }

async function fetchHasPassword(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/list-accounts', {
      credentials: 'include',
    })
    if (!res.ok) return false
    const accounts: unknown = await res.json()
    if (!Array.isArray(accounts)) return false
    return (accounts as AccountListItem[]).some(
      (a) => a.providerId === 'credential' || a.provider === 'credential',
    )
  } catch {
    return false
  }
}

export function DangerSection() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // null while loading; true = credential account (delete via password),
  // false = OAuth-only (delete via email confirmation).
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!open) return
    setHasPassword(null)
    setError(null)
    setSent(false)
    fetchHasPassword().then(setHasPassword)
  }, [open])

  async function handleDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const formData = new FormData(event.currentTarget)
    const confirm = formData.get('confirm') as string
    if (confirm !== 'DELETAR') {
      setError('Digite DELETAR para confirmar')
      return
    }

    setIsPending(true)

    // Credential accounts re-auth with the password and delete immediately.
    // OAuth-only accounts have no password: request an email confirmation
    // link (BetterAuth's sendDeleteAccountVerification) instead.
    if (hasPassword) {
      const password = formData.get('password') as string
      const result = await authClient.deleteUser({ password })
      if (result?.error) {
        setError(mapAuthError(result.error))
        setIsPending(false)
        return
      }
      router.push('/')
      return
    }

    const result = await authClient.deleteUser({ callbackURL: '/' })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }
    setIsPending(false)
    setSent(true)
  }

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="text-destructive">Zona de perigo</CardTitle>
        <CardDescription>
          Ações irreversíveis. Tenha certeza antes de prosseguir.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Deletar sua conta remove permanentemente seus dados, posts e sessões.
          Esta ação não pode ser desfeita.
        </p>
      </CardContent>
      <CardFooter>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Deletar conta
        </Button>
      </CardFooter>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deletar conta permanentemente</DialogTitle>
            <DialogDescription>
              {hasPassword === false
                ? 'Enviaremos um email para confirmar a exclusão. Digite DELETAR para continuar.'
                : 'Confirme sua senha e digite DELETAR para confirmar.'}
            </DialogDescription>
          </DialogHeader>

          {sent ? (
            <div
              className="rounded-md border border-border bg-muted/40 p-4 text-sm"
              role="status"
            >
              <Mail className="mb-2 h-5 w-5" />
              Enviamos um email de confirmação. Clique no link para excluir sua
              conta permanentemente.
            </div>
          ) : hasPassword === null ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              Carregando…
            </div>
          ) : (
            <form onSubmit={handleDelete} className="flex flex-col gap-4">
              {hasPassword && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="delete-password">Senha</Label>
                  <Input
                    id="delete-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    disabled={isPending}
                  />
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="delete-confirm">
                  Digite <code>DELETAR</code>
                </Label>
                <Input
                  id="delete-confirm"
                  name="confirm"
                  type="text"
                  autoComplete="off"
                  required
                  disabled={isPending}
                />
              </div>
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  disabled={isPending}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={isPending}
                >
                  {isPending
                    ? 'Processando…'
                    : hasPassword
                      ? 'Deletar permanentemente'
                      : 'Enviar email de confirmação'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
