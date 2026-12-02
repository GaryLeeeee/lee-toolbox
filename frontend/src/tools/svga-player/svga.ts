import { Parser, type VideoEntity } from 'svgaplayerweb'

export const MAX_SVGA_BYTES = 50 * 1024 * 1024
export const LOAD_TIMEOUT_MS = 30_000

export function svgaUrl(value: string): URL {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('请输入完整的 HTTP 或 HTTPS 文件地址。')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('请输入不包含账号密码的 HTTP 或 HTTPS 文件地址。')
  }
  if (window.location.protocol === 'https:' && url.protocol === 'http:') {
    throw new Error('当前页面使用 HTTPS，请使用 HTTPS 资源地址，或下载后选择本地文件。')
  }
  return url
}

export function validateSvgaSize(size: number) {
  if (size === 0) throw new Error('文件是空的，请重新选择。')
  if (size > MAX_SVGA_BYTES) throw new Error('文件超过 50 MB，请选择较小的 SVGA 文件。')
}

export function validateSvgaFile(file: File) {
  if (!/\.svga$/i.test(file.name)) throw new Error('请选择 .svga 格式的文件。')
  validateSvgaSize(file.size)
}

export async function fetchSvga(url: URL, signal: AbortSignal): Promise<Blob> {
  try {
    const response = await fetch(url.href, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) throw new Error(`资源返回 HTTP ${response.status}，请检查文件地址是否有效。`)
    const declaredSize = Number(response.headers.get('content-length'))
    if (declaredSize > MAX_SVGA_BYTES) {
      await response.body?.cancel()
      validateSvgaSize(declaredSize)
    }
    if (!response.body) {
      const blob = await response.blob()
      validateSvgaSize(blob.size)
      return blob
    }
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        signal.throwIfAborted()
        if (done) break
        size += value.byteLength
        if (size > MAX_SVGA_BYTES) {
          await reader.cancel()
          validateSvgaSize(size)
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    validateSvgaSize(size)
    return new Blob(chunks, { type: 'application/octet-stream' })
  } catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof TypeError) {
      throw new Error('无法读取链接，请检查网络和地址，并确认资源网站允许跨域（CORS）。也可下载后选择本地文件。')
    }
    throw cause
  }
}

export function parseSvga(blob: Blob, signal: AbortSignal): Promise<VideoEntity> {
  signal.throwIfAborted()
  validateSvgaSize(blob.size)
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob)
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl)
      signal.removeEventListener('abort', abort)
    }
    const abort = () => { cleanup(); reject(signal.reason) }
    signal.addEventListener('abort', abort, { once: true })
    try {
      new Parser().load(objectUrl, video => {
        cleanup()
        if (signal.aborted) return
        const { width, height } = video.videoSize
        if (![width, height, video.FPS, video.frames].every(value => Number.isFinite(value) && value > 0)
          || !Number.isInteger(video.frames) || width > 8192 || height > 8192) {
          reject(new Error('动画尺寸或帧信息无效，支持最大 8192 × 8192 的 SVGA 2.x 文件。'))
          return
        }
        resolve(video)
      }, () => {
        cleanup()
        reject(new Error('无法解析文件，请确认它是有效的 SVGA 2.x 动画。暂不支持 SVGA 1.x。'))
      })
    } catch {
      cleanup()
      reject(new Error('无法解析文件，请确认它是有效的 SVGA 2.x 动画。'))
    }
  })
}
