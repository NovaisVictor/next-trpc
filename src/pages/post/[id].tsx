import { ArrowLeft } from 'lucide-react'
import NextError from 'next/error'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Skeleton } from '~/components/ui/skeleton'
import type { NextPageWithLayout } from '~/pages/_app'
import type { RouterOutput } from '~/utils/trpc'
import { trpc } from '~/utils/trpc'

type PostByIdOutput = RouterOutput['post']['byId']

interface PostItemProps {
  post: PostByIdOutput
}

function PostItem({ post }: PostItemProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-3xl">{post.title}</CardTitle>
        <CardDescription>
          por {post.authorName ?? 'Anônimo'} ·{' '}
          {post.createdAt.toLocaleDateString('pt-BR', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="whitespace-pre-wrap break-words text-base leading-relaxed">
          {post.text}
        </p>
      </CardContent>
    </Card>
  )
}

const PostViewPage: NextPageWithLayout = () => {
  const id = useRouter().query.id as string
  const postQuery = trpc.post.byId.useQuery({ id })

  if (postQuery.error) {
    return (
      <NextError
        title={postQuery.error.message}
        statusCode={postQuery.error.data?.httpStatus ?? 500}
      />
    )
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Button variant="ghost" size="sm" asChild className="self-start">
        <Link href="/">
          <ArrowLeft className="mr-1 h-4 w-4" />
          Voltar
        </Link>
      </Button>

      {postQuery.status !== 'success' ? (
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-32 w-full" />
          </CardContent>
        </Card>
      ) : (
        <PostItem post={postQuery.data} />
      )}
    </div>
  )
}

export default PostViewPage
