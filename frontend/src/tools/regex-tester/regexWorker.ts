/// <reference lib="webworker" />

import wasmUrl from './engine/go-regexp.wasm.gz?url'
import { startGoRegexp, type RegexReply, type RegexRequest, type RegexRunner } from './regexEngine'

const scope = self as unknown as DedicatedWorkerGlobalScope
let engine: Promise<RegexRunner> | undefined
let latestId = 0

async function loadEngine() {
  const response = await fetch(wasmUrl)
  if (!response.ok || !response.body) throw new Error('无法加载 Go 正则引擎。')
  const decompressed = response.body.pipeThrough(new DecompressionStream('gzip'))
  return startGoRegexp(await new Response(decompressed).arrayBuffer())
}

scope.addEventListener('message', async (event: MessageEvent<RegexRequest>) => {
  const { id, input } = event.data
  latestId = id
  let reply: RegexReply
  try {
    engine ??= loadEngine()
    const test = await engine
    if (id !== latestId) return
    reply = { id, result: test(input) }
  } catch {
    if (id !== latestId) return
    reply = { id, engineError: 'Go 正则引擎加载或运行失败，请重试。' }
  }
  scope.postMessage(reply)
})
