import Link from 'next/link'
// @extras:signup-pw-imports-start
import { PasswordSignUp } from '~/components/auth/password-sign-up'
// @extras:signup-pw-imports-end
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
// @extras:signup-imports

const SignupPage: NextPageWithLayout = () => {
  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Criar conta</CardTitle>
          <CardDescription>Crie sua conta.</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {/* @extras:signup-oauth */}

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

          {/* @extras:signup-magic-link */}

          {/* @extras:signup-pw-form-start */}
          <PasswordSignUp />
          {/* @extras:signup-pw-form-end */}
        </CardContent>

        <CardFooter>
          <p className="text-sm text-muted-foreground">
            Já tem conta?{' '}
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Entrar
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}

export default SignupPage
