import { Copy, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '~/components/ui/input-otp'
import { Label } from '~/components/ui/label'
import { mapAuthError } from '~/lib/auth-errors'
import { authClient } from '~/lib/auth-client'
import { trpc } from '~/utils/trpc'

interface TwoFactorSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type Step =
  | 'loading'
  | 'set-password'
  | 'password'
  | 'verify'
  | 'backup-codes'

type AccountListItem = { providerId?: string; provider?: string }

async function fetchHasPassword(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/list-accounts', {
      credentials: 'include',
    })
    if (!res.ok) return false
    const accounts: unknown = await res.json()
    if (!Array.isArray(accounts)) return false
    return (accounts as AccountListItem[]).some(
      (a) => a.providerId === 'credential' || a.provider === 'credential',
    )
  } catch {
    return false
  }
}

export function TwoFactorSetupDialog({
  open,
  onOpenChange,
}: TwoFactorSetupDialogProps) {
  const [step, setStep] = useState<Step>('loading')
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totpURI, setTotpURI] = useState<string | null>(null)
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [code, setCode] = useState('')
  const setPasswordMutation = trpc.auth.setPassword.useMutation()

  useEffect(() => {
    if (!open) return
    setStep('loading')
    setError(null)
    setTotpURI(null)
    setBackupCodes([])
    setCode('')

    fetchHasPassword().then((hasPassword) => {
      setStep(hasPassword ? 'password' : 'set-password')
    })
  }, [open])

  useEffect(() => {
    if (step !== 'verify') setCode('')
  }, [step])

  async function enableWithPassword(password: string) {
    const result = await authClient.twoFactor.enable({ password })

    if (result?.error) {
      throw new Error(mapAuthError(result.error))
    }

    const data = result?.data as
      | { totpURI?: string; backupCodes?: string[] }
      | undefined

    setTotpURI(data?.totpURI ?? null)
    setBackupCodes(data?.backupCodes ?? [])
    setStep('verify')
  }

  async function handleSetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsPending(true)

    const formData = new FormData(event.currentTarget)
    const newPassword = formData.get('newPassword') as string
    const confirmPassword = formData.get('confirmPassword') as string

    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem')
      setIsPending(false)
      return
    }
    if (newPassword.length < 8) {
      setError('Mínimo 8 caracteres')
      setIsPending(false)
      return
    }

    try {
      await setPasswordMutation.mutateAsync({ newPassword })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Falha ao definir senha',
      )
      setIsPending(false)
      return
    }

    try {
      await enableWithPassword(newPassword)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao ativar 2FA')
    } finally {
      setIsPending(false)
    }
  }

  async function handlePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsPending(true)

    const password = new FormData(event.currentTarget).get('password') as string

    try {
      await enableWithPassword(password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao ativar 2FA')
    } finally {
      setIsPending(false)
    }
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsPending(true)

    const result = await authClient.twoFactor.verifyTotp({ code })

    if (result?.error) {
      setError(mapAuthError(result.error))
      setIsPending(false)
      return
    }

    setStep('backup-codes')
    setIsPending(false)
  }

  const qrSrc = totpURI
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(totpURI)}`
    : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {step === 'loading' && 'Carregando…'}
            {step === 'set-password' && 'Defina uma senha primeiro'}
            {step === 'password' && 'Ativar verificação em duas etapas'}
            {step === 'verify' && 'Escaneie o QR e verifique'}
            {step === 'backup-codes' && 'Salve seus códigos de backup'}
          </DialogTitle>
          <DialogDescription>
            {step === 'set-password' &&
              'Sua conta ainda não tem senha. Crie uma para ativar o 2FA — necessária para reautenticação.'}
            {step === 'password' && 'Confirme sua senha para iniciar o setup.'}
            {step === 'verify' &&
              'Escaneie com um app autenticador e digite o código de 6 dígitos.'}
            {step === 'backup-codes' &&
              'Guarde em local seguro. Cada código pode ser usado uma vez caso perca seu dispositivo.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'loading' && (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Verificando conta…
          </div>
        )}

        {step === 'set-password' && (
          <form onSubmit={handleSetPassword} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="newPassword">Nova senha</Label>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                disabled={isPending}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="confirmPassword">Confirmar senha</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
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
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Configurando…' : 'Definir senha e continuar'}
              </Button>
            </DialogFooter>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={handlePassword} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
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
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Configurando…' : 'Continuar'}
              </Button>
            </DialogFooter>
          </form>
        )}

        {step === 'verify' && (
          <form onSubmit={handleVerify} className="flex flex-col gap-6">
            {qrSrc && (
              <div className="flex justify-center">
                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-border">
                  <img
                    src={qrSrc}
                    alt="2FA QR code"
                    width={180}
                    height={180}
                  />
                </div>
              </div>
            )}

            {totpURI && (
              <details className="group rounded-md border border-border bg-muted/30 px-3 py-2 text-xs">
                <summary className="cursor-pointer select-none text-muted-foreground">
                  Não consegue escanear? Insira a chave manualmente
                </summary>
                <code className="mt-2 block break-all rounded bg-background p-2 font-mono">
                  {decodeURIComponent(totpURI).match(/secret=([^&]+)/)?.[1] ??
                    totpURI}
                </code>
              </details>
            )}

            <div className="flex flex-col items-center gap-3">
              <Label htmlFor="code" className="text-sm font-medium">
                Código de verificação
              </Label>
              <InputOTP
                id="code"
                maxLength={6}
                value={code}
                onChange={setCode}
                disabled={isPending}
                autoFocus
                containerClassName="gap-3"
              >
                <InputOTPGroup className="gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <InputOTPSlot
                      key={i}
                      index={i}
                      className="h-12 w-12 rounded-md border text-lg first:rounded-md last:rounded-md"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>

            {error && (
              <p className="text-center text-sm text-destructive" role="alert">
                {error}
              </p>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={isPending || code.length < 6}
            >
              {isPending ? 'Verificando…' : 'Verificar e ativar 2FA'}
            </Button>
          </form>
        )}

        {step === 'backup-codes' && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/30 p-3 font-mono text-sm">
              {backupCodes.map((bc) => (
                <span key={bc}>{bc}</span>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(backupCodes.join('\n'))
                }}
              >
                <Copy className="mr-2 h-4 w-4" />
                Copiar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const blob = new Blob(
                    [
                      `Códigos de backup 2FA\n\nGerados para sua conta. Cada código pode ser usado uma vez caso você perca seu dispositivo.\nGuarde em um gerenciador de senhas.\n\n${backupCodes.join('\n')}\n`,
                    ],
                    { type: 'text/plain' },
                  )
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = 'codigos-backup.txt'
                  document.body.appendChild(a)
                  a.click()
                  document.body.removeChild(a)
                  URL.revokeObjectURL(url)
                }}
              >
                <Download className="mr-2 h-4 w-4" />
                Baixar
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>
                Salvei os códigos
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
