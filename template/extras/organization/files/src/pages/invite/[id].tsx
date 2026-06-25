import { useRouter } from 'next/router'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { authClient, useSession } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'
import { refreshSession } from '~/lib/org-session'
import type { NextPageWithLayout } from '../_app'

type InvitationInfo = {
  organizationName?: string | null
  status?: string
}

const InvitePage: NextPageWithLayout = () => {
  const router = useRouter()
  const { data: session, isPending: sessionPending } = useSession()

  const id = typeof router.query.id === 'string' ? router.query.id : null

  const [invitation, setInvitation] = useState<InvitationInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)

  const loadInvitation = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    const result = await authClient.organization.getInvitation({
      query: { id },
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setInvitation(null)
      setLoading(false)
      return
    }
    setInvitation((result.data ?? null) as InvitationInfo | null)
    setLoading(false)
  }, [id])

  useEffect(() => {
    // Only fetch the invitation once authenticated: `get-invitation` requires a
    // session. Logged-out visitors get the sign-in prompt instead.
    if (!router.isReady || sessionPending) return
    if (!session) {
      setLoading(false)
      return
    }
    loadInvitation()
  }, [router.isReady, sessionPending, session, loadInvitation])

  async function handleAccept() {
    if (!id) return
    setBusy(true)
    setError(null)
    const result = await authClient.organization.acceptInvitation({
      invitationId: id,
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setBusy(false)
      return
    }
    const organizationId = result.data?.invitation?.organizationId
    if (organizationId) {
      await authClient.organization.setActive({ organizationId })
    }
    await refreshSession()
    setAccepted(true)
    setBusy(false)
  }

  async function handleReject() {
    if (!id) return
    setBusy(true)
    setError(null)
    const result = await authClient.organization.rejectInvitation({
      invitationId: id,
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setBusy(false)
      return
    }
    router.push('/')
  }

  function content() {
    if (!router.isReady || sessionPending || loading) {
      return (
        <CardContent>
          <p className="text-sm text-muted-foreground">Carregando convite…</p>
        </CardContent>
      )
    }

    if (!id) {
      return (
        <CardContent>
          <p className="text-sm text-destructive" role="alert">
            Convite inválido.
          </p>
        </CardContent>
      )
    }

    if (!session) {
      return (
        <>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Entre na sua conta para visualizar e aceitar este convite.
            </p>
          </CardContent>
          <CardFooter>
            <Button asChild className="w-full">
              <a href={`/login?callbackUrl=/invite/${id}`}>Entrar</a>
            </Button>
          </CardFooter>
        </>
      )
    }

    if (accepted) {
      return (
        <>
          <CardContent>
            <p className="text-sm text-muted-foreground" role="status">
              Convite aceito. Você agora faz parte da organização.
            </p>
          </CardContent>
          <CardFooter>
            <Button asChild className="w-full">
              <a href="/settings">Ir para configurações</a>
            </Button>
          </CardFooter>
        </>
      )
    }

    if (error || !invitation) {
      return (
        <>
          <CardContent>
            <p className="text-sm text-destructive" role="alert">
              {error ?? 'Convite não encontrado, expirado ou já utilizado.'}
            </p>
          </CardContent>
          <CardFooter>
            <Button asChild variant="outline" className="w-full">
              <a href="/">Voltar ao início</a>
            </Button>
          </CardFooter>
        </>
      )
    }

    return (
      <>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Você foi convidado para participar de{' '}
            <strong>{invitation.organizationName ?? 'uma organização'}</strong>.
          </p>
          {error && (
            <p className="mt-3 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </CardContent>
        <CardFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={handleReject}
            disabled={busy}
            className="flex-1"
          >
            Recusar
          </Button>
          <Button onClick={handleAccept} disabled={busy} className="flex-1">
            {busy ? 'Processando…' : 'Aceitar'}
          </Button>
        </CardFooter>
      </>
    )
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Convite</CardTitle>
          <CardDescription>
            Convite para participar de uma organização.
          </CardDescription>
        </CardHeader>
        {content()}
      </Card>
    </div>
  )
}

export default InvitePage
