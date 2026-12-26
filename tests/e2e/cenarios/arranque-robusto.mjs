import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { bodyText, exportReady, openMission } from '../apoio/pagina.mjs'

// M3-C6: com o armazenamento recusado (dados de sites bloqueados) a página
// ficava em branco ao ler a língua.
scenario('armazenamento-recusado-abre', async () => {
  const { page, errors } = await openMission({
    disclaimer: false,
    initScript: () => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('blocked', 'SecurityError')
        },
      })
    },
  })
  await page.waitForTimeout(2000)
  const filhos = await page.locator('#root').evaluate((r) => r.childElementCount)
  check(
    'armazenamento recusado: a aplicação abre',
    filhos > 0 && /DJI Mission Planner/.test(await bodyText(page)),
  )
  // a gravação automática falhou: o projecto do cabeçalho di-lo
  const projecto = await page.evaluate(
    () =>
      document
        .querySelector(
          'header button[aria-label^="Projecto "], header button[aria-label^="Project "]',
        )
        ?.getAttribute('aria-label') ?? '',
  )
  check(
    'armazenamento recusado: o cabeçalho diz que o projecto não está gravado',
    /, (não gravado|not saved)$/.test(projecto),
    projecto,
  )
  check('armazenamento recusado: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// M3-C4: sem rede, o bloco do relatório que não chega apagava a aplicação
// inteira; agora a janela diz que não abriu e «Fechar» repõe o planeador.
scenario('relatorio-sem-bloco-nao-apaga-a-app', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false, abort: /MissionReport-/ })
  await exportReady(page)
  await page
    .getByRole('button', { name: /Relatório|Report/ })
    .first()
    .click()
  const boundary = page.getByTestId('error-boundary-window')
  await boundary.waitFor({ state: 'visible', timeout: 20000 })
  check(
    'bloco em falta: a fronteira de erro diz que a janela não abriu',
    /não abriu|could not open/.test(await boundary.innerText()),
  )
  await boundary.getByRole('button', { name: /^Fechar$|^Close$/ }).click()
  await page.waitForTimeout(500)
  check(
    'bloco em falta: o planeador continua, com o botão de exportar',
    (await headerExport(page).count()) === 1 &&
      (await page.getByTestId('error-boundary-window').count()) === 0,
  )
  // o único erro admissível é o do próprio bloco que não chegou
  const outros = errors.filter((e) => !/dynamically imported module|Failed to fetch/i.test(e))
  check('bloco em falta: sem outros erros de página', outros.length === 0, outros.join(' | '))
  await page.close()
  return { page }
})

// M3-C5/C7: um projecto gravado com coordenadas que não são números
// deixava a página em branco em todos os arranques; agora é recusado, fica
// numa cópia datada e a aplicação diz porquê.
scenario('projecto-gravado-malformado', async () => {
  const { page, errors } = await openMission({
    dem: false,
    initScript: () =>
      localStorage.setItem(
        'dji-mission-planner:project:v1',
        JSON.stringify({
          version: 2,
          missionName: 'mau',
          ring: [
            ['a', 'b'],
            ['c', 'd'],
            ['e', 'f'],
          ],
        }),
      ),
  })
  await page.waitForTimeout(1500)
  const filhos = await page.locator('#root').evaluate((r) => r.childElementCount)
  check('projecto malformado: a aplicação abre', filhos > 0)
  check(
    'projecto malformado: diz que o projecto gravado não foi lido e ficou em cópia',
    /não foi lido|could not be read/.test(await bodyText(page)),
  )
  const chaves = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.includes(':recusado:')),
  )
  check('projecto malformado: a cópia datada existe', chaves.length === 1, chaves.join(','))
  check('projecto malformado: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
