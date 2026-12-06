import { KataGoONNXAdapter } from '@multi-game-engines/adapter-katago'

const modelUrl = 'public/models/katago-b6c96.onnx'
const engine = new KataGoONNXAdapter({ sources: { main: { url: modelUrl } } })

const started = performance.now()
await engine.load()
const loaded = performance.now()
const result = await engine.search({ board: 'startpos', size: 19, komi: 7.5 })
const finished = performance.now()

console.log(JSON.stringify({
  status: engine.status,
  bestMove: result.bestMove,
  raw: result.raw,
  loadMs: Math.round(loaded - started),
  searchMs: Math.round(finished - loaded),
}))
await engine.dispose()
