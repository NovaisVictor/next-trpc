import { KeyRound, LogIn } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import { useCallback, useEffect, useState } from 'react'
import { GitHubIcon, GoogleIcon } from '~/components/icons'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'
import { trpc } from '~/utils/trpc'

type ProviderId = 'google' | 'github' | 'discord' | 'apple'

interface ProviderMeta {
  id: ProviderId
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

const PROVIDER_META: Record<ProviderId, ProviderMeta> = {
  google: { id: 'google', label: 'Google', Icon: GoogleIcon },
  github: { id: 'github', label: 'GitHub', Icon: GitHubIcon },
  // discord/apple have no brand icon shipped in the base; use a generic one.
  discord: { id: 'discord', label: 'Discord', Icon: LogIn },
  apple: { id: 'apple', label: 'Apple', Icon: LogIn },
}

type LinkedAccount = { providerId: string }

export function LinkedAccountsSection() {
  const { data: enabled } = trpc.auth.enabledProviders.useQuery()

  const [accounts, setAccounts] = useState<LinkedAccount[] | null>(null)
  const [pendingProvider, setPendingProvider] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadAccounts = useCallback(async () => {
    const { data, error: listError } = await authClient.listAccounts()
    if (listError) {
      setError(mapAuthError(listError))
      setAccounts([])
      return
    }
    setAccounts(
      Array.isArray(data)
        ? data.map((a) => ({ providerId: a.providerId }))
        : [],
    )
  }, [])

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts])

  // Auto-suppress in the email-only combo: nothing to manage if no OAuth
  // provider is enabled. Computed before any early return narrows `enabled`.
  const enabledProviderIds = enabled
    ? (Object.keys(PROVIDER_META) as ProviderId[]).filter(
        (id) => (enabled as Record<string, boolean | undefined>)[id] === true,
      )
    : []

  if (enabled && enabledProviderIds.length === 0) return null

  const linkedIds = new Set(accounts?.map((a) => a.providerId) ?? [])
  const hasCredential = linkedIds.has('credential')
  // Number of distinct sign-in methods currently attached to the account.
  const loginMethodCount = linkedIds.size

  async function handleLink(provider: ProviderId) {
    setError(null)
    setPendingProvider(provider)
    const { error: linkError } = await authClient.linkSocial({
      provider,
      callbackURL: '/settings',
    })
    if (linkError) {
      setError(mapAuthError(linkError))
      setPendingProvider(null)
    }
    // On success the browser is redirected to the provider; no further work.
  }

  async function handleUnlink(providerId: string) {
    setError(null)
    setPendingProvider(providerId)
    const { error: unlinkError } = await authClient.unlinkAccount({
      providerId,
    })
    if (unlinkError) {
      setError(mapAuthError(unlinkError))
      setPendingProvider(null)
      return
    }
    await loadAccounts()
    setPendingProvider(null)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contas vinculadas</CardTitle>
        <CardDescription>
          Vincule provedores para entrar de outras formas.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {accounts === null ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <>
            {hasCredential && (
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <div className="flex items-center gap-3">
                  <KeyRound className="h-5 w-5 text-muted-foreground" />
                  <span className="text-sm font-medium">Email e senha</span>
                </div>
                <span className="text-xs text-muted-foreground">Ativo</span>
              </div>
            )}

            {enabledProviderIds.map((id) => {
              const meta = PROVIDER_META[id]
              const isLinked = linkedIds.has(id)
              const isPending = pendingProvider === id
              // Block unlinking the only remaining sign-in method.
              const isOnlyMethod = isLinked && loginMethodCount <= 1

              return (
                <div
                  key={id}
                  className="flex items-center justify-between rounded-md border border-border p-3"
                >
                  <div className="flex items-center gap-3">
                    <meta.Icon className="h-5 w-5" aria-hidden="true" />
                    <span className="text-sm font-medium">{meta.label}</span>
                  </div>
                  {isLinked ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleUnlink(id)}
                      disabled={isPending || isOnlyMethod}
                      title={
                        isOnlyMethod
                          ? 'Não é possível desvincular o único método de login'
                          : undefined
                      }
                    >
                      {isPending ? 'Desvinculando…' : 'Desvincular'}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleLink(id)}
                      disabled={isPending}
                    >
                      {isPending ? 'Vinculando…' : `Vincular ${meta.label}`}
                    </Button>
                  )}
                </div>
              )
            })}

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
