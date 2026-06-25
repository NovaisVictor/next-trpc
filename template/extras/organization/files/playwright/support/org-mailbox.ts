import * as fs from 'node:fs'
import * as path from 'node:path'

/**
 * Organization "mailbox" — reads invitation links the server prints to stdout.
 *
 * The `organization` plugin's `sendInvitationEmail` logs one line per sent
 * invite in test/development, e.g.
 *   [org-invite] invitee@example.com → http://localhost:3000/invite/<id>
 *
 * Mirrors `dev-mailbox.ts` from the base template (same `.dev-logs.txt` file
 * piped by playwright.config.ts) but extracts the `[org-invite]` line, which is
 * specific to this extra. Kept local so the base mailbox stays untouched.
 */

const LOG_FILE = path.join(__dirname, '..', '.dev-logs.txt')

interface WaitForInviteOptions {
  timeout?: number
  interval?: number
  logFile?: string
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Returns the last invitation URL logged for `email`, or null if none yet.
 */
export function readInviteLink(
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
    `\\[org-invite\\]\\s+${escapeRegex(email)}\\s+→\\s+(\\S+)`,
    'g',
  )

  let last: string | null = null
  for (const match of content.matchAll(re)) {
    last = match[1]
  }
  return last
}

/**
 * Polls the dev-logs file until an `[org-invite]` link for `email` appears, or
 * the timeout elapses. Throws on timeout with a helpful message.
 */
export async function waitForInviteLink(
  email: string,
  opts: WaitForInviteOptions = {},
): Promise<string> {
  const timeout = opts.timeout ?? 15000
  const interval = opts.interval ?? 250
  const logFile = opts.logFile ?? LOG_FILE
  const deadline = Date.now() + timeout

  for (;;) {
    const link = readInviteLink(email, logFile)
    if (link) return link
    if (Date.now() > deadline) {
      throw new Error(
        `waitForInviteLink: no [org-invite] link for '${email}' within ${timeout}ms ` +
          `(log file: ${logFile}).`,
      )
    }
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
}
