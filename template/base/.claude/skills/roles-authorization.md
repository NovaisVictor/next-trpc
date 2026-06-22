---
description: Padrões de autorização e roles com BetterAuth admin plugin no tRPC. Use quando precisar implementar controle de acesso, verificar permissões, proteger procedures por role, ou tomar decisões sobre separação de procedures por nível de acesso.
---

# Roles e Autorização (tRPC)

> **Single-tenant** (este skill): roles globais `user/manager/admin` em `users.role` (plugin `admin()`).
> **Multi-tenant** (skill `organization-plugin`): roles por org `owner/admin/member` em `members.role` (plugin `organization()`).
> Em projetos multi-tenant, as duas coexistem.

## Roles (single-tenant)

| Role | Nível | Acesso |
|---|---|---|
| `user` | 0 | Recursos próprios |
| `manager` | 1 | Recursos do time + próprios |
| `admin` | 2 | Tudo |

Campo `role` em `users`, gerenciado pelo plugin `admin()`. Default `'user'`.

## Hierarquia

Verificação por nível numérico. `managerProcedure` aceita manager (1) e admin (2), rejeita user (0).

```
admin  ≥ manager ≥ user
```

## Padrão de proteção

```ts
// Público
publicProcedure.query(...)

// Qualquer autenticado
protectedProcedure.query(...)

// Manager ou superior
managerProcedure.query(...)

// Apenas admin
adminProcedure.mutation(...)
```

Ver skill `trpc-auth-middleware` para definição.

## Procedures separadas por role (recomendado)

Quando roles diferentes precisam de dados diferentes, **criar procedures separadas com use cases separados**:

```ts
export const userRouter = router({
  // Dados públicos / mínimos
  publicProfile: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(getPublicProfile),

  // Próprio user (qualquer autenticado)
  me: protectedProcedure.query(getCurrentUser),

  // Detalhes administrativos completos
  fullDetails: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(getUserFullDetails),

  // Lista para gestão
  teamMembers: managerProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100) }))
    .query(listTeamMembers),
})
```

## Regras

- Nunca `if (role === 'admin')` dentro de use case — criar procedures + use cases separados
- Controle de acesso binário: tem permissão ou não (401/403)
- `UNAUTHORIZED` = sem session válida
- `FORBIDDEN` = autenticado mas role insuficiente
- Procedures públicas simplesmente usam `publicProcedure`
- `ctx.user` e `ctx.session` disponíveis em todas protected
- Mudar role via API admin: `auth.api.setRole({ userId, role })`

## Acessar user em use cases

`ctx.user.id` vem do contexto e é passado como input do use case:

```ts
createProduct: protectedProcedure
  .input(createProductSchema)
  .mutation(async ({ input, ctx }) => {
    const useCase = makeCreateProductUseCase()
    return useCase.execute({
      ...input,
      userId: ctx.user.id, // ← vem do ctx
    })
  })
```

Use case nunca acessa session/auth diretamente — recebe IDs via input.

## Public procedure pattern (data minimization)

Procedures públicas (invite links, share, magic-link confirm) usam `publicProcedure`. Mesmo assim — **tier de menor confiança**. UUIDs imprevisíveis não bastam.

Regras:

- **Naming explícito**: `publicProfile`, `publicInvite`, etc. — ou prefix `public.*`
- **Payload mínimo**: nunca expor `inviterId`, `userId`, `organizationId` ou campos não estritamente necessários para a tela pública
- **Sem listagem**: aceitar apenas ID/token específico — nunca enumerar
- **Rate limit** se possível (especialmente endpoints que validam tokens)

Exemplo:

```ts
// ❌ Vaza dados
publicInvite: publicProcedure
  .input(z.object({ id: z.string().uuid() }))
  .query(async ({ input }) => {
    return db.query.invitations.findFirst({ where: eq(invitations.id, input.id) })
    // retorna inviterId, organizationId, tudo
  })

// ✅ Payload mínimo
publicInvite: publicProcedure
  .input(z.object({ id: z.string().uuid().describe('Token do convite') }))
  .query(async ({ input }) => {
    const useCase = makeGetPublicInviteUseCase()
    const { invite } = await useCase.execute({ id: input.id })
    return {
      organizationName: invite.organizationName,
      role: invite.role,
      expiresAt: invite.expiresAt,
    }
  })
```

## Multi-tenant: roles `owner/admin/member`

Quando `organization()` ativo, **roles relevantes mudam**:

| Contexto | Roles | Tabela | Procedure |
|---|---|---|---|
| Single-tenant (global) | `user/manager/admin` | `users.role` | `adminProcedure` |
| Multi-tenant (org-scoped) | `owner/admin/member` | `members.role` | `orgProcedure` + check no use case |

Coexistem:

- `user.role` é **global** (controla quem pode criar org, p. ex.)
- `member.role` é **por org** (owner/admin gerencia members; member só consome)

Em procedures multi-tenant, verificação de role dentro da org acontece **no use case** (não no middleware):

```ts
async execute({ organizationId, userId }: DeleteOrgRequest) {
  const member = await this.membersRepository.findByOrgAndUser(organizationId, userId)
  if (member?.role !== 'owner') throw new ForbiddenError()
  // ...
}
```

Resumo:

| Caso | Procedure |
|---|---|
| Procedure global, qualquer autenticado | `protectedProcedure` |
| Procedure global, requer `manager`/`admin` | `managerProcedure` / `adminProcedure` |
| Procedure multi-tenant (org-scoped) | `orgProcedure` |
| Procedure sensível (exige 2FA) | `twoFactorProcedure` |
| Procedure pública | `publicProcedure` |

Ver skill `organization-plugin` para setup completo do `organization()`.
