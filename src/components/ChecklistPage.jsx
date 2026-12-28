import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { flightLogRows, groupApplies, mergeFlightLog, missingPlanRows } from '../data/checklist.js'
import { checklistNeeds } from '../data/sensorTypes.js'
import { translate, useLang, useT } from '../i18n.jsx'
import { imuText, planNoteText } from '../i18n/spec.js'
import { placeName } from '../i18n/places.js'
import { dayFlightOrder } from '../mission/fieldSheet.js'
import { editedRow, leftRow, matchFlightLog, planFlights } from '../mission/flownBlock.js'
import { flightOwnS } from '../mission/opsSummary.js'
import { safeFileStem } from '../utils/exporters.js'
import { BaseSheetPage } from './BaseFieldSheets.jsx'
import AssinaturasCard from './checklist/AssinaturasCard.jsx'
import Cabecalho from './checklist/Cabecalho.jsx'
import { COLS_GCP, COLS_VOO } from './checklist/campos.js'
import {
  chaveItem,
  faseInicial,
  gruposAbertos,
  hoje,
  linhaDeVoo,
  linhaVazia,
  proximoVoo,
  uid,
} from './checklist/estado.js'
import { fasesDe, fasesPara } from './checklist/fases.js'
import FasesCard from './checklist/FasesCard.jsx'
import FichasPorBase from './checklist/FichasPorBase.jsx'
import FichaVista from './checklist/FichaVista.jsx'
import IdentificacaoCard from './checklist/IdentificacaoCard.jsx'
import NotasCard from './checklist/NotasCard.jsx'
import OutraMissao from './checklist/OutraMissao.jsx'
import { PRINT_CSS } from './checklist/printCss.js'
import RegistoGcpsCard from './checklist/RegistoGcpsCard.jsx'
import RegistoVoosCard from './checklist/RegistoVoosCard.jsx'
import SegurancaKmz from './checklist/SegurancaKmz.jsx'
import { fmt, tr, UI } from './checklist/textos.js'

/* ------------------------------------------------------------------ *
 * Checklist de campo UAV — pré-campo, durante, pós-campo + relatório.
 * Persistência local automática, exportação JSON e impressão (A4).
 * As fases em separadores com o progresso, os grupos que fecham, itens
 * de 52 px e caixas de 24 px (com luvas); e a folha A4 de cada base, com
 * o código QR do ponto, para ver e imprimir (BaseSheetPage).
 *
 * Bilingue PT/EN com dicionário interno: o conteúdo é longo e muito
 * estruturado, pelo que cada texto vive junto do item a que pertence
 * como par `{ pt, en }`. As chaves de estado (checks) usam índices
 * fase/grupo/item e são, por isso, independentes da língua activa.
 * ------------------------------------------------------------------ */

/** A chave antiga, sem missão (a de quem actualizou); a de cada missão acrescenta-lhe o nome. */
export const STORAGE_KEY = 'dji-mission-planner:checklist:v1'
const SAVE_DELAY_MS = 400

/**
 * Chave do armazenamento POR MISSÃO (M3-U5): uma só checklist para todos os
 * projectos abria a missão de hoje com a missão, a plataforma e os itens
 * críticos de outra já marcados — e é o registo que se exporta e imprime.
 * A chave antiga (sem missão) é a de quem actualizou: lê-se uma vez.
 */
