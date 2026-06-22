import { Fingerprint, Trash2 } from 'lucide-react'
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

type PasskeyItem = {
  id: string
  name?: string | null
  deviceType?: string
  createdAt?: string
}

export function PasskeysSection() {
  const [passkeys, setPasskeys] = useState<PasskeyItem[] | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    try {
      const res = await fetch('/api/auth/passkey/list-user-passkeys', {
        credentials: 'include',
      })
      const data: unknown = res.ok ? await res.json() : []
      setPasskeys(Array.isArray(data) ? (data as PasskeyItem[]) : [])
    } catch {
      setPasskeys([])
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function handleAdd() {
    setError(null)
    setIsAdding(true)
    const result = await authClient.passkey.addPasskey({
      name: 'Nova passkey',
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsAdding(false)
      return
    }
    await load()
    setIsAdding(false)
  }

  async function handleDelete(id: string) {
    setError(null)
    const result = await authClient.passkey.deletePasskey({ id })
    if (result?.error) {
      setError(mapAuthError(result.error))
      return
    }
    setPasskeys((prev) => prev?.filter((p) => p.id !== id) ?? null)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Passkeys</CardTitle>
        <CardDescription>
          Gerencie chaves biométricas para login sem senha.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {passkeys === null ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : passkeys.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma passkey registrada.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {passkeys.map((pk) => (
              <li
                key={pk.id}
                className="flex items-center justify-between rounded-md border border-border bg-muted/30 p-3"
              >
                <div className="flex items-center gap-3">
                  <Fingerprint className="h-4 w-4 text-muted-foreground" />
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">
                      {pk.name ?? 'Passkey'}
                    </span>
                    {pk.deviceType && (
                      <span className="text-xs text-muted-foreground">
                        {pk.deviceType}
                      </span>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(pk.id)}
                  aria-label="Remover passkey"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </CardContent>
      <CardFooter className="justify-end">
        <Button variant="outline" onClick={handleAdd} disabled={isAdding}>
          <Fingerprint className="mr-2 h-4 w-4" />
          {isAdding ? 'Registrando…' : 'Adicionar passkey'}
        </Button>
      </CardFooter>
    </Card>
  )
}
