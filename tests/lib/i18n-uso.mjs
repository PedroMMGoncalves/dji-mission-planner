/**
 * As chaves do dicionário que o código usa, lidas da árvore de sintaxe: as
 * escritas em `t(…)`, `tCount(…)` e `translate(…)`, directas, por escolha
 * (`a ? 'x' : 'y'`), por constante, por tabela ou por argumento de uma função
 * do mesmo ficheiro, e as famílias (`t(`x.${k}`)`), com `*` no que só se
 * sabe a correr. Com cada chave vêm as variáveis que a chamada passa.
 */
import { parseAst } from 'vite'

const FUNCTION = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/
const isNode = (v) => v !== null && typeof v === 'object' && typeof v.type === 'string'

/** Os nós filhos de um nó. */
function children(node) {
  const out = []
  for (const [k, v] of Object.entries(node)) {
    if (k === 'parent' || k === 'scope') continue
    if (Array.isArray(v)) out.push(...v.filter(isNode))
    else if (isNode(v)) out.push(v)
  }
  return out
}

/** Os nomes que um padrão declara (desestruturação incluída). */
function boundNames(p) {
  if (!p) return []
  if (p.type === 'Identifier') return [p.name]
  if (p.type === 'AssignmentPattern') return boundNames(p.left)
  if (p.type === 'RestElement') return boundNames(p.argument)
  if (p.type === 'ArrayPattern') return p.elements.flatMap(boundNames)
  if (p.type === 'ObjectPattern')
    return p.properties.flatMap((x) => boundNames(x.type === 'Property' ? x.value : x))
  return []
}

const lookup = (scope, name) => {
  for (let s = scope; s; s = s.up) if (s.names.has(name)) return s.names.get(name)
  return null
}

/** Todas as combinações de partes, cada uma com os seus valores. */
const join = (parts) =>
  parts.reduce(
    (acc, vs) => acc.flatMap((a) => vs.map((v) => a + v)),
    /** @type {string[]} */ (['']),
  )

const propName = (p) =>
  p.type !== 'Property' || p.computed ? null : String(p.key.name ?? p.key.value)

/** O código de um ficheiro, com o âmbito de cada nome já ligado. */
export function parseSource(text) {
  const nodes = []
  const walk = (node, scope) => {
    let inner = scope
    if (node.type === 'Program' || node.type === 'BlockStatement' || /^For/.test(node.type))
      inner = { up: scope, names: new Map() }
    const declare = (s, name, what) => {
      const d = s.names.get(name) ?? { values: [], calls: [], opaque: false }
      s.names.set(
        name,
        Object.assign(d, { ...what, values: [...d.values, ...(what.values ?? [])] }),
      )
    }
    if (FUNCTION.test(node.type)) {
      if (node.type === 'FunctionDeclaration') declare(scope, node.id.name, { values: [node] })
      inner = { up: scope, names: new Map() }
      node.params.forEach((p, index) => {
        if (p.type === 'Identifier') declare(inner, p.name, { param: { fn: node, index } })
        else if (p.type === 'AssignmentPattern' && p.left.type === 'Identifier')
          declare(inner, p.left.name, { param: { fn: node, index }, values: [p.right] })
        else for (const n of boundNames(p)) declare(inner, n, { opaque: true })
      })
    }
    if (node.type === 'VariableDeclarator') {
      if (node.id.type === 'Identifier')
        declare(scope, node.id.name, node.init ? { values: [node.init] } : { let: true })
      else for (const n of boundNames(node.id)) declare(scope, n, { opaque: true })
    }
    node.scope = inner
    nodes.push(node)
    for (const c of children(node)) {
      c.parent = node
      walk(c, inner)
    }
  }
  walk(parseAst(text, { lang: 'jsx' }), null)

  // depois de todos os nomes declarados: atribuições, chamadas e os nomes de
  // `for (const [code, list] of [['a', x], ['b', y]])`, os da mesma posição
  for (const n of nodes) {
    if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier')
      lookup(n.scope, n.left.name)?.values.push(n.right)
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier')
      lookup(n.scope, n.callee.name)?.calls.push(n)
    if (n.type === 'ForOfStatement' && n.right.type === 'ArrayExpression') {
      const id = n.left.declarations?.[0]?.id
      if (id?.type !== 'ArrayPattern') continue
      id.elements.forEach((e, i) => {
        const d = e?.type === 'Identifier' ? n.scope.names.get(e.name) : null
        const rows = n.right.elements
        if (d && rows.every((r) => r?.type === 'ArrayExpression' && r.elements[i]))
          Object.assign(d, { opaque: false, values: rows.map((r) => r.elements[i]) })
      })
    }
  }
  return nodes
}

/** A função que um nome (ou a própria expressão) é, ou null. */
function functionOf(node) {
  if (FUNCTION.test(node.type)) return node
  if (node.type !== 'Identifier') return null
  const vs = lookup(node.scope, node.name)?.values ?? []
  return vs.length === 1 && FUNCTION.test(vs[0].type) ? vs[0] : null
}

