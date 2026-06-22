---
description: Plugin organization() do BetterAuth no contexto tRPC - multi-tenant com members, invitations, roles owner/admin/member, orgProcedure. Use quando projeto tem múltiplas organizações, convites por email, ou procedures org-scoped.
---

# BetterAuth Organization — Multi-tenant (tRPC)

Plugin oficial BetterAuth que adiciona organizations, members, invitations e o conceito de "active organization" na sessão.

## Quando usar

- App multi-tenant onde cada user pertence a uma ou mais orgs
- Recursos escopados por org (produtos da org X não aparecem para users da org Y)
- Convites de membro por email com fluxo de aceite

## Setup no `auth.ts`

```ts
import { organization } from 'better-auth/plugins'
import { FROM_EMAIL, resend } from '~/lib/email'
import { env } from '~/server/env'

export const auth = betterAuth({
  // ... outras configs
  plugins: [
    organization({
      allowUserToCreateOrganization: async (user) => {
        return (user.role as string) === 'admin'
      },
      sendInvitationEmail: async (data) => {
        const inviteLink = `${env.APP_URL}/invite/${data.id}`

        try {
          await resend.emails.send({
            from: FROM_EMAIL,
            to: data.email,
            subject: `You were invited to ${data.organization.name}`,
            html: `
              <p>You were invited to join <strong>${data.organization.name}</strong>.</p>
              <p><a href="${inviteLink}">Accept invitation</a></p>
            `,
          })
        } catch (error) {
          console.error('Failed to send invitation:', error)
          if (env.NODE_ENV === 'production') throw error
        }
      },
    }),
    // ... outros plugins
  ],
})
```

## Roles em multi-tenant

Quando `organization()` ativo, roles relevantes são **por organização**:

| Role | Permissões |
|---|---|
| `owner` | Tudo (incluindo deletar a org) |
| `admin` | Gerenciar members, invitations, settings |
| `member` | Acesso aos recursos da org |

**Diferentes** das `user/manager/admin` do plugin `admin()`. Coexistem:

- `users.role` (`'user' | 'manager' | 'admin'`) — permissões globais (ex: criar org)
- `members.role` (`'owner' | 'admin' | 'member'`) — permissões dentro de uma org

Nas procedures:

- `adminProcedure` quando regra é por **role global** (`user.role`)
- `orgProcedure` quando regra é por **org ativa**. Checks de role dentro da org ficam no use case (ex: `if (member.role !== 'owner') throw ...`)

## Tabelas Drizzle adicionadas

`organizations`, `members`, `invitations`. Ver skill `auth-schemas`.

## Sessão e org ativa

Após login, sessão contém:

```ts
session.session.activeOrganizationId  // string | null
```

Frontend muda via `authClient.organization.setActive({ organizationId })`. Backend lê via middleware `orgProcedure`.

## orgProcedure (procedures org-scoped)

Definida no `src/server/trpc.ts` (skill `trpc-auth-middleware`). Garante:

1. Sessão válida
2. `session.activeOrganizationId` existe
3. Injeta `ctx.organization: { id }` no contexto

```ts
export const productRouter = router({
  create: orgProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100).describe('Nome do produto'),
        sku: z.string().min(1).max(50).describe('SKU único na org'),
        priceInCents: z.number().int().positive().describe('Preço em centavos'),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const useCase = makeCreateProductUseCase()
      return useCase.execute({
        organizationId: ctx.organization.id,  // ← do contexto, nunca do body
        ...input,
      })
    }),
})
```

**Regra:** `organizationId` **nunca** vem do input — sempre do `ctx.organization.id`. Cliente não escolhe org no payload.

## Use case multi-tenant pattern

```ts
export class CreateProductUseCase {
  constructor(private productsRepository: ProductsRepository) {}

  async execute({ organizationId, name, sku, priceInCents }: CreateProductRequest) {
    const existing = await this.productsRepository.findByOrganizationAndSku(
      organizationId, sku,
    )
    if (existing) throw new ProductAlreadyExistsError(sku)

    const product = await this.productsRepository.create({
      organizationId, name, sku, priceInCents,
    })
    return { product }
  }
}
```

Repositories filtram **sempre** por `organizationId`. `findById` deve validar org match (ou retornar `null` se não bater).

## Convites — fluxo

1. Admin/owner no frontend → `authClient.organization.inviteMember({ email, role })`
2. BetterAuth chama callback `sendInvitationEmail` com `{ id, email, organization, role, ... }`
3. Email com link `${APP_URL}/invite/{id}`
4. Convidado abre o link no frontend
5. Frontend chama procedure pública `publicInvite.byId({ id })` (ver `roles-authorization`) → mostra "você foi convidado pra X"
6. Se já tem conta, `authClient.organization.acceptInvitation({ id })`. Senão, signup-via-invite + accept

A procedure pública `publicInvite.byId` é **custom** (não vem do BetterAuth). Retorna payload mínimo (organizationName, role, expiresAt) — sem `inviterId`. Ver skill `roles-authorization` (Public procedure pattern).

## Setup mandatório de 2FA (gate)

Quando `twoFactor()` ou `passkey()` ativos, frontend deve forçar setup de 2FA antes do user acessar qualquer procedure org-scoped:

```tsx
// _app.tsx (frontend)
const { data: session } = authClient.useSession()
const needsTwoFactorSetup =
  session?.user.twoFactorEnabled === false &&
  router.pathname !== '/setup-2fa'

if (needsTwoFactorSetup) router.replace('/setup-2fa')
```

Backend: procedures que mexem com dados sensíveis (regenerar backup codes, deletar passkey) usam `twoFactorProcedure` em vez de `protectedProcedure`.

## Regras

- `organizationId` **sempre** vem da sessão via `orgProcedure` — nunca do input
- Repositories de entidades multi-tenant **sempre** filtram por `organizationId` em todos os métodos
- Procedures que listam recursos da org usam `orgProcedure`. Procedures globais (admin) usam `adminProcedure`
- Verificações de role dentro da org (`owner` vs `admin` vs `member`) ficam no use case, não no middleware
- `sendInvitationEmail` callback usa Resend. Se falhar em prod, lançar — log local em dev
- Procedure pública `publicInvite.byId` retorna payload mínimo (sem `inviterId`)

## Auth-reviewer checks

- Procedure multi-tenant sem `orgProcedure` (recebe `organizationId` no input) → ERRO
- Use case multi-tenant aceitando `organizationId` no input mas procedure não usa `orgProcedure` → ERRO
- Repository multi-tenant com método sem filtro por `organizationId` → ERRO
- Procedure pública de invitation expondo `inviterId` ou `userId` → ERRO
- Frontend sem gate de 2FA quando `twoFactor()`/`passkey()` ativos → AVISO
