import { ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/router'
import { useState } from 'react'
import { TwoFactorSetupDialog } from '~/components/two-factor-setup-dialog'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import type { NextPageWithLayout } from './_app'

/**
 * Post-signup landing (2FA combo only): the sign-up redirect points here so a
 * new account is nudged to enable 2FA. Entirely skippable — "Pular" and closing
 * the dialog both continue to the app.
 */
const WelcomePage: NextPageWithLayout = () => {
  const router = useRouter()
  const [setupOpen, setSetupOpen] = useState(false)

  function handleSetupChange(open: boolean) {
    setSetupOpen(open)
    // Closed (finished or dismissed) — continue into the app.
    if (!open) router.push('/')
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Proteja sua conta</CardTitle>
          <CardDescription>
            Ative a verificação em duas etapas para uma camada extra de
            segurança. Você pode configurar agora ou depois em Configurações.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Button className="w-full" onClick={() => setSetupOpen(true)}>
            Configurar agora
          </Button>
        </CardContent>

        <CardFooter>
          <button
            type="button"
            className="mx-auto text-sm text-muted-foreground underline-offset-4 hover:underline"
            onClick={() => router.push('/')}
          >
            Pular por enquanto
          </button>
        </CardFooter>
      </Card>

      <TwoFactorSetupDialog open={setupOpen} onOpenChange={handleSetupChange} />
    </div>
  )
}

export default WelcomePage