/** O que uma função devolve, por cada `return` dela. */
function returned(fn) {
  if (fn.body.type !== 'BlockStatement') return [fn.body]
  const out = []
  const walk = (n) => {
    if (n.type === 'ReturnStatement') out.push(n.argument)
    else if (!FUNCTION.test(n.type)) children(n).forEach(walk)
  }
  walk(fn.body)
  return out
}

/** As chamadas a uma função do ficheiro, pelo nome com que se declarou. */
function callsOf(fn) {
  const name = fn.id?.name ?? (fn.parent?.type === 'VariableDeclarator' ? fn.parent.id.name : null)
  return name ? (lookup(fn.parent.scope, name)?.calls ?? []) : []
}

/**
 * Os textos que uma expressão pode dar; `*` no lugar do que não se sabe.
 * @returns {string[]}
 */
export function textsOf(node, seen = new Set()) {
  if (!node || seen.has(node)) return []
  const next = new Set(seen).add(node)
  const all = (list) => [...new Set(list.flatMap((x) => textsOf(x, next)))]
  switch (node.type) {
    case 'Literal':
      return node.value === null ? [] : [String(node.value)]
    case 'ConditionalExpression':
      return all([node.consequent, node.alternate])
    case 'LogicalExpression':
      return all(node.operator === '&&' ? [node.right] : [node.left, node.right])
    case 'TemplateLiteral':
      return join(
        node.quasis.flatMap((q, i) => {
          const e = node.expressions[i]
          return e ? [[q.value.cooked], textsOf(e, next)] : [[q.value.cooked]]
        }),
      )
    case 'BinaryExpression':
      return node.operator === '+'
        ? join([textsOf(node.left, next), textsOf(node.right, next)])
        : ['*']
    case 'Identifier': {
      const d = lookup(node.scope, node.name)
      if (node.name === 'undefined') return []
      if (!d || d.opaque) return ['*']
      const args = d.param ? callsOf(d.param.fn).map((c) => c.arguments[d.param.index]) : []
      const from = [...d.values, ...args].filter(Boolean)
      return from.length ? all(from) : ['*']
    }
    case 'MemberExpression': {
      const tables = objectsOf(node.object, next)
      if (!tables) return ['*']
      const name = node.computed ? null : node.property.name
      return [
        ...new Set(
          tables.flatMap((x) => entries(x, name).flatMap((v) => (v ? textsOf(v, next) : '*'))),
        ),
      ]
    }
    case 'CallExpression': {
      const fn = functionOf(node.callee)
      return fn ? all(returned(fn)) : ['*']
    }
    default:
      return ['*']
  }
}

/**
 * Os valores da propriedade `name` de uma tabela, ou todos (`name` null); um
 * null no meio é o que vem de fora (`{ a: 'x', ...resto }`) ou o que não há.
 */
function entries(table, name) {
  if (table.type === 'ArrayExpression') return name === null ? table.elements : [null]
  const spread = table.properties.findLastIndex((p) => propName(p) === null)
  const at = table.properties.findLastIndex((p) => propName(p) === name)
  if (name !== null && at > spread) return [table.properties[at].value]
  const values = table.properties
    .filter((p) => propName(p) !== null && (name === null || propName(p) === name))
    .map((p) => p.value)
  return spread >= 0 || !values.length ? [...values, null] : values
}

/** Os objectos e as listas literais que uma expressão pode ser, ou null. */
function objectsOf(node, seen = new Set()) {
  if (!node || seen.has(node)) return null
  const next = new Set(seen).add(node)
  const all = (list) => {
    const found = list.map((x) => objectsOf(x, next))
    return found.length && !found.includes(null) ? found.flat() : null
  }
  if (node.type === 'ObjectExpression' || node.type === 'ArrayExpression') return [node]
  if (node.type === 'ConditionalExpression') return all([node.consequent, node.alternate])
  if (node.type === 'LogicalExpression') return all([node.left, node.right])
  if (node.type === 'MemberExpression') {
    const tables = objectsOf(node.object, next)
    const name = node.computed ? null : node.property.name
    return tables && all(tables.flatMap((x) => entries(x, name)))
  }
  if (node.type === 'CallExpression') {
    if (node.callee.property?.name === 'freeze') return objectsOf(node.arguments[0], next)
    const fn = functionOf(node.callee)
    return fn && all(returned(fn))
  }
  if (node.type !== 'Identifier') return null
  const d = lookup(node.scope, node.name)
  return d && !d.opaque && !d.param ? all(d.values) : null
}

/**
 * Os nomes das variáveis que um objecto leva de certeza, ou null quando não se
 * sabe (veio de fora do ficheiro).
 * @returns {Set<string>|null}
 */
