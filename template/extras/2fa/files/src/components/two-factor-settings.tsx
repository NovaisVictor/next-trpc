import { ShieldCheck, ShieldOff } from 'lucide-react'
import { useState } from 'react'
import { TwoFactorSetupDialog } from '~/components/two-factor-setup-dialog'
import { Button } from '~/components/ui/button'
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
import { authClient, useSession } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

export function TwoFactorSettings() {
  const { data: session, refetch } = useSession()
  const [setupOpen, setSetupOpen] = useState(false)
  const [disableOpen, setDisableOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  // Disabling 2FA re-authenticates with the password (a sensitive-action
  // confirmation, like GitHub's sudo mode) — via an app dialog, never a
  // native window.prompt.
  async function handleDisable(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsPending(true)

    const result = await authClient.twoFactor.disable({ password })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    setIsPending(false)
    setDisableOpen(false)
    setPassword('')
    refetch?.()
  }

  function handleDisableOpenChange(next: boolean) {
    setDisableOpen(next)
    if (!next) {
      setPassword('')
      setError(null)
    }
  }

  const twoFactorEnabled = Boolean(
    (session?.user as { twoFactorEnabled?: boolean } | undefined)
      ?.twoFactorEnabled,
  )

  return (
    <>
      {/* 2FA toggle */}
      <div className="flex items-start justify-between gap-4 rounded-md border border-border bg-muted/30 p-4">
        <div className="flex items-start gap-3">
          {twoFactorEnabled ? (
            <ShieldCheck className="mt-0.5 h-5 w-5 text-primary" />
          ) : (
            <ShieldOff className="mt-0.5 h-5 w-5 text-muted-foreground" />
          )}
          <div className="flex flex-col">
            <span className="text-sm font-medium">
              Verificação em duas etapas (2FA)
            </span>
            <span className="text-xs text-muted-foreground">
              {twoFactorEnabled
                ? 'Ativada. Você precisará de um código TOTP para entrar.'
                : 'Adicione uma camada extra de segurança com TOTP.'}
            </span>
          </div>
        </div>
        {twoFactorEnabled ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDisableOpen(true)}
          >
            Desativar
          </Button>
        ) : (
          <Button size="sm" onClick={() => setSetupOpen(true)}>
            Ativar
          </Button>
        )}
      </div>

      <TwoFactorSetupDialog
        open={setupOpen}
        onOpenChange={(next) => {
          setSetupOpen(next)
          if (!next) refetch?.()
        }}
      />

      <Dialog open={disableOpen} onOpenChange={handleDisableOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desativar verificação em duas etapas</DialogTitle>
            <DialogDescription>
              Confirme sua senha para desativar o 2FA. Sua conta ficará menos
              protegida.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDisable} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="disable-2fa-password">Senha</Label>
              <Input
                id="disable-2fa-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={isPending}
                autoFocus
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
                variant="outline"
                onClick={() => handleDisableOpenChange(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={isPending || !password}
              >
                {isPending ? 'Desativando…' : 'Desativar 2FA'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
