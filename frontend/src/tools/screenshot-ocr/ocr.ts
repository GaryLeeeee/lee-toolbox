import { createWorker, OEM, PSM, type Worker as OcrWorker } from 'tesseract.js'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

export const languages = {
  simplified: { label: '简体中文 + 英文', code: 'chi_sim+eng' },
  traditional: { label: '繁体中文 + 英文', code: 'chi_tra+eng' },
  english: { label: '英文', code: 'eng' },
} as const

export type OcrLanguage = keyof typeof languages
export interface OcrProgress { label: string; percent?: number }

export async function recognizeScreenshot(
  image: File,
  language: OcrLanguage,
  signal: AbortSignal,
  report: (progress: OcrProgress) => void,
): Promise<string> {
  signal.throwIfAborted()

  let worker: OcrWorker | undefined
  let stopped = false
  let fail!: (reason: unknown) => void
  const failure = new Promise<never>((_, reject) => { fail = reject })
  const abort = () => fail(signal.reason)
  signal.addEventListener('abort', abort, { once: true })

  async function recognize() {
    const ready = await createWorker(languages[language].code, OEM.LSTM_ONLY, {
      workerPath: workerUrl,
      corePath: coreUrl,
      langPath: `${import.meta.env.BASE_URL}assets/ocr-models`,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: fail,
      logger: ({ status, progress }) => {
        if (stopped) return
        if (status === 'loading language traineddata') report({ label: '正在加载语言模型' })
        if (status === 'recognizing text') {
          report({ label: '正在识别文字', percent: Math.round(progress * 100) })
        }
      },
    })
    if (stopped) {
      await ready.terminate()
      return ''
    }

    worker = ready
    report({ label: '正在识别文字', percent: 0 })
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
    signal.throwIfAborted()
    const { data: result } = await worker.recognize(image)
    // Remove token separators inserted between adjacent Chinese words.
    return result.text.replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, '$1').trim()
  }

  try {
    return await Promise.race([recognize(), failure])
  } catch (cause) {
    signal.throwIfAborted()
    throw new Error(worker ? '识别失败，请换一张图片再试。' : '识别引擎加载失败，请刷新页面后重试。', { cause })
  } finally {
    stopped = true
    signal.removeEventListener('abort', abort)
    await worker?.terminate()
  }
}
