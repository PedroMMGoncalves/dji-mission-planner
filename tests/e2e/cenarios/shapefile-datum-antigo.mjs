import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { lerChave } from '../apoio/persistencia.mjs'
import { shapefileZip } from '../../lib/shapefile.mjs'

// Um shapefile em Lisboa Hayford-Gauss com o .prj da ESRI entrava 201 m ao lado sem o dizer: o
// .prj não traz a passagem para WGS84. A posição certa vem do PROJ com a grelha da DGT.
const PRJ =
  'PROJCS["Lisboa_Hayford_Gauss_IGeoE",GEOGCS["GCS_Datum_Lisboa_Hayford",DATUM["D_Datum_Lisboa_Hayford",SPHEROID["International_1924",6378388.0,297.0]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",200000.0],PARAMETER["False_Northing",300000.0],PARAMETER["Central_Meridian",-8.131906111111112],PARAMETER["Scale_Factor",1.0],PARAMETER["Latitude_Of_Origin",39.66666666666666],UNIT["Meter",1.0]]'
const LOUSAL = [-8.427, 38.035]
const [X, Y] = [174198.113, 118727.663]
scenario('shapefile-datum-antigo', async () => {
  const ring = [
    [X, Y],
    [X, Y + 400],
    [X + 700, Y + 400],
    [X + 700, Y],
    [X, Y],
  ]
  const zip = join(OUT, 'lisboa-hayford-gauss.zip')
  writeFileSync(
    zip,
    await shapefileZip('lousal', [{ ring, props: { nome: 'Lousal' } }], { prj: PRJ }),
  )
  const { page, errors } = await openMission({ area: zip, dem: false })
  const nota = page.getByTestId('import-warning')
  await nota.waitFor({ timeout: 10000 })
  const canto = async () => {
    await page.waitForTimeout(900)
    const { ring: r } = await lerChave(page, 'dji-mission-planner:project:v1')
    return Math.min(
      ...r.map(([lon, lat]) =>
        Math.hypot((lon - LOUSAL[0]) * 111320 * Math.cos(0.6638), (lat - LOUSAL[1]) * 111000),
      ),
    )
  }
  const d = await canto()
  check('datum: a área fica a menos de 6 m do sítio certo', d < 6, `${d.toFixed(1)} m`)
  const texto = await nota.innerText()
  check('datum: o cartão diz o sistema e o erro', /EPSG:20790.*6 m/.test(texto), texto)
  await page.screenshot({ path: join(OUT, 'shapefile-datum-antigo.png') })
  check('datum: sem erros na consola', errors.length === 0, errors.join(' | '))
})
