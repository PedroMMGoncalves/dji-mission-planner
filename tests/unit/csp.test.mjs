/** A política de conteúdo do site deixa carregar o que a aplicação usa, e mais nada. */
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { CSP, DATA_HOSTS, MAP_HOSTS, TERRAIN_HOSTS, cspPlugin } from '../../scripts/csp.mjs'

const src = new URL('../../src/', import.meta.url)
const codigo = readdirSync(src, { recursive: true })
  .filter((f) => /\.jsx?$/.test(String(f)))
  .map((f) => readFileSync(new URL(String(f).replaceAll('\\', '/'), src), 'utf8'))
  .join('\n')
// os serviços de mosaicos e WMS que o código pede
const pedidos = new Set(
  [...codigo.matchAll(/https:\/\/([\w.-]+)[^\s'"`]*(\{z\}|\$\{z\}|WMSServer|geoserver)/g)].map(
    (m) => `https://${m[1]}`,
  ),
)

describe('CSP', () => {
  test('todos os serviços de mapas e de relevo do código estão na lista, e a lista não tem outros', () => {
    const lista = [...MAP_HOSTS, ...TERRAIN_HOSTS].map((u) => new URL(u).origin)
    // o LNEG monta-se com o nome do serviço no meio do endereço
    expect([...pedidos].sort()).toEqual([...new Set(lista)].sort())
  })
  test('a cópia da ANAC pode ler-se, e só no repositório da aplicação', () => {
    const url = /ANAC_COPY_URL =\s*'([^']+)'/.exec(codigo)[1]
    expect(DATA_HOSTS.filter((h) => url.startsWith(h))).toHaveLength(1)
    expect(DATA_HOSTS).toHaveLength(1)
  })
  test('sem scripts escritos na página nem avaliados, e sem formulários ou objectos', () => {
    const regra = (k) => CSP.split('; ').find((r) => r.startsWith(`${k} `))
    expect(regra('script-src')).toBe("script-src 'self' 'wasm-unsafe-eval'")
    expect(regra('default-src')).toBe("default-src 'none'")
    expect(regra('object-src')).toBe("object-src 'none'")
    expect(regra('form-action')).toBe("form-action 'none'")
    expect(CSP).not.toMatch(/[*"]|http:/)
  })
  test('entra na página antes de qualquer script, e só na build', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    const p = cspPlugin()
    const feito = p.transformIndexHtml(html)
    expect(p.apply).toBe('build')
    expect(feito.indexOf(CSP)).toBeGreaterThan(0)
    expect(feito.indexOf(CSP)).toBeLessThan(feito.indexOf('<script'))
    expect(() => p.transformIndexHtml('<html></html>')).toThrow(/charset/)
  })
})
