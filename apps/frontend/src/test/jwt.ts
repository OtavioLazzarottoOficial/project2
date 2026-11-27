function base64Url(value: object) {
  return btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Gera um JWT não assinado apenas para testes do cliente. */
export function makeTestToken(claims: Record<string, unknown> = {}) {
  const payload = { sub: '9b2f1c1e-1f7e-4d6b-9a57-0c1f7d2b8e11', ...claims }
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url(payload)}.signature`
}
