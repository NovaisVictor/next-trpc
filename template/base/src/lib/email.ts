import { Resend } from 'resend'
import { env } from '~/server/env'

export const FROM_EMAIL = 'onboarding@resend.dev'

const resendClient = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null

type SendEmailParams = {
  to: string
  subject: string
  html: string
}

export const resend = {
  emails: {
    async send({ to, subject, html }: SendEmailParams & { from?: string }) {
      if (!resendClient) {
        console.warn('[email] RESEND_API_KEY not set — printing email to console')
        console.log({ to, subject, html })
        return { id: 'dev-no-op' }
      }
      return resendClient.emails.send({
        from: FROM_EMAIL,
        to,
        subject,
        html,
      })
    },
  },
}
