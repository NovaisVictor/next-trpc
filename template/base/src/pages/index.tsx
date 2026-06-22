import type { inferProcedureInput } from '@trpc/server'
import Link from 'next/link'
import { Fragment, useState } from 'react'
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
import { Skeleton } from '~/components/ui/skeleton'
import { Textarea } from '~/components/ui/textarea'
import { useSession } from '~/lib/auth-client'
import type { AppRouter } from '~/server/routers/_app'
import { trpc } from '~/utils/trpc'
import type { NextPageWithLayout } from './_app'

type AddPostInput = inferProcedureInput<AppRouter['post']['add']>

const IndexPage: NextPageWithLayout = () => {
  const { data: session, isPending: sessionPending } = useSession()
  const utils = trpc.useUtils()
  const postsQuery = trpc.post.list.useInfiniteQuery(
    { limit: 5 },
    { getNextPageParam: (lastPage) => lastPage.nextCursor },
  )

  const addPost = trpc.post.add.useMutation({
    async onSuccess() {
      await utils.post.list.invalidate()
    },
  })

  const [error, setError] = useState<string | null>(null)

  async function handleAddPost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const input: AddPostInput = {
      title: values.title as string,
      text: values.text as string,
    }
    try {
      await addPost.mutateAsync(input)
      form.reset()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao publicar')
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h1 className="text-3xl font-semibold tracking-tight">
            Posts recentes
          </h1>
          {postsQuery.status === 'pending' && (
            <span className="text-sm text-muted-foreground">Carregando…</span>
          )}
        </div>

        {postsQuery.status === 'pending' ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {postsQuery.data?.pages.map((page, index) => (
              <Fragment key={page.items[0]?.id ?? index}>
                {page.items.map((item) => (
                  <Card key={item.id} className="transition-colors hover:bg-muted/40">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-xl">
                        <Link
                          href={`/post/${item.id}`}
                          className="hover:underline"
                        >
                          {item.title}
                        </Link>
                      </CardTitle>
                      <CardDescription>
                        por {item.authorName ?? 'Anônimo'} ·{' '}
                        {item.createdAt.toLocaleDateString('pt-BR', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0 text-sm text-muted-foreground">
                      <p className="line-clamp-2">{item.text}</p>
                    </CardContent>
                  </Card>
                ))}
              </Fragment>
            ))}
          </div>
        )}

        <div className="flex justify-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => postsQuery.fetchNextPage()}
            disabled={!postsQuery.hasNextPage || postsQuery.isFetchingNextPage}
          >
            {postsQuery.isFetchingNextPage
              ? 'Carregando mais…'
              : postsQuery.hasNextPage
                ? 'Carregar mais'
                : 'Sem mais posts'}
          </Button>
        </div>
      </section>

      <section>
        {sessionPending ? (
          <Skeleton className="h-64 w-full" />
        ) : session ? (
          <Card>
            <CardHeader>
              <CardTitle>Criar post</CardTitle>
              <CardDescription>
                Publicando como{' '}
                <span className="font-medium">{session.user.name}</span>.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleAddPost}>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="title">Título</Label>
                  <Input
                    id="title"
                    name="title"
                    placeholder="Título do post"
                    required
                    maxLength={120}
                    disabled={addPost.isPending}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="text">Conteúdo</Label>
                  <Textarea
                    id="text"
                    name="text"
                    placeholder="Escreva algo…"
                    rows={6}
                    required
                    maxLength={5000}
                    disabled={addPost.isPending}
                  />
                </div>
                {error && (
                  <p className="text-sm text-destructive" role="alert">
                    {error}
                  </p>
                )}
              </CardContent>
              <CardFooter className="justify-end">
                <Button type="submit" disabled={addPost.isPending}>
                  {addPost.isPending ? 'Publicando…' : 'Publicar'}
                </Button>
              </CardFooter>
            </form>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Quer postar?</CardTitle>
              <CardDescription>
                Entre para compartilhar seus próprios posts.
              </CardDescription>
            </CardHeader>
            <CardFooter className="gap-2">
              <Button asChild>
                <Link href="/login">Entrar</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/signup">Criar conta</Link>
              </Button>
            </CardFooter>
          </Card>
        )}
      </section>
    </div>
  )
}

export default IndexPage