export function checklistStorageKey(missionName) {
  const slug = String(missionName ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${STORAGE_KEY}:${slug || 'missao'}`
}

/**
 * Lê o estado gravado do checklist. Corre uma vez, no inicializador
 * preguiçoso do `useState`: assim os átomos nascem já com os valores
 * gravados, em vez de nascerem vazios e serem corrigidos por um efeito —
 * que custava um render extra e deixava uma janela em que a gravação podia
 * escrever por cima da leitura (era o que o `hidratado` guardava).
 */
function lerChave(chave) {
  return objectoDe(lerTexto(chave))
}

/** O texto gravado numa chave (null: nada, ou armazenamento indisponível). */
function lerTexto(chave) {
  try {
    return window.localStorage.getItem(chave)
  } catch {
    return null
  }
}

/** O objecto de um texto gravado (null: vazio ou corrompido). */
function objectoDe(bruto) {
  try {
    const g = bruto ? JSON.parse(bruto) : null
    return g && typeof g === 'object' ? g : null
  } catch {
    /* dados corrompidos */
    return null
  }
}

/**
 * O que está gravado para esta missão: `dados` (a checklist desta missão,
 * ou vazia), `outra` (a checklist antiga, sem chave de missão, quando é de
 * outra missão e ainda não se decidiu o que lhe fazer) e `texto`, o texto
 * gravado na chave da missão (a base da fusão com o planeador).
 */
function lerGuardado(missionName) {
  const texto = lerTexto(checklistStorageKey(missionName))
  const propria = objectoDe(texto)
  if (propria) return { dados: propria, outra: null, texto }
  const antiga = lerChave(STORAGE_KEY)
  if (!antiga) return { dados: {}, outra: null, texto }
  const nome = antiga.missionName ?? antiga.missao?.missao ?? ''
  if (!nome || nome === missionName) return { dados: antiga, outra: null, texto }
  return { dados: {}, outra: { ...antiga, nome }, texto }
}

/* ------------------------------ Página ------------------------------ */

export default function ChecklistPage({
  missionName = '',
  droneLabel = '',
  sensorType = 'camera',
  faceMode = false, // liga o grupo 'face' quando houver missão de fachada
  corridorMode = false, // idem para o grupo 'corridor'
  blocks = [],
  // voo de cada bloco (layoutBlocks: byBlock), para numerar o registo de voos
  flightLabels = null,
  // ficha de campo por base (baseFieldSheets), com a área dividida e bases
  baseSheets = [],
  // a linha do dia por cima das fichas (daySummary)
  daySheets = null,
  plannedGcps = [],
  // um LiDAR que grava as suas fotografias (a L3) e o payload próprio
  pointCloud = false,
  own = false,
  // o que o ficheiro leva (planSpec), para os itens
  spec = null,
  terrainFollowOn = false,
  // acções de segurança escritas no KMZ (src/mission/safety.js)
  safety = null,
  // altura de regresso (RTH) e subida de descolagem escritas no KMZ (M3-U3)
  rthInfo = null,
  onBack,
}) {
  const lang = useLang()
  const t = useT()
  const L = (v) => tr(v, lang)
  const nGcps = plannedGcps?.length ?? 0
  const FASES = useMemo(() => {
    // o par PT/EN de um texto do dicionário: a checklist guarda os dois
    const par = (texto) => ({
      pt: texto((k, v) => translate('pt', k, v)),
      en: texto((k, v) => translate('en', k, v)),
    })
    const acq = spec?.acquisition ?? null
    return fasesPara(
      fasesDe({
        plano: spec ? par((tt) => planNoteText(tt, spec)) : null,
        sensorType,
        imu: acq?.imu ? par((tt) => imuText(tt, acq)) : null,
        gcps: nGcps,
        terrainFollowOn: Boolean(terrainFollowOn),
      }),
      checklistNeeds(
        { type: sensorType, pointCloud, own },
        {
          gcps: nGcps,
          calibration: Boolean(spec?.calibration),
        },
      ),
    )
  }, [spec, pointCloud, own, sensorType, nGcps, terrainFollowOn])

  // O estado gravado é lido UMA vez e semeia todos os átomos abaixo
  const [{ dados: guardado, outra: guardadoDeOutra, texto: textoLido }] = useState(() =>
    lerGuardado(missionName),
  )
  // a checklist antiga de outra missão, à espera de «Começar uma nova» ou «Continuar com esta»
  const [outraMissao, setOutraMissao] = useState(guardadoDeOutra)
  const [checked, setChecked] = useState(() =>
    guardado.checked && typeof guardado.checked === 'object' ? guardado.checked : {},
  )
  const [missao, setMissao] = useState(() => {
    const g = guardado.missao && typeof guardado.missao === 'object' ? guardado.missao : {}
    return {
      operador: '',
      local: '',
      ...g,
      // um valor vazio gravado não apaga o que vem do planeador
      missao: g.missao || missionName || '',
      plataforma: g.plataforma || droneLabel || '',
      data: g.data || hoje(),
    }
  })
  const [voos, setVoos] = useState(() =>
    Array.isArray(guardado.voos)
      ? guardado.voos.map((l) => ({ ...linhaVazia(COLS_VOO), ...l, _id: uid() }))
      : [linhaVazia(COLS_VOO), linhaVazia(COLS_VOO), linhaVazia(COLS_VOO)],
  )
  const [gcps, setGcps] = useState(() =>
    Array.isArray(guardado.gcps)
      ? guardado.gcps.map((l) => ({ ...linhaVazia(COLS_GCP), ...l, _id: uid() }))
      : Array.from({ length: 5 }, () => linhaVazia(COLS_GCP)),
  )
  const [notas, setNotas] = useState(() => ({
    anomalias: '',
    qualidade: '',
    condicoes: '',
    seguimento: '',
    ...(guardado.notas && typeof guardado.notas === 'object' ? guardado.notas : {}),
  }))

  /* -------- Só vista (não se grava nem se exporta): fase, grupos, voo -------- */
  const aplica = (g) => groupApplies(g, sensorType, { face: faceMode, corridor: corridorMode })
  const [fase, setFase] = useState(() => faseInicial(FASES, checked, aplica))
  const [abertos, setAbertos] = useState(() => gruposAbertos(FASES, checked))
  const [vooEscolhido, setVooEscolhido] = useState(/** @type {string|null} */ (null))
  // a folha A4 aberta (índice nas fichas) e a que se abriu por último
  const [ficha, setFicha] = useState(/** @type {number|null} */ (null))
  const [ultimaFicha, setUltimaFicha] = useState(/** @type {string|null} */ (null))
  // 'fichas' enquanto se imprimem as folhas de todas as bases
  const [imprimir, setImprimir] = useState(/** @type {string|null} */ (null))
  const cardRefs = useRef(/** @type {Record<string, HTMLButtonElement|null>} */ ({}))
  const prefixo = useId()

  /* ------------- Gravação automática com debounce simples ------------- */
  // Sem guarda de hidratação: o estado já nasce com o que estava gravado,
  // pelo que a primeira gravação reescreve exactamente o mesmo conteúdo.
  //
  // O registo de voos tem outro escritor: o planeador («Operação do dia»)
  // marca um voo feito escrevendo a «Hora fim» na linha dele, na mesma chave,
  // às vezes noutro separador. Antes de gravar relê-se a chave e, se outro a
  // escreveu desde o texto que a página conhece (o lido ao abrir ou o último
  // que gravou), junta-se o registo de lá ao daqui (mergeFlightLog); o
  // evento «storage» e o regresso ao separador trazem-no logo para o ecrã.
  // Sem outro escritor grava-se o mesmo texto de sempre. Ao sair da página
  // (voltar ao planeador, fechar ou recarregar o separador) a gravação por
  // fazer faz-se logo, em vez de se perder.
  const conhecido = useRef({ chave: checklistStorageKey(missionName), texto: textoLido })
  const ultimo = useRef(/** @type {any} */ (null))
  const pendente = useRef(false)
  const gravar = useRef((/** @type {boolean} */ noEcra) => {
    const e = ultimo.current
    if (!e || !pendente.current) return
    pendente.current = false
    const chave = checklistStorageKey(e.missionName)
    const agora = lerTexto(chave)
    let registo = e.voos
    // (com outra chave, de outra missão, não há base: grava-se por cima, como sempre)
    if (conhecido.current.chave === chave && agora !== conhecido.current.texto) {
      const base = objectoDe(conhecido.current.texto)?.voos
      const deLa = objectoDe(agora)?.voos
      registo = mergeFlightLog(e.voos, deLa, base, linhaDeVoo)
      if (noEcra && registo !== e.voos)
        setVoos((v) => (v === e.voos ? registo : mergeFlightLog(v, deLa, base, linhaDeVoo)))
    }
    const { missionName: nome, checked: c, missao: m, gcps: g, notas: n } = e
    const texto = JSON.stringify({
      missionName: nome,
      savedAt: hoje(),
      checked: c,
      missao: m,
      voos: registo,
      gcps: g,
      notas: n,
    })
    try {
      if (texto !== agora) window.localStorage.setItem(chave, texto)
      conhecido.current = { chave, texto }
    } catch {
      /* quota excedida ou modo privado — ignorar */
    }
  })
  useEffect(() => {
    ultimo.current = { missionName, checked, missao, voos, gcps, notas }
    pendente.current = true
    const t = setTimeout(() => gravar.current(true), SAVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [missionName, checked, missao, voos, gcps, notas])
  // ao sair: a gravação por fazer faz-se já (pagehide: fechar ou recarregar)
  useEffect(() => {
    const sair = () => gravar.current(false)
    window.addEventListener('pagehide', sair)
    return () => {
      window.removeEventListener('pagehide', sair)
      sair()
    }
  }, [])
  // o que o planeador gravou noutro separador, ou enquanto este esteve escondido
  useEffect(() => {
    const chave = checklistStorageKey(missionName)
    const trazer = (agora) => {
      const { chave: daBase, texto } = conhecido.current
      if (agora == null || daBase !== chave || agora === texto) return
      const base = objectoDe(texto)?.voos
      const deLa = objectoDe(agora)?.voos
      setVoos((v) => mergeFlightLog(v, deLa, base, linhaDeVoo))
      // o texto de lá passa a ser a base da fusão seguinte: duas escritas do
      // planeador antes de a página gravar (marcar e desmarcar o mesmo voo)
      // fundem-se uma de cada vez. A gravação por fazer, se correr antes do
      // render novo, leva já a fusão
      const e = ultimo.current
      if (e) ultimo.current = { ...e, voos: mergeFlightLog(e.voos, deLa, base, linhaDeVoo) }
      conhecido.current = { chave, texto: agora }
    }
    const aoGravar = (ev) => {
      if (ev.key === chave) trazer(ev.newValue)
    }
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') trazer(lerTexto(chave))
    }
    window.addEventListener('storage', aoGravar)
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      window.removeEventListener('storage', aoGravar)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [missionName])

  /** Continuar com a checklist antiga de outra missão: os dados passam para esta missão. */
  const continuarOutra = () => {
    if (!outraMissao) return
    const g = outraMissao
    if (g.checked && typeof g.checked === 'object') {
      setChecked(g.checked)
      setAbertos(gruposAbertos(FASES, g.checked))
    }
    setMissao((m) => ({
      ...m,
      ...(g.missao && typeof g.missao === 'object' ? g.missao : {}),
      missao: missionName || '',
      plataforma: droneLabel || '',
    }))
    if (Array.isArray(g.voos))
      setVoos(g.voos.map((l) => ({ ...linhaVazia(COLS_VOO), ...l, _id: uid() })))
    if (Array.isArray(g.gcps))
      setGcps(g.gcps.map((l) => ({ ...linhaVazia(COLS_GCP), ...l, _id: uid() })))
    if (g.notas && typeof g.notas === 'object') setNotas((n) => ({ ...n, ...g.notas }))
    esquecerOutra()
  }

  /** A checklist antiga fica esquecida: a desta missão começa do zero. */
  const esquecerOutra = () => {
    setOutraMissao(null)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignorar */
    }
  }

  /* ------------------------------ Acções ------------------------------ */
  const toggle = (k) => setChecked((c) => ({ ...c, [k]: !c[k] }))

  const setCampoMissao = (k, v) => setMissao((m) => ({ ...m, [k]: v }))
  const setNota = (k, v) => setNotas((n) => ({ ...n, [k]: v }))

  const editarLinha = (setter) => (idx, key, valor) =>
    setter((linhas) => linhas.map((l, i) => (i === idx ? { ...l, [key]: valor } : l)))

  // os voos do plano com o bloco de cada um: a linha de um voo feito guarda
  // o bloco voado (flownBlock.js), também quando se escreve aqui à mão
  const voosBloco = useMemo(() => planFlights(blocks, flightLabels), [blocks, flightLabels])
  const registo = useMemo(() => matchFlightLog(voos, voosBloco), [voos, voosBloco])
  // a linha quando se entrou na célula onde se escreve
  const entrada = useRef(/** @type {any} */ (null))
  const setCelulaVoo = (idx, key, valor) => {
    const antes = entrada.current?._id === voos[idx]?._id ? entrada.current : undefined
    setVoos((linhas) =>
      linhas.map((l, i) => (i === idx ? editedRow(l, key, valor, voosBloco, antes) : l)),
    )
  }
  const entrarCelulaVoo = (l) => {
    entrada.current = l
  }
  const sairCelulaVoo = (idx, key) => {
    const antes = entrada.current
    entrada.current = null
    if (!antes || antes._id !== voos[idx]?._id) return
    setVoos((linhas) => {
      const l = linhas[idx]
      const nova = l ? leftRow(l, key, voosBloco, antes) : l
      return nova === l ? linhas : linhas.map((x, i) => (i === idx ? nova : x))
    })
  }
  const setCelulaGcp = editarLinha(setGcps)

  const resumo = useMemo(() => {
    const porFase = {}
    let feitos = 0
    let total = 0
    FASES.forEach((fase) => {
      const itens = []
      fase.grupos.forEach((g, gi) => {
        if (!groupApplies(g, sensorType, { face: faceMode, corridor: corridorMode })) return
        g.itens.forEach((item) => {
          const texto = tr(item.texto, lang)
          const nota = tr(item.nota, lang)
          itens.push({
            texto: nota ? `${texto} (${nota})` : texto,
            concluido: !!checked[chaveItem(fase.id, gi, item.ii)],
            critico: !!item.critico,
          })
        })
      })
      const c = itens.filter((i) => i.concluido).length
      porFase[fase.id] = { itens, concluidos: c, total: itens.length }
      feitos += c
      total += itens.length
    })
    return { porFase, feitos, total }
  }, [checked, lang, sensorType, faceMode, corridorMode, FASES])

  // as contagens do ecrã: por fase e por grupo, com os críticos
  const contagens = useMemo(
    () =>
      FASES.map((fase) => {
        const grupos = {}
        let feitos = 0
        let total = 0
        let crit = 0
        let critFeitos = 0
        fase.grupos.forEach((g, gi) => {
          if (!groupApplies(g, sensorType, { face: faceMode, corridor: corridorMode })) return
          const c = { feitos: 0, total: g.itens.length, crit: 0, critFeitos: 0 }
          g.itens.forEach((item) => {
            const on = !!checked[chaveItem(fase.id, gi, item.ii)]
            if (on) c.feitos += 1
            if (item.critico) {
              c.crit += 1
              if (on) c.critFeitos += 1
            }
          })
          grupos[gi] = c
          feitos += c.feitos
          total += c.total
          crit += c.crit
          critFeitos += c.critFeitos
        })
        return { feitos, total, crit, critFeitos, grupos }
      }),
    [FASES, checked, sensorType, faceMode, corridorMode],
  )

  const importarBlocos = () => {
    if (!blocks || blocks.length === 0) return
    // pela ordem de voo, com o rótulo do voo (A-1), a área e o tempo
    // previsto com o trânsito da base; a duração fica para o piloto
    const novas = flightLogRows(blocks, flightLabels).map((l) => ({
      ...linhaVazia(COLS_VOO),
      ...l,
    }))
    setVoos((prev) => {
      const preenchidas = prev.filter((l) =>
        COLS_VOO.some((c) => String(l[c.key] ?? '').trim() !== ''),
      )
      // um voo que já tem linha (marcado feito no planeador, ou importado
      // antes) não se repete
      return [...preenchidas, ...missingPlanRows(preenchidas, novas, voosBloco)]
    })
  }

  const importarGcps = () => {
    if (!plannedGcps || plannedGcps.length === 0) return
    const novas = plannedGcps.map((g, i) => ({
      ...linhaVazia(COLS_GCP),
      n: String(i + 1),
      ident: g.id ?? `GCP-${String(i + 1).padStart(2, '0')}`,
      lat: Number.isFinite(g.point?.[1]) ? g.point[1].toFixed(6) : '',
      lon: Number.isFinite(g.point?.[0]) ? g.point[0].toFixed(6) : '',
      crs: 'WGS84',
    }))
    setGcps((prev) => {
      const preenchidas = prev.filter((l) =>
        COLS_GCP.some((c) => String(l[c.key] ?? '').trim() !== ''),
      )
      return [...preenchidas, ...novas]
    })
  }

  const limpar = () => {
    if (!window.confirm(L(UI.clearConfirm))) {
      return
    }
    setChecked({})
    setAbertos(gruposAbertos(FASES, {}))
    setMissao({
      operador: '',
      missao: missionName || '',
      local: '',
      plataforma: droneLabel || '',
      data: hoje(),
    })
    setVoos([linhaVazia(COLS_VOO), linhaVazia(COLS_VOO), linhaVazia(COLS_VOO)])
    setGcps(Array.from({ length: 5 }, () => linhaVazia(COLS_GCP)))
    setNotas({ anomalias: '', qualidade: '', condicoes: '', seguimento: '' })
    try {
      window.localStorage.removeItem(checklistStorageKey(missionName))
    } catch {
      /* ignorar */
    }
  }

  const semId = (linhas) => linhas.map(({ _id, ...resto }) => resto)

  const exportarJSON = () => {
    const payload = {
      idioma: lang,
      missao: { ...missao },
      checklist: {
        pre: resumo.porFase.pre,
        durante: resumo.porFase.durante,
        pos: resumo.porFase.pos,
      },
      voos: semId(voos),
      gcps: semId(gcps),
      notas: { ...notas },
      exportado_em: new Date().toISOString(),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `checklist-${safeFileStem(missao.missao)}-${missao.data || hoje()}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const imprimirPreenchido = () => window.print()

  const imprimirEmBranco = () => {
    document.body.classList.add('print-blank')
    window.print()
    document.body.classList.remove('print-blank')
  }

  /* ---------------------- Voos do plano e fichas ---------------------- */
  // os voos do plano pela ordem de voo, com os rótulos do registo (A-1)
  const voosPlano = useMemo(() => {
    if (!Array.isArray(blocks) || blocks.length === 0) return []
    const info = (b) => flightLabels?.[b.id] ?? null
    return [...blocks]
      .sort((a, b) => (info(a)?.flight ?? a.id) - (info(b)?.flight ?? b.id))
      .map((b, i) => ({
        label: info(b)?.flightLabel || String(b.id ?? i + 1),
        color: info(b)?.color ?? null,
        timeS: flightOwnS(b),
        transitS: info(b)?.transitS ?? 0,
      }))
  }, [blocks, flightLabels])
  const vooAtual = vooEscolhido ?? proximoVoo(voosPlano, registo.done)
  const fichaDoVoo = useMemo(() => {
    const m = new Map()
    for (const s of baseSheets) for (const f of s.flights ?? []) m.set(f.flightLabel, { s, f })
    return m
  }, [baseSheets])
  // a linha de um voo feito é a do seu bloco, com o rótulo que tiver; uma
  // linha feita sem voo no plano não tem cor
  const rotuloActual = (l) => {
    const feito = registo.flightOf.get(l)
    if (feito) return feito.label
    return registo.unmatched.includes(l) ? null : String(l?.n ?? '').trim()
  }
  const corDoVoo = (l) => voosPlano.find((v) => v.label === rotuloActual(l))?.color ?? null

  // a linha do voo escolhido: a base, a zona, o RTH, o tempo, o KMZ e o registo
  const infoVoo = (() => {
    const v = voosPlano.find((x) => x.label === vooAtual)
    if (!v) return ''
    const partes = []
    const x = fichaDoVoo.get(v.label)
    if (x) {
      partes.push(placeName(t, x.s))
      if (Number.isFinite(x.s.radiusM))
        partes.push(fmt(L(UI.flightZone), { r: Math.round(x.s.radiusM) }))
      const rth = x.f.rthM ?? x.s.rthM
      if (rth != null) partes.push(`RTH ${Math.round(rth)} m`)
      if (Number.isFinite(x.f.totalS))
        partes.push(
          fmt(L(UI.flightTime), { m: Math.round(x.f.totalS / 60) }) +
            (x.f.pctUseful != null ? ` (${fmt(L(UI.flightPct), { p: x.f.pctUseful })})` : ''),
        )
      if (x.f.file) partes.push(x.f.file)
    } else if (Number.isFinite(v.timeS)) {
      partes.push(fmt(L(UI.flightPlanned), { m: Math.round((v.timeS + v.transitS) / 60) }))
    }
    const linha = voos.find((l) => rotuloActual(l) === v.label)
    const ini = String(linha?.inicio ?? '').trim()
    const fim = String(linha?.fim ?? '').trim()
    if (ini || fim) partes.push(fmt(L(UI.flightLogged), { a: ini || '—', b: fim || '—' }))
    return partes.join(' · ')
  })()

  // o que a folha A4 de cada base leva da checklist: a ordem do dia, a
  // identificação, as acções de segurança e os críticos da descolagem (o
  // grupo 1 da fase Durante: os índices dos grupos não mudam)
  const ordemDia = useMemo(() => dayFlightOrder(baseSheets), [baseSheets])
  const descolagem = FASES.find((f) => f.id === 'durante')?.grupos[1]
  const sheetProps = {
    order: ordemDia,
    missionName: missao.missao,
    droneLabel: missao.plataforma,
    date: missao.data,
    pilot: missao.operador,
    safety,
    criticalItems: (descolagem?.itens ?? [])
      .filter((item) => item.critico)
      .map((item) => (item.nota ? `${L(item.texto)} (${L(item.nota)})` : L(item.texto))),
  }

  const abrirFicha = (i) => {
    setFicha(i)
    setUltimaFicha(baseSheets[i]?.id ?? null)
  }
  const fecharFicha = () => {
    const id = baseSheets[ficha]?.id
    // a checklist deixa de estar inerte antes de o foco voltar ao cartão
    flushSync(() => setFicha(null))
    if (id != null) cardRefs.current[id]?.focus()
  }
  // as folhas de todas as bases só existem enquanto se imprimem
  const imprimirFichas = () => {
    flushSync(() => setImprimir('fichas'))
    window.print()
    setImprimir(null)
  }

  /* ---------------------------- Cabeçalho ---------------------------- */
  const nBases = baseSheets.filter((s) => !s.calibration).length
  const nVoos = voosPlano.length
  const voosTxt =
    nVoos === 0
      ? ''
      : nBases > 0
        ? nVoos === 1
          ? L(UI.flightBase)
          : nBases === 1
            ? fmt(L(UI.flightsBase), { n: nVoos })
            : fmt(L(UI.flightsBases), { n: nVoos, b: nBases })
        : nVoos === 1
          ? L(UI.flightOne)
          : fmt(L(UI.flights), { n: nVoos })
  const subtitulo = [missao.missao, missao.plataforma, voosTxt].filter(Boolean).join(' · ')

  const pctGlobal = resumo.total ? Math.round((resumo.feitos / resumo.total) * 100) : 0
  const critPorFazer = contagens.reduce((n, c) => n + c.crit - c.critFeitos, 0)
  const ids = (id) => ({
    tab: `${prefixo}-tab-${id}`,
    painel: `${prefixo}-painel-${id}`,
    titulo: `${prefixo}-titulo-${id}`,
    progresso: `${prefixo}-progresso-${id}`,
  })
  // setas, Home e End entre os separadores (o foco segue a escolha)
  const teclaFase = (e, i) => {
    const n = FASES.length
    const destino = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[
      e.key
    ]
    if (destino === undefined) return
    e.preventDefault()
    setFase(FASES[destino].id)
    document.getElementById(ids(FASES[destino].id).tab)?.focus()
  }
  const temLado = Boolean(safety) || baseSheets.length > 0

  return (
    <div
      className="chk-root min-h-full bg-slate-950 text-slate-100"
      data-imprimir={imprimir ?? (ficha != null ? 'ficha' : 'checklist')}
    >
      <style>{PRINT_CSS}</style>

      <div className="chk-page" inert={ficha != null}>
        {/* -------------------------- Cabeçalho -------------------------- */}
        <Cabecalho
          onBack={onBack}
          L={L}
          subtitulo={subtitulo}
          exportarJSON={exportarJSON}
          imprimirPreenchido={imprimirPreenchido}
          imprimirEmBranco={imprimirEmBranco}
          limpar={limpar}
        />

        <main className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 pb-8 pt-5 sm:px-8">
          {outraMissao && (
            <OutraMissao
              L={L}
              outraMissao={outraMissao}
              esquecerOutra={esquecerOutra}
              continuarOutra={continuarOutra}
            />
          )}

          {/* ---------------------- Campos da missão ---------------------- */}
          <IdentificacaoCard
            prefixo={prefixo}
            L={L}
            missao={missao}
            setCampoMissao={setCampoMissao}
          />

          <div
            className={`chk-colunas grid items-start gap-5 ${
              temLado ? 'xl:grid-cols-[minmax(0,1fr)_468px]' : ''
            }`}
          >
            {/* ------------------- Checklist em fases ------------------- */}
            <FasesCard
              prefixo={prefixo}
              L={L}
              resumo={resumo}
              pctGlobal={pctGlobal}
              critPorFazer={critPorFazer}
              FASES={FASES}
              ids={ids}
              contagens={contagens}
              fase={fase}
              setFase={setFase}
              teclaFase={teclaFase}
              voosPlano={voosPlano}
              vooAtual={vooAtual}
              setVooEscolhido={setVooEscolhido}
              infoVoo={infoVoo}
              sensorType={sensorType}
              faceMode={faceMode}
              corridorMode={corridorMode}
              checked={checked}
              toggle={toggle}
              abertos={abertos}
              setAbertos={setAbertos}
            />

            {temLado && (
              <div className="chk-lado grid items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
                {safety && <SegurancaKmz safety={safety} rthInfo={rthInfo} t={t} L={L} />}
                {baseSheets.length > 0 && (
                  <FichasPorBase
                    sheets={baseSheets}
                    day={daySheets}
                    onOpen={abrirFicha}
                    onPrintAll={imprimirFichas}
                    ultima={ultimaFicha}
                    cardRefs={cardRefs}
                    t={t}
                    L={L}
                  />
                )}
              </div>
            )}
          </div>

          {/* ------------------------ Registo de voos ---------------------- */}
          <RegistoVoosCard
            prefixo={prefixo}
            L={L}
            blocks={blocks}
            importarBlocos={importarBlocos}
            setVoos={setVoos}
            voos={voos}
            setCelulaVoo={setCelulaVoo}
            sairCelulaVoo={sairCelulaVoo}
            corDoVoo={corDoVoo}
            entrarCelulaVoo={entrarCelulaVoo}
          />

          {/* --------------------------- GCPs ----------------------------- */}
          <RegistoGcpsCard
            prefixo={prefixo}
            L={L}
            plannedGcps={plannedGcps}
            importarGcps={importarGcps}
            setGcps={setGcps}
            gcps={gcps}
            setCelulaGcp={setCelulaGcp}
          />

          {/* --------------------------- Notas ---------------------------- */}
          <NotasCard prefixo={prefixo} L={L} notas={notas} setNota={setNota} />

          {/* ------------------------ Assinaturas -------------------------- */}
          <AssinaturasCard prefixo={prefixo} L={L} />
        </main>
      </div>

      {ficha != null && baseSheets[ficha] && (
        <FichaVista
          sheets={baseSheets}
          index={ficha}
          onIndex={abrirFicha}
          onClose={fecharFicha}
          onPrintAll={imprimirFichas}
          sheetProps={sheetProps}
          t={t}
          L={L}
        />
      )}

      {imprimir === 'fichas' && (
        // fora do ecrã mas com a largura da folha: cada uma mede-se para caber na página
        <div
          className="chk-fichas-impressao pointer-events-none invisible absolute left-[-10000px] top-0"
          data-testid="sheets-print"
        >
          {baseSheets.map((s, i) => (
            <BaseSheetPage
              key={s.id}
              sheet={s}
              index={i}
              total={baseSheets.length}
              {...sheetProps}
            />
          ))}
        </div>
      )}
    </div>
  )
}
