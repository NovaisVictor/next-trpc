import { Monitor, Trash2 } from 'lucide-react'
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
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

type SessionItem = {
  id: string
  token: string
  ipAddress?: string | null
  userAgent?: string | null
  createdAt?: Date | string
  expiresAt?: Date | string
}

interface SessionsSectionProps {
  currentSessionId: string
}

function shortUA(ua: string | null | undefined): string {
  if (!ua) return 'Dispositivo desconhecido'
  if (/iphone|ios/i.test(ua)) return 'iPhone'
  if (/ipad/i.test(ua)) return 'iPad'
  if (/android/i.test(ua)) return 'Android'
  if (/mac/i.test(ua)) return 'macOS'
  if (/windows/i.test(ua)) return 'Windows'
  if (/linux/i.test(ua)) return 'Linux'
  return ua.slice(0, 40)
}

export function SessionsSection({ currentSessionId }: SessionsSectionProps) {
  const [sessions, setSessions] = useState<SessionItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)

  async function load() {
    const result = await authClient.listSessions()
    if (result?.error) {
      setError(mapAuthError(result.error))
      setSessions([])
      return
    }
    setSessions((result?.data ?? []) as SessionItem[])
  }

  useEffect(() => {
    load()
  }, [])

  async function handleRevoke(token: string) {
    setError(null)
    const result = await authClient.revokeSession({ token })
    if (result?.error) {
      setError(mapAuthError(result.error))
      return
    }
    setSessions((prev) => prev?.filter((s) => s.token !== token) ?? null)
  }

  async function handleRevokeOthers() {
    setError(null)
    setIsRevoking(true)
    const result = await authClient.revokeOtherSessions()
    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsRevoking(false)
      return
    }
    await load()
    setIsRevoking(false)
  }

  const otherCount =
    sessions?.filter((s) => s.id !== currentSessionId).length ?? 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sessões ativas</CardTitle>
        <CardDescription>
          Dispositivos atualmente conectados à sua conta.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {sessions === null ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma sessão.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sessions.map((s) => {
              const isCurrent = s.id === currentSessionId
              return (
                <li
                  key={s.id}
                  className="flex items-center justify-between rounded-md border border-border bg-muted/30 p-3"
                >
                  <div className="flex items-center gap-3">
                    <Monitor className="h-4 w-4 text-muted-foreground" />
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">
                        {shortUA(s.userAgent)}
                        {isCurrent && (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                            atual
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {s.ipAddress ?? 'IP desconhecido'}
                      </span>
                    </div>
                  </div>
                  {!isCurrent && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRevoke(s.token)}
                      aria-label="Revogar sessão"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </CardContent>
      <CardFooter className="justify-end">
        <Button
          variant="outline"
          onClick={handleRevokeOthers}
          disabled={isRevoking || otherCount === 0}
        >
          {isRevoking ? 'Encerrando…' : 'Encerrar outras sessões'}
        </Button>
      </CardFooter>
    </Card>
  )
}
