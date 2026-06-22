// TODO: substituir por texto legal real
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import type { NextPageWithLayout } from './_app'

const PrivacyPage: NextPageWithLayout = () => {
  return (
    <div className="mx-auto max-w-3xl py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl">Política de Privacidade</CardTitle>
        </CardHeader>
        <CardContent className="prose prose-invert flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Última atualização: 10 de junho de 2026. Documento placeholder — o
            texto legal definitivo deve ser fornecido pela equipe jurídica em
            conformidade com a LGPD.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            1. Dados coletados
          </h2>
          <p>
            Coletamos nome, email e dados de autenticação necessários para o
            funcionamento do serviço, além de metadados técnicos (IP, agente do
            navegador) para fins de segurança.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            2. Finalidade
          </h2>
          <p>
            Os dados são utilizados para autenticação, comunicação operacional
            (verificação de email, redefinição de senha) e melhoria do serviço.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            3. Compartilhamento
          </h2>
          <p>
            Não vendemos seus dados. Compartilhamos apenas com provedores
            estritamente necessários para a operação do serviço (envio de
            email, hospedagem).
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            4. Seus direitos
          </h2>
          <p>
            Você pode solicitar acesso, correção ou exclusão dos seus dados a
            qualquer momento entrando em contato com a equipe responsável.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            5. Cookies
          </h2>
          <p>
            Utilizamos cookies essenciais para manter sua sessão ativa. Não
            utilizamos cookies de rastreamento de terceiros sem o seu
            consentimento.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

export default PrivacyPage
