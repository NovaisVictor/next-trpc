import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { authClient, useSession } from '~/lib/auth-client'
import { refreshSession } from '~/lib/org-session'
import { CreateOrganizationDialog } from './create-organization-dialog'

export function OrgSwitcher() {
  const { data: session, isPending: sessionPending } = useSession()
  const { data: organizations, isPending: orgsPending } =
    authClient.useListOrganizations()
  const { data: activeOrganization } = authClient.useActiveOrganization()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [switching, setSwitching] = useState(false)

  // Anonymous visitors never see the switcher.
  if (sessionPending || !session) return null

  async function handleSelect(organizationId: string) {
    if (organizationId === activeOrganization?.id) return
    setSwitching(true)
    await authClient.organization.setActive({ organizationId })
    await refreshSession()
    setSwitching(false)
  }

  const hasOrgs = (organizations?.length ?? 0) > 0

  // No organizations yet: a single call-to-action instead of a dropdown.
  if (!orgsPending && !hasOrgs) {
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Criar organização
        </Button>
        <CreateOrganizationDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
        />
      </>
    )
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="max-w-[12rem]"
            disabled={switching}
            aria-label="Trocar organização"
          >
            <Building2 className="mr-2 h-4 w-4 shrink-0" />
            <span className="truncate">
              {activeOrganization?.name ?? 'Selecionar organização'}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Organizações</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {organizations?.map((org) => (
            <DropdownMenuItem key={org.id} onClick={() => handleSelect(org.id)}>
              <span className="truncate">{org.name}</span>
              {org.id === activeOrganization?.id && (
                <Check className="ml-auto h-4 w-4" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Criar organização
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateOrganizationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  )
}
