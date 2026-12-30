import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cspPlugin } from './scripts/csp.mjs'

// A versão vem do package.json e é a mesma da etiqueta git da release;
// mostra-se no cabeçalho para o operador saber que build está a usar.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// O site publica-se a cada commit aprovado em `main`, entre versões: o commit
// da build mostra-se ao lado da versão, para duas fichas com a mesma versão
// se distinguirem. Sem git (o zip da release desempacotado), o do ambiente
// da integração contínua, ou nenhum.
const commit = (() => {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
  } catch {
    return (process.env.GITHUB_SHA ?? '').slice(0, 7)
  }
})()

// base = nome do repositório GitHub, para o deploy em GitHub Pages
// (https://pedrommgoncalves.github.io/dji-mission-planner/)
export default defineConfig({
  plugins: [react(), cspPlugin()],
  base: '/dji-mission-planner/',
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(version),
    'import.meta.env.APP_COMMIT': JSON.stringify(commit),
  },
})
