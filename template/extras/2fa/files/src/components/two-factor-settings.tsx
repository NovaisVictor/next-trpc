import { ShieldCheck, ShieldOff } from 'lucide-react'
import { useState } from 'react'
import { TwoFactorSetupDialog } from '~/components/two-factor-setup-dialog'
import { Button } from '~/components/ui/button'
import { authClient, useSession } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

export function TwoFactorSettings() {
  const { data: session, refetch } = useSession()
  const [twoFactorOpen, setTwoFactorOpen] = useState(false)

  async function handleDisableTwoFactor() {
    const password = window.prompt('Confirme sua senha para desativar 2FA:')
    if (!password) return

    const result = await authClient.twoFactor.disable({ password })
    if (result?.error) {
      window.alert(mapAuthError(result.error))
      return
    }
    refetch?.()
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
          <Button variant="outline" size="sm" onClick={handleDisableTwoFactor}>
            Desativar
          </Button>
        ) : (
          <Button size="sm" onClick={() => setTwoFactorOpen(true)}>
            Ativar
          </Button>
        )}
      </div>

      <TwoFactorSetupDialog
        open={twoFactorOpen}
        onOpenChange={(next) => {
          setTwoFactorOpen(next)
          if (!next) refetch?.()
        }}
      />
    </>
  )
}
