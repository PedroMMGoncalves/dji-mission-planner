/** O servidor da build (`vite preview`), um só para todos os cenários. */
import { spawn } from 'node:child_process'
import { DIST, PORT, URL, cobertura } from './ambiente.mjs'
import { falhaDoServidor } from './falha-do-servidor.mjs'

const responde = async () => {
  try {
    return (await fetch(URL)).ok
  } catch {
    return false
  }
}

/** Serve a build em URL e devolve quem o pára; sem servidor, sai com erro. */
export async function servir() {
  // um servidor de outra corrida na mesma porta (talvez de outra cópia do
  // repositório) respondia por este, e media-se a build errada
  if (await responde()) {
    console.error(`já há um servidor em ${URL}: pare-o ou escolha outra porta com E2E_PORT`)
    process.exit(2)
  }
  // O vite é lançado directamente (sem npx) e no seu próprio grupo de
  // processos: matar só o npx deixava o vite vivo com o pipe aberto, e o
  // Node nunca terminava — no CI o job ficou pendurado até ao timeout com
  // os 19 PASS já impressos.
  const server = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      ...(cobertura ? ['--outDir', DIST] : []),
      '--port',
      String(PORT),
      '--strictPort',
      '--host',
      '127.0.0.1',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], detached: true, windowsHide: true },
  )
  const parar = () => {
    try {
      // no Windows não há grupos de processos: mata-se o próprio vite
      if (process.platform === 'win32') server.kill()
      else process.kill(-server.pid, 'SIGTERM')
    } catch {
      /* já terminou */
    }
  }
  // também quando a corrida acaba a meio (um erro, um Ctrl+C)
  process.on('exit', parar)
  process.on('SIGINT', () => process.exit(130))
  let serverLog = ''
  server.stdout.on('data', (d) => (serverLog += d))
  server.stderr.on('data', (d) => (serverLog += d))
  // com a saída já toda lida ('close'), e não só o processo acabado ('exit')
  let fechou = false
  server.on('close', () => (fechou = true))
  server.on('error', (e) => {
    serverLog += e.message
    fechou = true
  })
  // um preview que terminou já não vai responder: não se espera os 30 s
  for (let i = 0; i < 60 && !fechou; i++) {
    if (await responde()) return parar
    await new Promise((r) => setTimeout(r, 500))
  }
  console.error(falhaDoServidor(serverLog, { url: URL, codigo: server.exitCode }))
  process.exit(2)
}
