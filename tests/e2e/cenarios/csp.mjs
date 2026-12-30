import { check, contexto, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'

// A política de conteúdo do site (scripts/csp.mjs), posta à prova no navegador. Os outros
// cenários falham se a aplicação a violar; este tenta o que ela tem de recusar.

scenario('csp', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  // o leitor do LERC: um módulo WebAssembly que vem dentro do código
  const wasm = await page.evaluate(async () => {
    const r = await fetch('data:application/wasm;base64,AGFzbQEAAAA=')
    return (await WebAssembly.instantiate(await r.arrayBuffer())).instance instanceof
      WebAssembly.Instance
      ? 'ok'
      : 'não'
  })
  check('CSP: o módulo que lê os GeoTIFF em LERC carrega', wasm === 'ok', wasm)
  check('CSP: a aplicação abre sem a violar', !contexto().csp, contexto().csp ?? '')

  const recusas = await page.evaluate(async () => {
    const vistas = []
    document.addEventListener('securitypolicyviolation', (e) => vistas.push(e.effectiveDirective))
    const s = document.createElement('script')
    s.textContent = 'window.__entrou = true'
    document.body.append(s)
    const d = document.createElement('div')
    d.innerHTML = '<img src="data:," onerror="window.__entrou = true">'
    d.hidden = true
    document.body.append(d)
    const fora = await fetch('https://example.com/').then(
      () => 'passou',
      () => 'recusado',
    )
    await new Promise((r) => setTimeout(r, 300))
    s.remove()
    d.remove()
    return { entrou: Boolean(window.__entrou), fora, vistas }
  })
  check(
    'CSP: um script metido na página não corre, e os dados não saem para outro endereço',
    !recusas.entrou &&
      recusas.fora === 'recusado' &&
      recusas.vistas.some((v) => v.startsWith('script-src')) &&
      recusas.vistas.includes('connect-src'),
    recusas.vistas.join(', '),
  )
  // as recusas de cima são de propósito
  contexto().csp = null
  check('CSP: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
