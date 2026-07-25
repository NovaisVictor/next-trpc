import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { materialize, resolveFeatures } from './materialize'

// ---------------------------------------------------------------------------
// Fixture helpers — everything is built in a temp dir; we do NOT depend on the
// real `template/extras`, which is still being constructed.
// ---------------------------------------------------------------------------

let root: string
let templateDir: string
let baseDir: string
let extrasDir: string
let outDir: string

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'materialize-test-'))
  templateDir = path.join(root, 'template')
  baseDir = path.join(templateDir, 'base')
  extrasDir = path.join(templateDir, 'extras')
  outDir = path.join(root, 'out')
  fs.mkdirSync(baseDir, { recursive: true })
  fs.mkdirSync(extrasDir, { recursive: true })
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

function writeBaseFile(rel: string, content: string): void {
  const p = path.join(baseDir, rel)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, content)
}

function writeExtra(
  feature: string,
  parts: {
    files?: Record<string, string>
    patches?: unknown
    deps?: unknown
  },
): void {
  const dir = path.join(extrasDir, feature)
  fs.mkdirSync(dir, { recursive: true })
  if (parts.files) {
    for (const [rel, content] of Object.entries(parts.files)) {
      const fp = path.join(dir, 'files', rel)
      fs.mkdirSync(path.dirname(fp), { recursive: true })
      fs.writeFileSync(fp, content)
    }
  }
  if (parts.patches !== undefined) {
    fs.writeFileSync(
      path.join(dir, 'patches.json'),
      typeof parts.patches === 'string'
        ? parts.patches
        : JSON.stringify(parts.patches, null, 2),
    )
  }
  if (parts.deps !== undefined) {
    fs.writeFileSync(
      path.join(dir, 'deps.json'),
      JSON.stringify(parts.deps, null, 2),
    )
  }
}

function minimalPackageJson(): string {
  return `${JSON.stringify(
    {
      name: 'PLACEHOLDER',
      private: true,
      dependencies: { zod: '^4.2.1', 'better-auth': '^1.6.15' },
    },
    null,
    2,
  )}\n`
}

function read(rel: string): string {
  return fs.readFileSync(path.join(outDir, rel), 'utf8')
}

function run(opts: {
  combo?: 'email' | 'social' | 'passwordless' | 'all'
  oauth?: string[]
  addons?: string[]
  name?: string
}) {
  return materialize({
    combo: opts.combo ?? 'email',
    oauthProviders: opts.oauth ?? [],
    addons: opts.addons ?? [],
    projectName: opts.name ?? 'my-app',
    outDir,
    templateDir,
  })
}

// ---------------------------------------------------------------------------
// resolveFeatures
// ---------------------------------------------------------------------------

describe('resolveFeatures', () => {
  test('email -> no extras', () => {
    expect(resolveFeatures('email', ['google'], [])).toEqual([])
  })

  test('social -> oauth-* per provider', () => {
    expect(resolveFeatures('social', ['google', 'github'], [])).toEqual([
      'oauth-google',
      'oauth-github',
    ])
  })

  test('passwordless -> magic-link + passkey', () => {
    expect(resolveFeatures('passwordless', ['google'], [])).toEqual([
      'magic-link',
      'passkey',
    ])
  })

  test('all -> magic-link + passkey + oauth', () => {
    expect(resolveFeatures('all', ['google', 'github'], [])).toEqual([
      'magic-link',
      'passkey',
      'oauth-google',
      'oauth-github',
    ])
  })

  test('addons appended', () => {
    expect(resolveFeatures('email', [], ['2fa', 'organization'])).toEqual([
      '2fa',
      'organization',
    ])
  })
})

// ---------------------------------------------------------------------------
// insert-at-sentinel
// ---------------------------------------------------------------------------

