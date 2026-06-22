// TODO: substituir por texto legal real
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import type { NextPageWithLayout } from './_app'

const TermsPage: NextPageWithLayout = () => {
  return (
    <div className="mx-auto max-w-3xl py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl">Termos de Uso</CardTitle>
        </CardHeader>
        <CardContent className="prose prose-invert flex flex-col gap-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Última atualização: 10 de junho de 2026. Documento placeholder — o
            texto legal definitivo deve ser fornecido pela equipe jurídica
            antes do lançamento em produção.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            1. Aceitação
          </h2>
          <p>
            Ao criar uma conta, você concorda com estes Termos de Uso e com a
            Política de Privacidade. Caso não concorde, não utilize o serviço.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            2. Uso da plataforma
          </h2>
          <p>
            Você se compromete a utilizar a plataforma de forma lícita,
            respeitando direitos de terceiros e a legislação aplicável.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            3. Conta e segurança
          </h2>
          <p>
            Você é responsável por manter a confidencialidade de suas
            credenciais de acesso e por todas as atividades realizadas na sua
            conta.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            4. Encerramento
          </h2>
          <p>
            Reservamos o direito de suspender ou encerrar contas que violem
            estes termos ou apresentem comportamento abusivo.
          </p>

          <h2 className="text-lg font-semibold text-foreground">
            5. Alterações
          </h2>
          <p>
            Estes termos podem ser atualizados periodicamente. Mudanças
            relevantes serão comunicadas com antecedência razoável.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

export default TermsPage
