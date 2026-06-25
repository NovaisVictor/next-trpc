import { Trash2, UserPlus } from 'lucide-react'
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
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'

type MemberItem = {
  id: string
  userId: string
  role: string
  user?: { name?: string | null; email?: string | null } | null
}

type InviteRole = 'member' | 'admin'

// Roles allowed to manage members (invite/remove/update). Plain members can
// only view the roster.
const MANAGEMENT_ROLES = new Set(['owner', 'admin'])

export function MembersSection() {
  const { data: activeOrganization, isPending: orgPending } =
    authClient.useActiveOrganization()
  const [members, setMembers] = useState<MemberItem[] | null>(null)
  const [currentRole, setCurrentRole] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<InviteRole>('member')
  const [isInviting, setIsInviting] = useState(false)
  const [inviteSent, setInviteSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const organizationId = activeOrganization?.id ?? null

  const load = useCallback(async () => {
    if (!organizationId) {
      setMembers(null)
      return
    }
    setError(null)

    const [membersResult, roleResult] = await Promise.all([
      authClient.organization.listMembers({ query: { organizationId } }),
      authClient.organization.getActiveMemberRole({
        query: { organizationId },
      }),
    ])

    if (membersResult?.error) {
      setError(mapAuthError(membersResult.error))
      setMembers([])
      return
    }
    setMembers((membersResult.data?.members ?? []) as MemberItem[])
    setCurrentRole(roleResult?.data?.role ?? null)
  }, [organizationId])

  useEffect(() => {
    load()
  }, [load])

  const canManage = currentRole ? MANAGEMENT_ROLES.has(currentRole) : false

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!organizationId) return
    setError(null)
    setInviteSent(false)
    setIsInviting(true)

    const result = await authClient.organization.inviteMember({
      email: inviteEmail,
      role: inviteRole,
      organizationId,
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsInviting(false)
      return
    }

    setInviteEmail('')
    setInviteRole('member')
    setInviteSent(true)
    setIsInviting(false)
    await load()
  }

  async function handleRemove(memberId: string) {
    if (!organizationId) return
    setError(null)
    const result = await authClient.organization.removeMember({
      memberIdOrEmail: memberId,
      organizationId,
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      return
    }
    setMembers((prev) => prev?.filter((m) => m.id !== memberId) ?? null)
  }

  async function handleRoleChange(memberId: string, role: string) {
    if (!organizationId) return
    setError(null)
    const result = await authClient.organization.updateMemberRole({
      memberId,
      role,
      organizationId,
    })
    if (result?.error) {
      setError(mapAuthError(result.error))
      return
    }
    setMembers(
      (prev) =>
        prev?.map((m) => (m.id === memberId ? { ...m, role } : m)) ?? null,
    )
  }

  if (orgPending) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Membros</CardTitle>
          <CardDescription>Carregando…</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  // Guard: a member with no active organization has nothing to manage here.
  if (!organizationId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Membros</CardTitle>
          <CardDescription>
            Selecione ou crie uma organização para gerenciar membros.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Membros</CardTitle>
        <CardDescription>
          Pessoas com acesso a {activeOrganization?.name}.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {members === null ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum membro.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded-md border border-border bg-muted/30 p-3"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">
                    {m.user?.name ?? m.user?.email ?? m.userId}
                  </span>
                  {m.user?.email && (
                    <span className="text-xs text-muted-foreground">
                      {m.user.email}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {canManage && m.role !== 'owner' ? (
                    <select
                      className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                      value={m.role}
                      onChange={(event) =>
                        handleRoleChange(m.id, event.target.value)
                      }
                      aria-label="Papel do membro"
                    >
                      <option value="member">Membro</option>
                      <option value="admin">Admin</option>
                    </select>
                  ) : (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                      {m.role}
                    </span>
                  )}
                  {canManage && m.role !== 'owner' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemove(m.id)}
                      aria-label="Remover membro"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {inviteSent && (
          <p className="text-sm text-muted-foreground" role="status">
            Convite enviado.
          </p>
        )}
      </CardContent>

      {canManage && (
        <CardFooter>
          <form
            onSubmit={handleInvite}
            className="flex w-full flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="invite-email">Convidar por email</Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="pessoa@exemplo.com"
                autoComplete="off"
                required
                disabled={isInviting}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="invite-role">Papel</Label>
              <select
                id="invite-role"
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={inviteRole}
                onChange={(event) =>
                  setInviteRole(event.target.value as InviteRole)
                }
                disabled={isInviting}
              >
                <option value="member">Membro</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <Button type="submit" disabled={isInviting}>
              <UserPlus className="mr-2 h-4 w-4" />
              {isInviting ? 'Convidando…' : 'Convidar'}
            </Button>
          </form>
        </CardFooter>
      )}
    </Card>
  )
}