describe('insert-at-sentinel', () => {
  test('inherits indentation and inserts before the sentinel line', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/auth.ts',
      [
        'export const auth = betterAuth({',
        '  plugins: [',
        '    admin(),',
        '    // @extras:auth-plugins',
        '  ],',
        '});',
        '',
      ].join('\n'),
    )
    writeExtra('magic-link', {
      patches: [
        {
          op: 'insert-at-sentinel',
          file: 'src/auth.ts',
          sentinel: '@extras:auth-plugins',
          content: 'magicLink({ sendMagicLink }),',
        },
      ],
    })

    await run({ combo: 'email', addons: ['magic-link'] })

    const auth = read('src/auth.ts')
    // Indentation (4 spaces, matching the sentinel) is inherited.
    expect(auth).toContain('    magicLink({ sendMagicLink }),')
    // The sentinel itself is gone after cleanup.
    expect(auth).not.toContain('@extras:')
    // Inserted before, so admin() comes first, magicLink after.
    expect(auth.indexOf('admin()')).toBeLessThan(auth.indexOf('magicLink'))
  })

  test('multiple inserts at the same sentinel keep resolution order', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/auth.ts',
      [
        'const socialProviders = {',
        '  // @extras:social-providers',
        '};',
        '',
      ].join('\n'),
    )
    writeExtra('oauth-google', {
      patches: [
        {
          op: 'insert-at-sentinel',
          file: 'src/auth.ts',
          sentinel: '@extras:social-providers',
          content: 'google: { clientId: env.GOOGLE_CLIENT_ID },',
        },
      ],
    })
    writeExtra('oauth-github', {
      patches: [
        {
          op: 'insert-at-sentinel',
          file: 'src/auth.ts',
          sentinel: '@extras:social-providers',
          content: 'github: { clientId: env.GITHUB_CLIENT_ID },',
        },
      ],
    })

    await run({ combo: 'social', oauth: ['google', 'github'] })

    const auth = read('src/auth.ts')
    expect(auth).toContain('  google: { clientId: env.GOOGLE_CLIENT_ID },')
    expect(auth).toContain('  github: { clientId: env.GITHUB_CLIENT_ID },')
    // google (resolved first) appears before github.
    expect(auth.indexOf('google:')).toBeLessThan(auth.indexOf('github:'))
  })

  test('multi-line content all gets the sentinel indentation', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/auth.ts',
      ['const x = {', '    // @extras:social-providers', '};', ''].join('\n'),
    )
    writeExtra('oauth-google', {
      patches: [
        {
          op: 'insert-at-sentinel',
          file: 'src/auth.ts',
          sentinel: '@extras:social-providers',
          content: 'if (env.GOOGLE_CLIENT_ID) {\n  doThing();\n}',
        },
      ],
    })

    await run({ combo: 'social', oauth: ['google'] })
    const auth = read('src/auth.ts')
    expect(auth).toContain('    if (env.GOOGLE_CLIENT_ID) {')
    expect(auth).toContain('      doThing();')
    expect(auth).toContain('    }')
  })

  test('matches a JSX-comment sentinel form', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/pages/login.tsx',
      [
        'export function Login() {',
        '  return (',
        '    <div>',
        '      {/* @extras:login-oauth */}',
        '    </div>',
        '  )',
        '}',
        '',
      ].join('\n'),
    )
    writeExtra('oauth-google', {
      patches: [
        {
          op: 'insert-at-sentinel',
          file: 'src/pages/login.tsx',
          sentinel: '@extras:login-oauth',
          content: '<GoogleButton />',
        },
      ],
    })

    await run({ combo: 'social', oauth: ['google'] })
    const login = read('src/pages/login.tsx')
    // Inherits the 6-space indentation of the JSX-comment line.
    expect(login).toContain('      <GoogleButton />')
    expect(login).not.toContain('@extras:')
  })

  test('missing sentinel is a fatal error', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile('src/auth.ts', 'export const auth = {};\n')
    writeExtra('magic-link', {
      patches: [
        {
          op: 'insert-at-sentinel',
          file: 'src/auth.ts',
          sentinel: '@extras:nonexistent',
          content: 'x',
        },
      ],
    })

    await expect(
      run({ combo: 'email', addons: ['magic-link'] }),
    ).rejects.toThrow(/sentinel '@extras:nonexistent' not found/)
  })
})

