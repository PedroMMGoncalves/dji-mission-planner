import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  flightLogRows,
  groupApplies,
  mergeChecklist,
  previousPlanRows,
  syncFlightLog,
} from '../data/checklist.js'
import { parseStored, storedChecklist } from '../data/checklistStore.js'
import { checklistNeeds } from '../data/sensorTypes.js'
import { translate, useLang, useT } from '../i18n.jsx'
import { imuText, planNoteText } from '../i18n/spec.js'
import { placeName } from '../i18n/places.js'
import { dayFlightOrder } from '../mission/fieldSheet.js'
import {
  editedRow,
  leftRow,
  matchFlightLog,
  planFlights,
  rowFilled,
  rowMode,
} from '../mission/flownBlock.js'
import { checklistText, keepOtherChecklist, storeChecklistText } from '../hooks/useFlightLog.js'
import { flightOwnS } from '../mission/opsSummary.js'
import { safeFileStem } from '../utils/exporters.js'
import { UnsavedChecklistNotice } from './SaveNotice.jsx'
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

const SAVE_DELAY_MS = 400

/** O texto gravado numa chave, ou só nesta sessão (null: nada). */
const lerTexto = checklistText

/** Sempre o mesmo: o registo acerta-se com o plano quando os blocos mudam de identidade. */
const SEM_BLOCOS = []

const linhasVazias = (cols, n) => Array.from({ length: n }, () => linhaVazia(cols))

/** Sem o que é só da página, para o ficheiro exportado. */
const semId = (linhas) => linhas.map(({ _id, ...resto }) => resto)

/* ------------------------------ Página ------------------------------ */

