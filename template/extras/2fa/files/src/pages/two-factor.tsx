import { ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/router'
import { useState } from 'react'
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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '~/components/ui/input-otp'
import { Label } from '~/components/ui/label'
import { authClient } from '~/lib/auth-client'
import { mapAuthError } from '~/lib/auth-errors'
import type { NextPageWithLayout } from './_app'

const TwoFactorPage: NextPageWithLayout = () => {
  const router = useRouter()
  const [mode, setMode] = useState<'totp' | 'backup'>('totp')
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totpCode, setTotpCode] = useState('')

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsPending(true)
    setError(null)

    const code =
      mode === 'totp'
        ? totpCode
        : (new FormData(event.currentTarget).get('code') as string)

    const result =
      mode === 'totp'
        ? await authClient.twoFactor.verifyTotp({ code })
        : await authClient.twoFactor.verifyBackupCode({ code })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    // verifyTotp sets the session cookie but does not refresh the short-lived
    // cookie cache, so a plain redirect would land on a page that reads the
    // stale pre-2FA cached session and looks logged out (a hard reload doesn't
    // help — the cache is still valid). Force a fresh read to repopulate it.
    await authClient.getSession({ query: { disableCookieCache: true } })

    router.push('/')
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Verificação em duas etapas</CardTitle>
          <CardDescription>
            {mode === 'totp'
              ? 'Digite o código de 6 dígitos do seu app autenticador.'
              : 'Digite um dos seus códigos de backup.'}
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            {mode === 'totp' ? (
              <div className="flex flex-col items-center gap-2">
                <Label htmlFor="code">Código de verificação</Label>
                <InputOTP
                  id="code"
                  maxLength={6}
                  value={totpCode}
                  onChange={setTotpCode}
                  disabled={isPending}
                  autoFocus
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Label htmlFor="code">Código de backup</Label>
                <Input
                  id="code"
                  name="code"
                  type="text"
                  placeholder="xxxxxxxx"
                  autoComplete="one-time-code"
                  required
                  disabled={isPending}
                />
              </div>
            )}

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button
              type="submit"
              className="w-full"
              disabled={isPending || (mode === 'totp' && totpCode.length < 6)}
            >
              {isPending ? 'Verificando…' : 'Verificar'}
            </Button>
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => {
                setMode(mode === 'totp' ? 'backup' : 'totp')
                setError(null)
                setTotpCode('')
              }}
            >
              {mode === 'totp' ? 'Usar código de backup' : 'Usar código TOTP'}
            </button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}

export default TwoFactorPage
