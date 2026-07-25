import { i18n } from '@better-auth/i18n'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { admin, openAPI } from 'better-auth/plugins'
// @extras:auth-imports
import { db } from '~/database/client'
import * as schema from '~/database/schema'
import { FROM_EMAIL, resend } from '~/lib/email'
import { env } from '~/server/env'

const APP_NAME = 'Next · tRPC'

type SocialProviderEntry =
  | {
      clientId: string
      clientSecret: string
      // Controls the provider's auth screen (e.g. Google's account chooser).
      // Ignored by providers that don't support it (e.g. GitHub).
      prompt?: 'select_account' | 'consent' | 'login' | 'none'
    }
  // Some providers (e.g. Apple) require an async factory to mint a short-lived client secret.
  | (() => Promise<{
      clientId: string
      clientSecret: string
      appBundleIdentifier?: string
    }>)

const socialProviders: Record<string, SocialProviderEntry> = {}
// @extras:social-providers

export const auth = betterAuth({
  basePath: '/api/auth',
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: 'pg',
    usePlural: true,
    schema,
  }),
  trustedOrigins: [
    env.APP_URL,
    'http://localhost:3000',
    // @extras:trusted-origins
  ],
  advanced: {
    database: {
      generateId: false,
    },
    defaultCookieAttributes: {
      // Treat non-production (development + test) as local: Lax/insecure cookies
      // so the Playwright browser accepts the session cookie over HTTP localhost.
      sameSite: env.NODE_ENV !== 'production' ? 'lax' : 'none',
      secure: env.NODE_ENV === 'production',
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      if (env.NODE_ENV !== 'production') {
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
      if (env.NODE_ENV !== 'production') {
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
      // Fires only when deleteUser is called WITHOUT a password (OAuth-only
      // accounts). Password accounts delete directly via re-auth. Following the
      // link confirms and deletes the account.
      sendDeleteAccountVerification: async ({ user, url }) => {
        if (env.NODE_ENV !== 'production') {
          console.log(`[delete-account] ${user.email} → ${url}`)
        }
        await resend.emails.send({
          from: FROM_EMAIL,
          to: user.email,
          subject: `Confirme a exclusão da sua conta — ${APP_NAME}`,
          html: `<p>Olá ${user.name ?? ''},</p><p>Recebemos um pedido para excluir permanentemente sua conta. Clique abaixo para confirmar:</p><p><a href="${url}">${url}</a></p><p>Se não foi você, ignore este email.</p>`,
        })
      },
    },
    changeEmail: {
      enabled: true,
      // Confirmation is sent to the CURRENT email (only fires when it is
      // already verified); following the link applies the change.
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        // Log the RECIPIENT (current email) for dev-mailbox consistency with
        // the other email kinds — the confirmation goes to the current address.
        if (env.NODE_ENV !== 'production') {
          console.log(`[change-email] ${user.email} → ${url}`)
        }
        await resend.emails.send({
          from: FROM_EMAIL,
          to: user.email,
          subject: `Confirme a alteração de email — ${APP_NAME}`,
          html: `<p>Olá ${user.name ?? ''},</p><p>Recebemos um pedido para alterar o email da sua conta para <strong>${newEmail}</strong>. Clique abaixo para confirmar:</p><p><a href="${url}">${url}</a></p><p>Se não foi você, ignore este email.</p>`,
        })
      },
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: [
        // @extras:trusted-providers
      ],
    },
  },
  rateLimit: {
    // Disabled under test so repeated auth flows (signup/login) don't get
    // throttled across e2e runs.
    enabled: env.NODE_ENV !== 'test',
    window: 60,
    max: 20,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60 * 5, max: 3 },
      '/forget-password': { window: 60 * 5, max: 3 },
      // @extras:rate-limit-rules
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
    // @extras:auth-plugins
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
})
