import Link from 'next/link'
// @extras:login-pw-imports-start
import { PasswordSignIn } from '~/components/auth/password-sign-in'
// @extras:login-pw-imports-end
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
import type { NextPageWithLayout } from './_app'
// @extras:login-imports

const LoginPage: NextPageWithLayout = () => {
  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Entrar</CardTitle>
          <CardDescription>Acesse sua conta.</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {/* @extras:login-oauth */}
          {/* @extras:login-passkey */}

          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="voce@exemplo.com"
              autoComplete="email"
              required
            />
          </div>

          {/* @extras:login-magic-link */}

          {/* @extras:login-pw-form-start */}
          <PasswordSignIn />
          {/* @extras:login-pw-form-end */}
        </CardContent>

        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Novo aqui?{' '}
            <Link
              href="/signup"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Criar conta
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}

export default LoginPage
