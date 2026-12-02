import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { RouterView } from 'vue-router'
import type { VideoEntity } from 'svgaplayerweb'
import router from '../src/app/router'
import SvgaPlayer from '../src/tools/svga-player/SvgaPlayer.vue'
import { fetchSvga, MAX_SVGA_BYTES, parseSvga, svgaUrl, validateSvgaFile } from '../src/tools/svga-player/svga'

const mock = vi.hoisted(() => ({
  parse: vi.fn(),
  players: [] as {
    loops: number; clearsAfterStop: boolean
    setVideoItem: ReturnType<typeof vi.fn>; startAnimation: ReturnType<typeof vi.fn>
    pauseAnimation: ReturnType<typeof vi.fn>; stopAnimation: ReturnType<typeof vi.fn>
    stepToFrame: ReturnType<typeof vi.fn>; frame: (value: number) => void; finish: () => void
  }[],
}))
vi.mock('svgaplayerweb', () => ({
  Parser: class { load = mock.parse },
  Player: class {
    loops = 0
    clearsAfterStop = true
    setVideoItem = vi.fn()
    startAnimation = vi.fn()
    pauseAnimation = vi.fn()
    stopAnimation = vi.fn()
    stepToFrame = vi.fn()
    setContentMode = vi.fn()
    frame = (_value: number) => {}
    finish = () => {}
    onFrame(callback: (value: number) => void) { this.frame = callback }
    onFinished(callback: () => void) { this.finish = callback }
    constructor() { mock.players.push(this) }
  },
}))

const video: VideoEntity = { videoSize: { width: 600, height: 400 }, FPS: 20, frames: 40 }
let page: VueWrapper | undefined
let createObjectURL: ReturnType<typeof vi.fn>
let revokeObjectURL: ReturnType<typeof vi.fn>

async function openPlayer() {
  await router.push('/tools/svga-player')
  await router.isReady()
  page = mount(SvgaPlayer, { global: { plugins: [router] } })
  return page
}
async function chooseFile(wrapper: VueWrapper, name = 'local.svga') {
  const input = wrapper.get<HTMLInputElement>('#svga-file')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['svga'], name)] })
  await input.trigger('change')
  await flushPromises()
}
function button(wrapper: VueWrapper, text: string) {
  return wrapper.findAll('button').find(item => item.text() === text)!
}

beforeEach(() => {
  mock.players.length = 0
  mock.parse.mockReset().mockImplementation((_url, success) => success(video))
  createObjectURL = vi.fn().mockReturnValue('blob:svga-test')
  revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = revokeObjectURL
  })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => {
  page?.unmount()
  page = undefined
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('SVGA 资源读取', () => {
  it('接受带签名且没有扩展名的文件 URL，拒绝非 HTTP 协议和内嵌账号密码', () => {
    expect(svgaUrl(' https://cdn.example.com/resource?sign=abc ').href).toBe('https://cdn.example.com/resource?sign=abc')
    expect(() => svgaUrl('javascript:alert(1)')).toThrow('HTTP')
    expect(() => svgaUrl('https://user:pass@example.com/a.svga')).toThrow('账号密码')
    expect(() => validateSvgaFile(new File(['data'], 'wrong.mp4'))).toThrow('.svga')
    expect(() => validateSvgaFile(new File([], 'empty.svga'))).toThrow('空')
  })

  it('直接在浏览器读取 URL，网络跨域失败和 HTTP 状态均显示可操作的原因', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])))
    vi.stubGlobal('fetch', fetchMock)
    const signal = new AbortController().signal
    expect((await fetchSvga(svgaUrl('https://cdn.example.com/a.svga'), signal)).size).toBe(3)
    expect(fetchMock).toHaveBeenCalledWith('https://cdn.example.com/a.svga', expect.objectContaining({ credentials: 'omit', signal }))
    fetchMock.mockResolvedValueOnce(new Response('missing', { status: 404 }))
    await expect(fetchSvga(svgaUrl('https://cdn.example.com/a.svga'), signal)).rejects.toThrow('HTTP 404')
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(fetchSvga(svgaUrl('https://cdn.example.com/a.svga'), signal)).rejects.toThrow('CORS')
  })

  it('流式读取时仍限制文件大小，不依赖 Content-Length', async () => {
    const chunk = new Uint8Array(10 * 1024 * 1024)
    const cancel = vi.fn()
    const stream = new ReadableStream({ pull(control) { control.enqueue(chunk) }, cancel })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream)))
    await expect(fetchSvga(svgaUrl('https://cdn.example.com/large'), new AbortController().signal)).rejects.toThrow('50 MB')
    expect(cancel).toHaveBeenCalledOnce()
    expect(MAX_SVGA_BYTES).toBe(50 * 1024 * 1024)
  })

  it('损坏文件解析失败，结束或取消后释放对象 URL，迟到的回调不恢复结果', async () => {
    mock.parse.mockImplementationOnce((_url, _success, failure) => failure(new Error('bad data')))
    await expect(parseSvga(new Blob(['broken']), new AbortController().signal)).rejects.toThrow('SVGA 2.x')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:svga-test')
    let complete: (result: VideoEntity) => void = () => {}
    mock.parse.mockImplementationOnce((_url, success) => { complete = success })
    const controller = new AbortController()
    const result = parseSvga(new Blob(['data']), controller.signal)
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    complete(video)
    expect(revokeObjectURL).toHaveBeenCalled()
    mock.parse.mockImplementationOnce((_url, success) => success({ ...video, frames: 0 }))
    await expect(parseSvga(new Blob(['data']), new AbortController().signal)).rejects.toThrow('帧信息无效')
  })
})