// ---------------------------------------------------------------------------
// remove-key
// ---------------------------------------------------------------------------

describe('remove-key', () => {
  test('removes a key with a balanced object value', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/auth.ts',
      [
        'export const auth = betterAuth({',
        '  emailAndPassword: {',
        '    enabled: true,',
        '    requireEmailVerification: true,',
        '  },',
        '  plugins: [],',
        '});',
        '',
      ].join('\n'),
    )
    writeExtra('rm-eap', {
      patches: [
        { op: 'remove-key', file: 'src/auth.ts', key: 'emailAndPassword' },
      ],
    })

    await run({ combo: 'email', addons: ['rm-eap'] })
    const auth = read('src/auth.ts')
    expect(auth).not.toContain('emailAndPassword')
    expect(auth).not.toContain('requireEmailVerification')
    // Surrounding structure intact.
    expect(auth).toContain('plugins: []')
    expect(auth).toContain('betterAuth({')
  })

  test('removes a key with a simple value', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/auth.ts',
      [
        'const cfg = {',
        "  appName: 'demo',",
        '  baseURL: env.APP_URL,',
        '};',
        '',
      ].join('\n'),
    )
    writeExtra('rm-appname', {
      patches: [{ op: 'remove-key', file: 'src/auth.ts', key: 'appName' }],
    })

    await run({ combo: 'email', addons: ['rm-appname'] })
    const auth = read('src/auth.ts')
    expect(auth).not.toContain('appName')
    expect(auth).toContain('baseURL: env.APP_URL,')
  })

  test('is idempotent (no-op when key is absent)', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    const original = 'const cfg = {\n  baseURL: env.APP_URL,\n};\n'
    writeBaseFile('src/auth.ts', original)
    writeExtra('rm-absent', {
      patches: [{ op: 'remove-key', file: 'src/auth.ts', key: 'appName' }],
    })

    await run({ combo: 'email', addons: ['rm-absent'] })
    expect(read('src/auth.ts')).toBe(original)
  })
})

// ---------------------------------------------------------------------------
// remove-between-sentinels
// ---------------------------------------------------------------------------

