import './engine/wasm_exec.js'

export interface RegexInput {
  pattern: string
  text: string
  replacement?: string
}

export interface RegexMatches {
  names: string[]
  matches: number[][] | null
  truncated: boolean
  replacement?: string
  replacementError?: string
}

export type RegexResult = RegexMatches | { error: string }
export type RegexRunner = (input: RegexInput) => RegexResult

export interface RegexRequest {
  id: number
  input: RegexInput
}

export type RegexReply = { id: number; result: RegexResult } | { id: number; engineError: string }

type GoRegexpBridge = (pattern: string, text: string, replacement?: string) => string
const host = globalThis as typeof globalThis & {
  Go: new () => {
    importObject: WebAssembly.Imports
    run(instance: WebAssembly.Instance): Promise<void>
  }
  leeToolboxRegexpReady?: (run: GoRegexpBridge) => void
}

export async function startGoRegexp(bytes: ArrayBuffer): Promise<RegexRunner> {
  const runtime = new host.Go()
  const { instance } = await WebAssembly.instantiate(bytes, runtime.importObject)
  try {
    return await new Promise<RegexRunner>((resolve, reject) => {
      host.leeToolboxRegexpReady = run => {
        resolve(input => JSON.parse(run(input.pattern, input.text, input.replacement)) as RegexResult)
      }
      void runtime.run(instance).then(() => reject(new Error('Go 正则引擎已退出。')), reject)
    })
  } finally {
    delete host.leeToolboxRegexpReady
  }
}
