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
import { refreshSession } from '~/lib/org-session'

type DangerAction = 'leave' | 'delete'

export function OrgDangerSection() {
  const { data: activeOrganization, isPending } =
    authClient.useActiveOrganization()
  const { data: memberRole } = authClient.useActiveMember()
  const [action, setAction] = useState<DangerAction | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (isPending || !activeOrganization) {
    return (
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-destructive">
            Zona de perigo da organização
          </CardTitle>
          <CardDescription>
            Selecione uma organização ativa para ver estas ações.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const isOwner = memberRole?.role === 'owner'
  const orgName = activeOrganization.name
  const organizationId = activeOrganization.id

  function openDialog(next: DangerAction) {
    setAction(next)
    setConfirmText('')
    setError(null)
  }

  function closeDialog() {
    setAction(null)
    setConfirmText('')
    setError(null)
    setBusy(false)
  }

  async function handleConfirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (confirmText !== orgName) {
      setError(`Digite "${orgName}" para confirmar.`)
      return
    }

    setBusy(true)

    const result =
      action === 'delete'
        ? await authClient.organization.delete({ organizationId })
        : await authClient.organization.leave({ organizationId })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setBusy(false)
      return
    }

    // The server clears `activeOrganizationId` after leave/delete; refresh the
    // client session so dependent UI stops pointing at the gone organization.
    await refreshSession()
    closeDialog()
  }

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="text-destructive">
          Zona de perigo da organização
        </CardTitle>
        <CardDescription>Ações irreversíveis sobre {orgName}.</CardDescription>
      </CardHeader>

      <CardContent>
        <p className="text-sm text-muted-foreground">
          Sair remove seu acesso a esta organização. Deletar a remove
          permanentemente para todos os membros.
        </p>
      </CardContent>

      <CardFooter className="gap-2">
        <Button variant="outline" onClick={() => openDialog('leave')}>
          Sair da organização
        </Button>
        {isOwner && (
          <Button variant="destructive" onClick={() => openDialog('delete')}>
            Deletar organização
          </Button>
        )}
      </CardFooter>

      <Dialog open={action !== null} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action === 'delete'
                ? 'Deletar organização'
                : 'Sair da organização'}
            </DialogTitle>
            <DialogDescription>
              Digite <strong>{orgName}</strong> para confirmar.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirm} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="org-confirm">Nome da organização</Label>
              <Input
                id="org-confirm"
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                autoComplete="off"
                required
                disabled={busy}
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
                onClick={closeDialog}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={busy || confirmText !== orgName}
              >
                {busy
                  ? 'Processando…'
                  : action === 'delete'
                    ? 'Deletar permanentemente'
                    : 'Sair'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