describe('remove-between-sentinels', () => {
  test('removes the inclusive block, keeping surrounding lines', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/page.tsx',
      [
        'const keepTop = 1',
        '// @extras:pw-start',
        'const dropped = 2',
        '// @extras:pw-end',
        'const keepBottom = 3',
        '',
      ].join('\n'),
    )
    writeExtra('rm-block', {
      patches: [
        {
          op: 'remove-between-sentinels',
          file: 'src/page.tsx',
          start: '@extras:pw-start',
          end: '@extras:pw-end',
        },
      ],
    })

    await run({ combo: 'email', addons: ['rm-block'] })
    const out = read('src/page.tsx')
    expect(out).toContain('const keepTop = 1')
    expect(out).toContain('const keepBottom = 3')
    expect(out).not.toContain('const dropped = 2')
    expect(out).not.toContain('@extras:')
  })

  test('throws when a sentinel is missing', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile('src/page.tsx', 'const only = 1\n// @extras:pw-start\n')
    writeExtra('rm-broken', {
      patches: [
        {
          op: 'remove-between-sentinels',
          file: 'src/page.tsx',
          start: '@extras:pw-start',
          end: '@extras:pw-end',
        },
      ],
    })

    await expect(run({ combo: 'email', addons: ['rm-broken'] })).rejects.toThrow(
      /end sentinel/,
    )
  })

  test('replace-between-sentinels swaps the block for new content', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/page.tsx',
      [
        'const opts = {',
        '  name,',
        '  // @extras:cb-start',
        "  callbackURL: '/',",
        '  // @extras:cb-end',
        '}',
        '',
      ].join('\n'),
    )
    writeExtra('rep-block', {
      patches: [
        {
          op: 'replace-between-sentinels',
          file: 'src/page.tsx',
          start: '@extras:cb-start',
          end: '@extras:cb-end',
          content: "callbackURL: '/welcome',",
        },
      ],
    })

    await run({ combo: 'email', addons: ['rep-block'] })
    const out = read('src/page.tsx')
    expect(out).toContain("callbackURL: '/welcome',")
    expect(out).not.toContain("callbackURL: '/',")
    expect(out).not.toContain('@extras:')
    // Indentation of the start marker (2 spaces) is inherited.
    expect(out).toContain("  callbackURL: '/welcome',")
  })

  test('passwordless combo strips the password UI from login/signup', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/auth.ts',
      'export const auth = betterAuth({\n  emailAndPassword: { enabled: true },\n  plugins: [],\n});\n',
    )
    const loginPage = [
      '// @extras:login-pw-imports-start',
      "import { PasswordSignIn } from '~/components/auth/password-sign-in'",
      '// @extras:login-pw-imports-end',
      'export default function Login() {',
      '  return (',
      '    <>',
      '      <EmailField />',
      '      {/* @extras:login-magic-link */}',
      '      {/* @extras:login-pw-form-start */}',
      '      <PasswordSignIn />',
      '      {/* @extras:login-pw-form-end */}',
      '      <a href="/signup">Criar conta</a>',
      '    </>',
      '  )',
      '}',
      '',
    ].join('\n')
    writeBaseFile('src/pages/login.tsx', loginPage)
    writeBaseFile(
      'src/pages/signup.tsx',
      [
        '// @extras:signup-pw-imports-start',
        "import { PasswordSignUp } from '~/components/auth/password-sign-up'",
        '// @extras:signup-pw-imports-end',
        'export default function Signup() {',
        '  return (',
        '    <>',
        '      <EmailField />',
        '      {/* @extras:signup-pw-form-start */}',
        '      <PasswordSignUp />',
        '      {/* @extras:signup-pw-form-end */}',
        '    </>',
        '  )',
        '}',
        '',
      ].join('\n'),
    )
    // passwordless resolves to these two extras — they must exist.
    writeExtra('magic-link', {})
    writeExtra('passkey', {})

    await run({ combo: 'passwordless' })

    const login = read('src/pages/login.tsx')
    expect(login).not.toContain('PasswordSignIn')
    expect(login).toContain('<EmailField />')
    expect(login).toContain('Criar conta')
    expect(login).not.toContain('@extras:')

    const signup = read('src/pages/signup.tsx')
    expect(signup).not.toContain('PasswordSignUp')
    expect(signup).toContain('<EmailField />')

    // Backend key gone too.
    expect(read('src/auth.ts')).not.toContain('emailAndPassword')
  })
})

// ---------------------------------------------------------------------------
// append-column
// ---------------------------------------------------------------------------

describe('append-column', () => {
  test('inserts a column before the closing brace of the columns object', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/database/schema/sessions.ts',
      [
        "import { pgTable, text, uuid } from 'drizzle-orm/pg-core'",
        '',
        "export const sessions = pgTable('sessions', {",
        "  id: uuid('id').primaryKey().defaultRandom(),",
        "  token: text('token').notNull(),",
        '})',
        '',
      ].join('\n'),
    )
    writeExtra('organization', {
      patches: [
        {
          op: 'append-column',
          file: 'src/database/schema/sessions.ts',
          content: "  activeOrganizationId: uuid('active_organization_id'),",
        },
      ],
    })

    await run({ combo: 'email', addons: ['organization'] })
    const sessions = read('src/database/schema/sessions.ts')
    expect(sessions).toContain(
      "  activeOrganizationId: uuid('active_organization_id'),",
    )
    // Column lands inside the object (before the closing `})`).
    expect(sessions.indexOf('activeOrganizationId')).toBeLessThan(
      sessions.indexOf('})'),
    )
    expect(sessions.indexOf('token:')).toBeLessThan(
      sessions.indexOf('activeOrganizationId'),
    )
  })
})

// ---------------------------------------------------------------------------
// deps.json merge
// ---------------------------------------------------------------------------

