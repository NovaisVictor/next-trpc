import { z } from 'zod'

z.config({
  customError: (issue) => {
    switch (issue.code) {
      case 'invalid_type':
        return {
          message: `Esperado ${String(issue.expected ?? '')}, recebido ${String(issue.input ?? '')}`,
        }
      case 'too_small': {
        const unit =
          issue.origin === 'string'
            ? 'caracteres'
            : issue.origin === 'array' || issue.origin === 'set'
              ? 'itens'
              : ''
        return { message: `Mínimo ${issue.minimum}${unit ? ` ${unit}` : ''}` }
      }
      case 'too_big': {
        const unit =
          issue.origin === 'string'
            ? 'caracteres'
            : issue.origin === 'array' || issue.origin === 'set'
              ? 'itens'
              : ''
        return { message: `Máximo ${issue.maximum}${unit ? ` ${unit}` : ''}` }
      }
      case 'invalid_format':
        return { message: 'Formato inválido' }
      case 'invalid_union':
        return { message: 'Valor não corresponde a nenhuma opção válida' }
      case 'invalid_value':
        return { message: 'Valor inválido' }
      case 'unrecognized_keys':
        return { message: 'Chave não reconhecida' }
      case 'not_multiple_of':
        return { message: `Deve ser múltiplo de ${issue.divisor}` }
      case 'custom':
        return undefined
      default:
        return { message: 'Erro de validação' }
    }
  },
})
