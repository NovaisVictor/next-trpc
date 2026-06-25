import { useState } from 'react'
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
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'
import { refreshSession } from '~/lib/org-session'

/**
 * Derives a URL-safe slug from a free-text name: lowercased, accents stripped,
 * non-alphanumeric runs collapsed to single hyphens, trimmed.
 */
function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

interface CreateOrganizationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: () => void
}

export function CreateOrganizationDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateOrganizationDialogProps) {
  const [name, setName] = useState('')
  // `null` means "follow the name"; a string means the user edited it manually.
  const [slugOverride, setSlugOverride] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const slug = slugOverride ?? slugify(name)

  function reset() {
    setName('')
    setSlugOverride(null)
    setError(null)
    setIsPending(false)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (name.trim().length === 0 || slug.length === 0) {
      setError('Informe um nome e um slug válidos.')
      return
    }

    setIsPending(true)

    // Best-effort slug availability check: a failure here is non-fatal — the
    // create call below is the source of truth and will surface conflicts.
    const slugCheck = await authClient.organization.checkSlug({ slug })
    if (slugCheck?.error) {
      setError(mapAuthError(slugCheck.error))
      setIsPending(false)
      return
    }

    const created = await authClient.organization.create({ name, slug })
    if (created?.error) {
      setError(mapAuthError(created.error))
      setIsPending(false)
      return
    }

    const organizationId = created.data?.id
    if (organizationId) {
      await authClient.organization.setActive({ organizationId })
      await refreshSession()
    }

    reset()
    onOpenChange(false)
    onCreated?.()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Criar organização</DialogTitle>
          <DialogDescription>
            Defina um nome e um identificador único (slug).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="org-name">Nome</Label>
            <Input
              id="org-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Minha empresa"
              autoComplete="off"
              required
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="org-slug">Slug</Label>
            <Input
              id="org-slug"
              name="slug"
              value={slug}
              onChange={(event) => setSlugOverride(slugify(event.target.value))}
              placeholder="minha-empresa"
              autoComplete="off"
              required
              disabled={isPending}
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
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Criando…' : 'Criar organização'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