describe('deps.json', () => {
  test('merges dependencies with dedup (keeps existing version)', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeExtra('oauth-google', {
      deps: {
        // better-auth already exists in base with ^1.6.15 -> keep it.
        dependencies: { 'better-auth': '^9.9.9', 'input-otp': '^1.4.2' },
      },
    })

    await run({ combo: 'social', oauth: ['google'] })
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.dependencies['better-auth']).toBe('^1.6.15') // unchanged
    expect(pkg.dependencies['input-otp']).toBe('^1.4.2') // added
  })

  test('inserts env vars at @extras:env-vars and appends .env.example + callbacks', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/server/env.ts',
      [
        'const envSchema = z.object({',
        '  DATABASE_URL: z.url(),',
        '  // @extras:env-vars',
        '});',
        '',
      ].join('\n'),
    )
    writeBaseFile('.env.example', 'DATABASE_URL=\n')
    writeExtra('oauth-google', {
      deps: {
        env: {
          GOOGLE_CLIENT_ID: 'z.string().min(1).optional()',
          GOOGLE_CLIENT_SECRET: 'z.string().min(1).optional()',
        },
        envExample: ['GOOGLE_CLIENT_ID=', 'GOOGLE_CLIENT_SECRET='],
        callbacks: ['http://localhost:3000/api/auth/callback/google'],
      },
    })

    const result = await run({ combo: 'social', oauth: ['google'] })

    const env = read('src/server/env.ts')
    expect(env).toContain('  GOOGLE_CLIENT_ID: z.string().min(1).optional(),')
    expect(env).toContain(
      '  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),',
    )
    expect(env).not.toContain('@extras:') // cleaned up

    const example = read('.env.example')
    expect(example).toContain('GOOGLE_CLIENT_ID=')
    expect(example).toContain('GOOGLE_CLIENT_SECRET=')

    expect(result.callbacks).toEqual([
      'http://localhost:3000/api/auth/callback/google',
    ])
  })
})

// ---------------------------------------------------------------------------
// files/ collision + cleanup + project name
// ---------------------------------------------------------------------------

describe('files/ and cleanup', () => {
  test('copies files and fails on collision with an existing file', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile('src/database/schema/sessions.ts', '// base sessions\n')
    writeExtra('organization', {
      files: { 'src/database/schema/sessions.ts': '// extra clobber\n' },
    })

    await expect(
      run({ combo: 'email', addons: ['organization'] }),
    ).rejects.toThrow(/collision/i)
  })

  test('copies new files when there is no collision', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeExtra('2fa', {
      files: {
        'src/pages/two-factor.tsx': 'export default function TwoFactor(){}\n',
      },
    })

    await run({ combo: 'email', addons: ['2fa'] })
    expect(read('src/pages/two-factor.tsx')).toContain('TwoFactor')
  })

  test('removes orphan sentinels including JSX variant', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile(
      'src/pages/login.tsx',
      [
        'export function Login() {',
        '  return (',
        '    <div>',
        '      {/* @extras:login-oauth */}',
        '      <p>keep me</p>',
        '      // @extras:login-magic-link',
        '    </div>',
        '  );',
        '}',
        '',
      ].join('\n'),
    )

    await run({ combo: 'email' })
    const login = read('src/pages/login.tsx')
    expect(login).not.toContain('@extras:')
    expect(login).toContain('<p>keep me</p>')
  })

  test('replaces package.json name with the project slug', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    await run({ combo: 'email', name: 'cool-project' })
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.name).toBe('cool-project')
  })

  test('does not copy node_modules / .next / tmp from base', async () => {
    writeBaseFile('package.json', minimalPackageJson())
    writeBaseFile('node_modules/dep/index.js', 'module.exports = 1\n')
    writeBaseFile('.next/cache.txt', 'x\n')
    writeBaseFile('tmp/scratch.txt', 'x\n')

    await run({ combo: 'email' })
    expect(fs.existsSync(path.join(outDir, 'node_modules'))).toBe(false)
    expect(fs.existsSync(path.join(outDir, '.next'))).toBe(false)
    expect(fs.existsSync(path.join(outDir, 'tmp'))).toBe(false)
  })
})
