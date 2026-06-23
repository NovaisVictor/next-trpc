import { SignJWT, importPKCS8 } from 'jose'

/**
 * Generates the Apple "Sign in with Apple" client secret.
 *
 * Apple does not accept a static client secret — it must be a short-lived
 * ES256 JWT signed with the private key (.p8) downloaded from the Apple
 * Developer console. Better Auth expects this JWT as `clientSecret`, so we
 * regenerate it on each auth init via the async `socialProviders.apple` form.
 *
 * Reference: https://www.better-auth.com/docs/authentication/apple
 */
export async function generateAppleClientSecret(
  clientId: string,
  teamId: string,
  keyId: string,
  privateKey: string,
): Promise<string> {
  const key = await importPKCS8(privateKey, 'ES256')
  const now = Math.floor(Date.now() / 1000)

  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setIssuer(teamId)
    .setSubject(clientId)
    .setAudience('https://appleid.apple.com')
    .setIssuedAt(now)
    .setExpirationTime(now + 180 * 24 * 60 * 60)
    .sign(key)
}