describe('SVGA 在线播放器', () => {
  it('可从首页搜索到播放器，并进入对应工具页面', async () => {
    await router.push('/')
    await router.isReady()
    page = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()
    await page.get('input[aria-label="搜索工具"]').setValue('svga')
    expect(page.findAll('.tool-card')).toHaveLength(1)
    const link = page.get('a.tool-title-link')
    expect(link.attributes('href')).toBe('/tools/svga-player')
    await link.trigger('click')
    await flushPromises()
    expect(page.get('h1').text()).toBe('SVGA 在线播放器')
    expect(page.get('#svga-file').exists()).toBe(true)
  })

  it('上传后自动播放，暂停时可逐帧定位、继续播放、切换循环和重播', async () => {
    const wrapper = await openPlayer()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await chooseFile(wrapper)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('local.svga')
    expect(wrapper.text()).toContain('600 × 400')
    expect(wrapper.text()).toContain('20 FPS')
    const player = mock.players[0]!
    expect(player.startAnimation).toHaveBeenCalledOnce()
    await button(wrapper, '暂停').trigger('click')
    expect(player.pauseAnimation).toHaveBeenCalledOnce()
    await wrapper.get('#svga-progress').setValue('12')
    expect(player.stepToFrame).toHaveBeenLastCalledWith(12, false)
    expect(wrapper.text()).toContain('第 13 / 40 帧')
    await button(wrapper, '播放').trigger('click')
    expect(player.stepToFrame).toHaveBeenLastCalledWith(12, true)
    await wrapper.get('input[type="checkbox"]').setValue(false)
    expect(player.loops).toBe(1)
    player.finish()
    await flushPromises()
    expect(button(wrapper, '播放').exists()).toBe(true)
    await button(wrapper, '重播').trigger('click')
    expect(player.startAnimation).toHaveBeenCalledTimes(2)
    await wrapper.get('button[aria-label="深色背景"]').trigger('click')
    expect(wrapper.get('.svga-stage').classes()).toContain('svga-bg-dark')
    await button(wrapper, '清空').trigger('click')
    expect(player.stopAnimation).toHaveBeenCalledWith(true)
    expect(wrapper.text()).not.toContain('local.svga')
    expect((button(wrapper, '播放').element as HTMLButtonElement).disabled).toBe(true)
  })

  it('URL 加载使用相同播放器，文件名去掉查询参数，失败后可重试', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('CORS')).mockResolvedValueOnce(new Response('svga'))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await openPlayer()
    await wrapper.get('#svga-url').setValue('https://cdn.example.com/animation.svga?token=sample')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('CORS')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.get('.svga-info strong').text()).toBe('animation.svga')
    expect(wrapper.find('.svga-info').text()).not.toContain('token=sample')
    expect(mock.players).toHaveLength(1)
  })

  it('切换文件、取消和离开页面均不会显示过期解析结果或继续播放', async () => {
    const callbacks: ((result: VideoEntity) => void)[] = []
    mock.parse.mockImplementation((_url, success) => { callbacks.push(success) })
    const wrapper = await openPlayer()
    await chooseFile(wrapper, 'first.svga')
    await chooseFile(wrapper, 'second.svga')
    callbacks[0]!(video)
    await flushPromises()
    expect(mock.players).toHaveLength(0)
    callbacks[1]!(video)
    await flushPromises()
    expect(wrapper.text()).toContain('second.svga')
    await chooseFile(wrapper, 'third.svga')
    expect(mock.players[0]!.stopAnimation).toHaveBeenCalledWith(true)
    await button(wrapper, '取消加载').trigger('click')
    callbacks[2]!(video)
    await flushPromises()
    expect(mock.players).toHaveLength(1)
    await chooseFile(wrapper, 'fourth.svga')
    wrapper.unmount()
    page = undefined
    callbacks[3]!(video)
    await flushPromises()
    expect(mock.players).toHaveLength(1)
  })

  it('超时会结束加载并提示重试，不会一直停在加载状态', async () => {
    vi.useFakeTimers()
    mock.parse.mockImplementation(() => {})
    const wrapper = await openPlayer()
    await chooseFile(wrapper)
    await vi.advanceTimersByTimeAsync(30_000)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('加载超时')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })
})
