Checklist TDD para backend neste projeto:

**Ordem obrigatória:**
1. [ ] Criar `src/server/routers/<entity>.test.ts` primeiro
2. [ ] Escrever os casos de teste (`add`, `byId`, `list`) usando `createCaller`
3. [ ] Rodar `pnpm test-unit` — deve falhar (red)
4. [ ] Implementar `src/server/routers/<entity>.ts`
5. [ ] Rodar `pnpm test-unit` — deve passar (green)
6. [ ] Refatorar se necessário, manter testes passando

**Template de teste:**
```ts
import type { inferProcedureInput } from '@trpc/server'
import { createContextInner } from '../context'
import type { AppRouter } from './_app'
import { createCaller } from './_app'

test('add and get <entity>', async () => {
  const ctx = await createContextInner({})
  const caller = createCaller(ctx)
  const input: inferProcedureInput<AppRouter['<entity>']['add']> = { /* campos */ }
  const item = await caller.<entity>.add(input)
  const byId = await caller.<entity>.byId({ id: item.id })
  expect(byId).toMatchObject(input)
})
```

**Nunca mockar o banco.** Testes de integração com DB real (`.env` carregado via `tsx --env-file .env`).
