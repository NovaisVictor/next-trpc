/**
 * Erros do BetterAuth são traduzidos no servidor pelo plugin `@better-auth/i18n`
 * (configurado em `src/auth.ts` com locale default `pt`).
 *
 * Este helper apenas extrai `message` do objeto error e provê fallback
 * para casos em que o plugin i18n não foi acionado (e.g. erros de transporte
 * ou erros lançados antes do plugin processar a resposta).
 */

type AuthErrorLike =
  | {
      code?: string
      message?: string
      statusText?: string
      status?: number
    }
  | null
  | undefined

export function mapAuthError(error: AuthErrorLike): string {
  if (!error) return 'Erro desconhecido'
  if (error.status === 429 || error.statusText === 'Too Many Requests') {
    return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.'
  }
  return error.message ?? error.statusText ?? 'Erro desconhecido'
}
