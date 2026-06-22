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

export function DangerSection() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsPending(true)

    const password = new FormData(event.currentTarget).get(
      'password',
    ) as string
    const confirm = new FormData(event.currentTarget).get('confirm') as string

    if (confirm !== 'DELETAR') {
      setError('Digite DELETAR para confirmar')
      setIsPending(false)
      return
    }

    const result = await authClient.deleteUser({ password })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    router.push('/')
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
          Deletar sua conta remove permanentemente seus dados, posts e
          sessões. Esta ação não pode ser desfeita.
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
              Confirme sua senha e digite <strong>DELETAR</strong> para
              confirmar.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDelete} className="flex flex-col gap-4">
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
              <Button type="submit" variant="destructive" disabled={isPending}>
                {isPending ? 'Deletando…' : 'Deletar permanentemente'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
