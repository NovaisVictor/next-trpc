import {
  decodeJwt,
  decodeProtectedHeader,
  exportPKCS8,
  generateKeyPair,
} from 'jose'
import { generateAppleClientSecret } from '~/lib/apple-client-secret'

// `generateAppleClientSecret` signs an ES256 JWT with a PKCS#8 private key. It
// is fully deterministic in structure (header/claims) given any valid ES256
// key, so we generate a throwaway P-256 key at test time instead of inventing a
// fake Apple key. We assert the JWT shape Apple requires — not a real signature
// against Apple, which is out of scope for an integration test.

const TEAM_ID = 'TEAM123456'
const CLIENT_ID = 'com.example.app'
const KEY_ID = 'KEY9876543'

async function makeTestPrivateKeyPem(): Promise<string> {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true })
  return exportPKCS8(privateKey)
}

test('produces a well-formed ES256 JWT with the expected header and claims', async () => {
  const privateKeyPem = await makeTestPrivateKeyPem()

  const jwt = await generateAppleClientSecret(
    CLIENT_ID,
    TEAM_ID,
    KEY_ID,
    privateKeyPem,
  )

  // Three base64url segments separated by dots.
  expect(jwt.split('.')).toHaveLength(3)

  const header = decodeProtectedHeader(jwt)
  expect(header.alg).toBe('ES256')
  expect(header.kid).toBe(KEY_ID)

  const claims = decodeJwt(jwt)
  expect(claims.iss).toBe(TEAM_ID)
  expect(claims.sub).toBe(CLIENT_ID)
  expect(claims.aud).toBe('https://appleid.apple.com')
  expect(claims.iat).toBeTypeOf('number')
  expect(claims.exp).toBeTypeOf('number')
  // Apple caps the client secret lifetime at 6 months; the helper uses 180d.
  expect((claims.exp as number) - (claims.iat as number)).toBe(
    180 * 24 * 60 * 60,
  )
})

test('rejects an invalid private key with a clear error', async () => {
  await expect(
    generateAppleClientSecret(CLIENT_ID, TEAM_ID, KEY_ID, 'not-a-valid-pem'),
  ).rejects.toThrow()
})
