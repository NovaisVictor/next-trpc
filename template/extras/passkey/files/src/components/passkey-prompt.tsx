import { Fingerprint } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'
import { mapAuthError } from '~/lib/auth-errors'
import { authClient, useSession } from '~/lib/auth-client'

const DISMISS_KEY = 'passkey-prompt-dismissed'

export function PasskeyPrompt() {
  const { data: session } = useSession()
  const [open, setOpen] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!session?.user) return

    const dismissedFor = localStorage.getItem(DISMISS_KEY)
    if (dismissedFor === session.user.id) return

    let cancelled = false
    fetch('/api/auth/passkey/list-user-passkeys', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : []))
      .then((passkeys: unknown[]) => {
        if (cancelled) return
        if (Array.isArray(passkeys) && passkeys.length === 0) {
          setOpen(true)
        } else {
          localStorage.setItem(DISMISS_KEY, session.user.id)
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [session?.user])

  function dismiss() {
    if (session?.user) localStorage.setItem(DISMISS_KEY, session.user.id)
    setOpen(false)
  }

  async function handleAdd() {
    if (!session?.user) return
    setIsPending(true)
    setError(null)

    const result = await authClient.passkey.addPasskey({
      name: `passkey de ${session.user.name}`,
    })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    localStorage.setItem(DISMISS_KEY, session.user.id)
    setIsPending(false)
    setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Fingerprint className="h-6 w-6 text-primary" />
          </div>
          <DialogTitle>Entre mais rápido na próxima</DialogTitle>
          <DialogDescription>
            Adicione uma passkey neste dispositivo. Sem precisar do link mágico
            — entre com biometria ou PIN do dispositivo.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={dismiss} disabled={isPending}>
            Talvez depois
          </Button>
          <Button onClick={handleAdd} disabled={isPending}>
            <Fingerprint className="mr-2 h-4 w-4" />
            {isPending ? 'Registrando…' : 'Adicionar passkey'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