export default function ChecklistPage({
  missionName = '',
  droneLabel = '',
  sensorType = 'camera',
  faceMode = false, // liga o grupo 'face' quando houver missão de fachada
  corridorMode = false, // idem para o grupo 'corridor'
  missionMode = 'area',
  blocks = SEM_BLOCOS,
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
  // a calibração do IMU faz-se à mão (o Mapper+), e o KMZ não a leva
  manualImu = false,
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
        imu: acq?.imu
          ? par((tt) => imuText(tt, acq))
          : manualImu
            ? par((tt) => tt('spec.imuManual'))
            : null,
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
  }, [spec, pointCloud, own, manualImu, sensorType, nGcps, terrainFollowOn])

  // O estado gravado lê-se UMA vez, no inicializador preguiçoso do `useState`,
  // e semeia todos os átomos abaixo: nascem já com os valores gravados, em vez
  // de nascerem vazios e serem corrigidos por um efeito. Vale porque a página
  // só se monta com o nome da missão já reposto (App.jsx): lida com o nome por
  // omissão, gravava-se vazia por cima da verdadeira.
  const [gravada] = useState(() => storedChecklist(missionName, lerTexto))
  const guardado = gravada.data ?? {}
  const chave = gravada.key
  // a checklist gravada por outra missão numa chave antiga, à espera de
  // «Começar uma nova» ou «Continuar com esta»
  const [outraMissao, setOutraMissao] = useState(() =>
    gravada.other ? { ...gravada.other.data, nome: gravada.other.name } : null,
  )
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
  // as linhas dos registos enquanto se imprime em branco
  const [branco, setBranco] = useState(/** @type {{voos: any[], gcps: any[]}|null} */ (null))
  const cardRefs = useRef(/** @type {Record<string, HTMLButtonElement|null>} */ ({}))
  const prefixo = useId()

  /* ------------- Gravação automática com debounce simples ------------- */
  // A página monta-se já com a missão certa (o App espera pelo projecto
  // gravado, e outra missão é outra montagem): a chave não muda enquanto ela
  // está aberta. Só se grava o que se mexeu: abrir a checklist para a ver não
  // escreve nada, e o estado vazio com que se nasce nunca fica por cima do
  // que lá está.
  //
  // O registo de voos tem outro escritor: o planeador («Operação do dia»)
  // marca um voo feito escrevendo a «Hora fim» na linha dele, na mesma chave,
  // às vezes noutro separador, e a própria checklist pode estar aberta em
  // dois. Antes de gravar relê-se a chave e, se outro a escreveu desde o que
  // a página conhece (o lido ao abrir ou o último que gravou), junta-se o de
  // lá ao daqui (mergeChecklist); o evento «storage» e o regresso ao separador
  // trazem-no logo para o ecrã. Sem outro escritor grava-se o mesmo texto de
  // sempre. Ao sair da página (voltar ao planeador, fechar, recarregar ou
  // esconder o separador) a gravação por fazer faz-se logo, em vez de se
  // perder.
  const [semente] = useState(() => ({ checked, missao, voos, gcps, notas }))
  const conhecido = useRef({ texto: gravada.text, estado: semente })
  const ultimo = useRef(/** @type {any} */ (null))
  const pendente = useRef(false)
  // o que outro escreveu junta-se ao ecrã e ao que está por gravar, e passa a
  // ser a base da fusão seguinte: duas escritas do planeador antes de a
  // página gravar (marcar e desmarcar o mesmo voo) fundem-se uma de cada vez
  const juntar = useRef((/** @type {string|null} */ texto) => {
    const base = conhecido.current.estado
    const deLa = parseStored(texto)
    conhecido.current = { texto, estado: deLa ? { ...base, ...deLa } : base }
    if (!deLa) return
    const parte = (k) => (v) => mergeChecklist({ [k]: v }, deLa, base, linhaDeVoo)[k]
    setChecked(parte('checked'))
    setMissao(parte('missao'))
    setVoos(parte('voos'))
    setGcps(parte('gcps'))
    setNotas(parte('notas'))
    const e = ultimo.current
    if (e) ultimo.current = { ...e, ...mergeChecklist(e, deLa, base, linhaDeVoo) }
  })
  const gravar = useRef(() => {
    if (!ultimo.current || !pendente.current) return
    pendente.current = false
    const agora = lerTexto(chave)
    if (agora !== conhecido.current.texto) juntar.current(agora)
    const { missionName: nome, ...estado } = ultimo.current
    const texto = JSON.stringify({
      missionName: nome,
      savedAt: hoje(),
      checked: estado.checked,
      missao: estado.missao,
      voos: estado.voos,
      gcps: estado.gcps,
      notas: estado.notas,
    })
    // se o browser recusar, fica nesta sessão e o aviso di-lo (UnsavedNotice)
    if (texto !== agora) storeChecklistText(chave, texto)
    conhecido.current = { texto, estado }
  })
  useEffect(() => {
    ultimo.current = { missionName, checked, missao, voos, gcps, notas }
    // por mexer: nada a gravar (os dados da chave antiga passam para a da missão)
    const intacta =
      checked === semente.checked &&
      missao === semente.missao &&
      voos === semente.voos &&
      gcps === semente.gcps &&
      notas === semente.notas
    if (intacta && !gravada.from && !pendente.current) return undefined
    pendente.current = true
    const t = setTimeout(() => gravar.current(), SAVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [missionName, checked, missao, voos, gcps, notas, semente, gravada])
  // ao sair: a gravação por fazer faz-se já (fechar, recarregar ou esconder)
  useEffect(() => {
    const sair = () => gravar.current()
    const esconder = () => {
      if (document.visibilityState === 'hidden') sair()
    }
    window.addEventListener('pagehide', sair)
    document.addEventListener('visibilitychange', esconder)
    return () => {
      window.removeEventListener('pagehide', sair)
      document.removeEventListener('visibilitychange', esconder)
      sair()
    }
  }, [])
  // o que se gravou noutro separador, ou enquanto este esteve escondido
  useEffect(() => {
    const trazer = (agora) => {
      if (agora == null || agora === conhecido.current.texto) return
      juntar.current(agora)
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
  }, [chave])

  /** Continuar com a checklist antiga de outra missão: os dados copiam-se para esta missão. */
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

  /**
   * Respondido: a desta missão passa a existir, e não se volta a perguntar. A outra não se
   * apaga: fica guardada na missão dela, e abre-se com ela.
   */
  const esquecerOutra = () => {
    if (gravada.other) keepOtherChecklist(gravada.other)
    setOutraMissao(null)
    setNotas((n) => ({ ...n }))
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
  // pela ordem de voo, com o rótulo do voo (A-1), a área e o tempo previsto com
  // o trânsito da base; a duração fica para o piloto
  const linhasDoPlano = useMemo(
    () =>
      flightLogRows(blocks, flightLabels).map((l) => ({
        ...linhaVazia(COLS_VOO),
        ...l,
      })),
    [blocks, flightLabels],
  )
  // o plano mudou (ou a página abriu): as linhas dele acertam-se com o de agora.
  // As feitas e as escritas ficam; só saem e mudam as que ninguém escreveu
  const [planoVisto, setPlanoVisto] = useState(/** @type {any} */ (null))
  if (planoVisto !== voosBloco) {
    setPlanoVisto(voosBloco)
    setVoos((v) => syncFlightLog(v, linhasDoPlano, voosBloco))
  }
  const registo = useMemo(() => matchFlightLog(voos, voosBloco), [voos, voosBloco])
  const deAntes = useMemo(() => previousPlanRows(voos, voosBloco), [voos, voosBloco])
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

  // cada voo do plano fica com a sua linha, uma só: um que já a tem (marcado
  // feito no planeador, ou importado antes) não se repete
  const importarBlocos = () =>
    setVoos((prev) =>
      syncFlightLog(prev.filter(rowFilled), linhasDoPlano, voosBloco, { add: true }),
    )

  const gcpsDoPlano = () =>
    (plannedGcps ?? []).map((g, i) => ({
      ...linhaVazia(COLS_GCP),
      n: String(i + 1),
      ident: g.id ?? `GCP-${String(i + 1).padStart(2, '0')}`,
      lat: Number.isFinite(g.point?.[1]) ? g.point[1].toFixed(6) : '',
      lon: Number.isFinite(g.point?.[0]) ? g.point[0].toFixed(6) : '',
      crs: 'WGS84',
    }))
  const importarGcps = () => {
    if (!plannedGcps || plannedGcps.length === 0) return
    const novas = gcpsDoPlano()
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
      window.localStorage.removeItem(chave)
    } catch {
      /* ignorar */
    }
  }

  const exportarJSON = () => {
    const payload = {
      idioma: lang,
      missao: { ...missao },
      checklist: {
        pre: resumo.porFase.pre,
        durante: resumo.porFase.durante,
        pos: resumo.porFase.pos,
      },
      // uma linha de um plano anterior di-lo: o rótulo dela pode ser hoje o de outro voo
      voos: semId(voos.map((l) => (deAntes.has(l) ? { ...l, plano: 'anterior' } : l))),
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
    // as linhas em branco são as do plano: uma por voo, e uma por GCP planeado
    flushSync(() =>
      setBranco({
        voos: linhasDoPlano.length > 0 ? linhasDoPlano : linhasVazias(COLS_VOO, 3),
        gcps: nGcps > 0 ? gcpsDoPlano() : linhasVazias(COLS_GCP, 5),
      }),
    )
    document.body.classList.add('print-blank')
    window.print()
    document.body.classList.remove('print-blank')
    setBranco(null)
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
    return deAntes.has(l) ? null : String(l?.n ?? '').trim()
  }
  /** O que se diz por baixo do rótulo: o plano a que a linha pertence, ou o rótulo de hoje. */
  const notaDoVoo = (l) => {
    const modo = rowMode(l)
    if ((l?.modo || l?.bloco) && modo !== missionMode) {
      const nome = t(`mode.${modo}`)
      return { text: nome, title: fmt(L(UI.otherMode), { m: nome }) }
    }
    if (deAntes.has(l)) {
      const { altura, espaco } = l.bloco?.missao ?? {}
      const partes = [
        Number.isFinite(altura) && fmt(L(UI.planHeight), { m: altura }),
        Number.isFinite(espaco) && fmt(L(UI.planSpacing), { m: espaco }),
      ].filter(Boolean)
      return {
        text: L(UI.previousPlan),
        title: partes.length
          ? fmt(L(UI.previousPlanOf), { p: partes.join(' · ') })
          : L(UI.previousPlanTitle),
      }
    }
    const agora = registo.flightOf.get(l)?.label
    if (!agora || agora === String(l?.n ?? '').trim()) return null
    return {
      text: fmt(L(UI.nowFlight), { v: agora }),
      title: fmt(L(UI.nowFlightTitle), { v: agora }),
    }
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
  const nBases = baseSheets.filter((s) => !s.calibration && !s.target).length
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

      <UnsavedChecklistNotice />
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
            voos={branco?.voos ?? voos}
            emBranco={Boolean(branco)}
            // sem câmara não há imagens que contar, e só a Área tem uma área por voo
            escondidas={[
              sensorType === 'magnetometer' && 'imagens',
              missionMode !== 'area' && 'area',
            ].filter(Boolean)}
            setCelulaVoo={setCelulaVoo}
            sairCelulaVoo={sairCelulaVoo}
            corDoVoo={corDoVoo}
            notaDoVoo={notaDoVoo}
            entrarCelulaVoo={entrarCelulaVoo}
          />

          {/* --------------------------- GCPs ----------------------------- */}
          {/* (um levantamento magnético não os usa: só se os houver) */}
          {(sensorType !== 'magnetometer' ||
            nGcps > 0 ||
            gcps.some((l) => COLS_GCP.some((c) => String(l[c.key] ?? '').trim() !== ''))) && (
            <RegistoGcpsCard
              prefixo={prefixo}
              L={L}
              plannedGcps={plannedGcps}
              importarGcps={importarGcps}
              setGcps={setGcps}
              gcps={branco?.gcps ?? gcps}
              emBranco={Boolean(branco)}
              setCelulaGcp={setCelulaGcp}
            />
          )}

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
