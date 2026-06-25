import { useRouter } from 'next/router'
import { useEffect } from 'react'
import { DangerSection } from '~/components/settings/danger-section'
import { LinkedAccountsSection } from '~/components/settings/linked-accounts-section'
import { ProfileSection } from '~/components/settings/profile-section'
import { SecuritySection } from '~/components/settings/security-section'
import { SessionsSection } from '~/components/settings/sessions-section'
import { Skeleton } from '~/components/ui/skeleton'
import { useSession } from '~/lib/auth-client'
import type { NextPageWithLayout } from './_app'
// @extras:settings-imports

const SettingsPage: NextPageWithLayout = () => {
  const router = useRouter()
  const { data: session, isPending } = useSession()

  useEffect(() => {
    if (!isPending && !session) router.replace('/login')
  }, [isPending, session, router])

  if (isPending || !session) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6 py-8">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 py-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Configurações</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie sua conta, segurança e sessões ativas.
        </p>
      </header>

      <ProfileSection user={session.user} />
      <SecuritySection />
      <LinkedAccountsSection />
      {/* @extras:settings-sections */}
      <SessionsSection currentSessionId={session.session.id} />
      <DangerSection />
    </div>
  )
}

export default SettingsPage