export function namesOf(node, seen = new Set()) {
  if (!node) return new Set()
  if (seen.has(node)) return null
  const next = new Set(seen).add(node)
  /** Os que estão em todos. */
  const common = (list) => {
    const sets = list.map((x) => namesOf(x, next))
    if (!sets.length || sets.includes(null)) return null
    return new Set([...sets[0]].filter((k) => sets.every((s) => s.has(k))))
  }
  if (node.type === 'ConditionalExpression') return common([node.consequent, node.alternate])
  if (node.type === 'Identifier') {
    const d = lookup(node.scope, node.name)
    return !d || d.opaque || d.param ? null : common(d.values)
  }
  if (node.type === 'CallExpression') {
    const fn = functionOf(node.callee)
    return fn ? common(returned(fn)) : null
  }
  if (node.type !== 'ObjectExpression') return null
  const out = new Set()
  for (const p of node.properties) {
    if (p.type === 'SpreadElement') {
      const inner = namesOf(p.argument, next)
      if (!inner) return null
      for (const k of inner) out.add(k)
    } else if (propName(p) === null) return null
    else out.add(propName(p))
  }
  return out
}

/** A propriedade `name` de um objecto literal, ou null. */
const prop = (obj, name) => obj.properties.find((p) => propName(p) === name)?.value ?? null

const lineOf = (text, node) => text.slice(0, node.start).split('\n').length

/**
 * As marcas `{b1}`, `{c1}`… que `boldText(t(…), […])` e `codeText(t(…), […])`
 * trocam depois da tradução.
 */
function marksOf(node) {
  const call = node.parent
  const letter = { boldText: 'b', codeText: 'c' }[call?.callee?.name]
  const list = letter && call.arguments[1]
  return list?.type === 'ArrayExpression' ? list.elements.map((_, i) => `${letter}${i + 1}`) : []
}

/**
 * Cada uso de uma chave num ficheiro: a chave (ou a família, com `*`), as
 * variáveis passadas (null: não se sabe) e a linha.
 * @param {string} text
 * @returns {{key: string, vars: Set<string>|null, line: number}[]}
 */
export function keyUses(text) {
  const out = []
  const add = (node, keys, varsNode) => {
    const vars = namesOf(varsNode)
    if (vars) for (const m of marksOf(node)) vars.add(m)
    for (const key of keys) out.push({ key, vars, line: lineOf(text, node) })
  }
  for (const n of parseSource(text)) {
    if (n.type === 'NewExpression' && n.callee.name === 'AppError')
      add(
        n,
        textsOf(n.arguments[0]).map((k) => `err.${k}`),
        n.arguments[1],
      )
    // {code, params} e {key, vars}, que se traduzem noutro ficheiro (as chaves
    // têm um ponto; os códigos do preflight e os passos do guia não)
    if (n.type === 'ObjectExpression') {
      const dotted = (node) => textsOf(node).filter((k) => /^[\w-]+\./.test(k))
      const vars = prop(n, 'params') ?? prop(n, 'vars')
      if (vars && prop(n, 'code'))
        add(
          n,
          dotted(prop(n, 'code')).map((k) => `err.${k}`),
          vars,
        )
      if (vars && prop(n, 'key')) add(n, dotted(prop(n, 'key')), vars)
    }
    if (n.type !== 'CallExpression') continue
    const a = n.arguments
    if (n.callee.name === 't') add(n, textsOf(a[0]), a[1])
    if (n.callee.name === 'translate') add(n, textsOf(a[1]), a[2])
    if (n.callee.name === 'tCount')
      add(
        n,
        textsOf(a[1]).flatMap((k) => [k, `${k}One`]),
        a[3],
      )
  }
  return out
}

/**
 * Os códigos do preflight: cada `item(nível, código, variáveis)`.
 * @param {string} text
 * @returns {{code: string, vars: Set<string>|null, line: number}[]}
 */
export function itemUses(text) {
  return parseSource(text)
    .filter((n) => n.type === 'CallExpression' && n.callee.name === 'item')
    .flatMap((n) => {
      const vars = namesOf(n.arguments[2])
      return textsOf(n.arguments[1]).map((code) => ({ code, vars, line: lineOf(text, n) }))
    })
}

/** Os textos que a propriedade `name` leva nos objectos de um ficheiro. */
export function propTexts(text, name) {
  const found = parseSource(text)
    .filter((n) => n.type === 'ObjectExpression' && prop(n, name))
    .flatMap((n) => textsOf(prop(n, name)))
  return [...new Set(found)].filter((v) => !v.includes('*'))
}

/** Os textos que o primeiro argumento de `new Nome(…)` leva num ficheiro. */
export function thrownTexts(text, name) {
  const found = parseSource(text)
    .filter((n) => n.type === 'NewExpression' && n.callee.name === name)
    .flatMap((n) => textsOf(n.arguments[0]))
  return [...new Set(found)].filter((v) => !v.includes('*'))
}

/** Todos os textos escritos entre aspas num ficheiro. */
export function literalsOf(text) {
  return parseSource(text)
    .filter((n) => n.type === 'Literal' && typeof n.value === 'string')
    .map((n) => n.value)
}
