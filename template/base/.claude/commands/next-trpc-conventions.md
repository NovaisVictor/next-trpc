Lembre as convenções deste projeto antes de começar qualquer tarefa:

1. **Arquivos**: sempre kebab-case (`user-profile.tsx`, `use-auth.ts`)
2. **Backend TDD**: todo router tRPC precisa de `*.test.ts` co-localizado usando `createCaller`
3. **React Query**: sempre via hooks tRPC — nunca `fetch` direto
4. **Zod**: schemas ricos com `.describe()`, `.min()`, `.max()`, `.email()` etc. em todas as procedures
5. **Props de componente**: `interface ComponentNameProps {}` — não `type`
6. **Drizzle schema**: uma entidade por arquivo, exports `$inferSelect`/`$inferInsert`, snake_case no DB
7. **Barrel**: ao criar schema ou router, atualizar o arquivo de índice correspondente

Consulte o `CLAUDE.md` na raiz para exemplos de código de cada convenção.
