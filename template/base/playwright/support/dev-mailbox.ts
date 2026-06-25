import * as fs from 'node:fs'
import * as path from 'node:path'

/**
 * Dev "mailbox" — reads the auth links the server prints to stdout in non-prod.
 *
 * `auth.ts` logs one line per sent email in test/development, e.g.
 *   [verify-email] user@example.com → http://localhost:3000/api/auth/verify-email?...
 *   [reset-password] user@example.com → http://localhost:3000/reset-password?token=...
 *   [magic-link] user@example.com → http://localhost:3000/api/auth/magic-link/verify?...
 *
 * Playwright's webServer pipes that stdout into `playwright/.dev-logs.txt`
 * (see playwright.config.ts). This helper tails that file and extracts the most
 * recent link of a given kind for a given email, with polling because the log
 * line appears asynchronously after the triggering action.
 */

export type MailKind =
  | 'verify-email'
  | 'reset-password'
  | 'magic-link'
  | 'change-email'

const LOG_FILE = path.join(__dirname, '..', '.dev-logs.txt')

interface WaitForLinkOptions {
  /** Max time to wait for the link, in ms. Default 15000. */
  timeout?: number
  /** Poll interval, in ms. Default 250. */
  interval?: number
  /** Override the log file path (tests). */
  logFile?: string
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Returns the last URL logged for `kind` + `email`, or null if none yet.
 * The arrow separator is `→`; we capture everything after it up to whitespace.
 */
export function readLink(
  kind: MailKind,
  email: string,
  logFile: string = LOG_FILE,
): string | null {
  let content: string
  try {
    content = fs.readFileSync(logFile, 'utf8')
  } catch {
    return null
  }

  const re = new RegExp(
    `\\[${escapeRegex(kind)}\\]\\s+${escapeRegex(email)}\\s+→\\s+(\\S+)`,
    'g',
  )

  let last: string | null = null
  for (const match of content.matchAll(re)) {
    last = match[1]
  }
  return last
}

/**
 * Polls the dev-logs file until a link of `kind` for `email` shows up, or the
 * timeout elapses. Throws on timeout with a helpful message.
 */
export async function waitForLink(
  kind: MailKind,
  email: string,
  opts: WaitForLinkOptions = {},
): Promise<string> {
  const timeout = opts.timeout ?? 15000
  const interval = opts.interval ?? 250
  const logFile = opts.logFile ?? LOG_FILE
  const deadline = Date.now() + timeout

  for (;;) {
    const link = readLink(kind, email, logFile)
    if (link) return link
    if (Date.now() > deadline) {
      throw new Error(
        `waitForLink: no [${kind}] link for '${email}' within ${timeout}ms ` +
          `(log file: ${logFile}).`,
      )
    }
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
}
