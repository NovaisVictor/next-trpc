import { i18n } from '@better-auth/i18n'
import { passkey } from '@better-auth/passkey'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { admin, magicLink, openAPI, twoFactor } from 'better-auth/plugins'
import { db } from '~/database/client'
import * as schema from '~/database/schema'
import { FROM_EMAIL, resend } from '~/lib/email'
import { env } from '~/server/env'

const APP_NAME = 'Next · tRPC'

type SocialProviderEntry = {
  clientId: string
  clientSecret: string
}

const socialProviders: Record<string, SocialProviderEntry> = {}
if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
  }
}
if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
  }
}

export const auth = betterAuth({
  basePath: '/api/auth',
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: 'pg',
    usePlural: true,
    schema,
  }),
  trustedOrigins: [env.APP_URL, 'http://localhost:3000'],
  advanced: {
    database: {
      generateId: false,
    },
    defaultCookieAttributes: {
      sameSite: env.NODE_ENV === 'development' ? 'lax' : 'none',
      secure: env.NODE_ENV !== 'development',
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      if (env.NODE_ENV === 'development') {
        console.log(`[reset-password] ${user.email} → ${url}`)
      }
      await resend.emails.send({
        from: FROM_EMAIL,
        to: user.email,
        subject: `Redefinir senha — ${APP_NAME}`,
        html: `<p>Olá ${user.name ?? ''},</p><p>Você solicitou redefinir sua senha. Clique abaixo:</p><p><a href="${url}">${url}</a></p><p>Link expira em 1 hora. Se não foi você, ignore este email.</p>`,
      })
    },
    resetPasswordTokenExpiresIn: 60 * 60,
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      if (env.NODE_ENV === 'development') {
        console.log(`[verify-email] ${user.email} → ${url}`)
      }
      await resend.emails.send({
        from: FROM_EMAIL,
        to: user.email,
        subject: `Confirme seu email — ${APP_NAME}`,
        html: `<p>Olá ${user.name ?? ''},</p><p>Clique para confirmar seu email:</p><p><a href="${url}">${url}</a></p><p>Link expira em 1 hora.</p>`,
      })
    },
  },
  user: {
    deleteUser: {
      enabled: true,
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 20,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60 * 5, max: 3 },
      '/forget-password': { window: 60 * 5, max: 3 },
      '/two-factor/verify-totp': { window: 60, max: 5 },
    },
  },
  socialProviders,
  plugins: [
    i18n({
      defaultLocale: 'pt',
      detection: ['header'],
      translations: {
        pt: {
          // Core
          USER_NOT_FOUND: 'Usuário não encontrado',
          FAILED_TO_CREATE_USER: 'Falha ao criar usuário',
          FAILED_TO_CREATE_SESSION: 'Falha ao criar sessão',
          FAILED_TO_UPDATE_USER: 'Falha ao atualizar usuário',
          FAILED_TO_GET_SESSION: 'Falha ao recuperar sessão',
          INVALID_PASSWORD: 'Senha inválida',
          INVALID_EMAIL: 'Email inválido',
          INVALID_EMAIL_OR_PASSWORD: 'Email ou senha incorretos',
          INVALID_USER: 'Usuário inválido',
          SOCIAL_ACCOUNT_ALREADY_LINKED: 'Conta social já vinculada',
          PROVIDER_NOT_FOUND: 'Provedor não disponível',
          INVALID_TOKEN: 'Link expirado ou já utilizado. Solicite outro.',
          TOKEN_EXPIRED: 'Token expirado',
          FAILED_TO_GET_USER_INFO: 'Falha ao recuperar informações do usuário',
          USER_EMAIL_NOT_FOUND: 'Email do usuário não encontrado',
          EMAIL_NOT_VERIFIED: 'Email não verificado',
          PASSWORD_TOO_SHORT: 'Senha muito curta',
          PASSWORD_TOO_LONG: 'Senha muito longa',
          USER_ALREADY_EXISTS: 'Já existe uma conta com este email',
          USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
            'Email já cadastrado. Use outro.',
          EMAIL_CAN_NOT_BE_UPDATED: 'Email não pode ser atualizado',
          CHANGE_EMAIL_DISABLED: 'Alteração de email desabilitada',
          CREDENTIAL_ACCOUNT_NOT_FOUND:
            'Conta sem senha. Use outro método para entrar.',
          SESSION_EXPIRED: 'Sessão expirada. Faça login novamente.',
          FAILED_TO_UNLINK_LAST_ACCOUNT:
            'Não é possível desvincular a última conta',
          ACCOUNT_NOT_FOUND: 'Conta não encontrada',
          USER_ALREADY_HAS_PASSWORD:
            'Usuário já possui senha. Informe-a para deletar a conta.',
          VERIFICATION_EMAIL_NOT_ENABLED: 'Email de verificação desabilitado',
          EMAIL_ALREADY_VERIFIED: 'Email já verificado',
          EMAIL_MISMATCH: 'Email não corresponde',
          SESSION_NOT_FRESH: 'Sessão não é recente. Faça login novamente.',
          LINKED_ACCOUNT_ALREADY_EXISTS: 'Conta vinculada já existe',
          INVALID_ORIGIN: 'Origem não autorizada',
          INVALID_CALLBACK_URL: 'callbackURL inválida',
          INVALID_REDIRECT_URL: 'redirectURL inválida',
          FAILED_TO_CREATE_VERIFICATION: 'Não foi possível criar a verificação',
          FIELD_NOT_ALLOWED: 'Campo não permitido',
          VALIDATION_ERROR: 'Dados inválidos',
          MISSING_FIELD: 'Campo obrigatório',
          PASSWORD_ALREADY_SET: 'Conta já possui senha',
          // Two-factor
          OTP_NOT_ENABLED: 'OTP não habilitado',
          OTP_HAS_EXPIRED: 'OTP expirou',
          TOTP_NOT_ENABLED: 'TOTP não habilitado',
          TWO_FACTOR_NOT_ENABLED:
            'Verificação em duas etapas não está habilitada',
          BACKUP_CODES_NOT_ENABLED: 'Códigos de backup não habilitados',
          INVALID_BACKUP_CODE: 'Código de backup inválido',
          INVALID_CODE: 'Código inválido',
          TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE:
            'Muitas tentativas. Solicite um novo código.',
          INVALID_TWO_FACTOR_COOKIE: 'Cookie de 2FA inválido',
          // Passkey
          CHALLENGE_NOT_FOUND: 'Desafio não encontrado',
          YOU_ARE_NOT_ALLOWED_TO_REGISTER_THIS_PASSKEY:
            'Você não pode registrar esta passkey',
          FAILED_TO_VERIFY_REGISTRATION: 'Falha ao verificar o registro',
          PASSKEY_NOT_FOUND: 'Passkey não encontrada',
          AUTHENTICATION_FAILED: 'Falha na autenticação',
          UNABLE_TO_CREATE_SESSION: 'Não foi possível criar sessão',
          FAILED_TO_UPDATE_PASSKEY: 'Falha ao atualizar passkey',
          PREVIOUSLY_REGISTERED: 'Já registrada anteriormente',
          REGISTRATION_CANCELLED: 'Registro cancelado',
          AUTH_CANCELLED: 'Autenticação cancelada',
          UNKNOWN_ERROR: 'Erro desconhecido',
          SESSION_REQUIRED: 'É necessário estar autenticado',
        },
      },
    }),
    openAPI(),
    admin(),
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        if (env.NODE_ENV === 'development') {
          console.log(`[magic-link] ${email} → ${url}`)
        }
        await resend.emails.send({
          from: FROM_EMAIL,
          to: email,
          subject: `Sign in to ${APP_NAME}`,
          html: `<p>Click to sign in: <a href="${url}">${url}</a></p>`,
        })
      },
    }),
    passkey({
      rpID: new URL(env.APP_URL).hostname,
      rpName: APP_NAME,
      origin: env.APP_URL,
    }),
    twoFactor({ issuer: APP_NAME }),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
})
