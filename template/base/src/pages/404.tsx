import Link from 'next/link'
import { Button } from '~/components/ui/button'

export default function Custom404() {
  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center gap-6 text-center">
      <div className="flex flex-col gap-2">
        <h1 className="text-8xl font-bold tracking-tighter">404</h1>
        <h2 className="text-2xl font-semibold text-muted-foreground">
          Página não encontrada
        </h2>
      </div>
      <Button asChild>
        <Link href="/">Voltar para o início</Link>
      </Button>
    </div>
  )
}
