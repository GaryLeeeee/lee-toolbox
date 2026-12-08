import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { RouterView } from 'vue-router'
import router from '../src/app/router'
import { recognizeScreenshot } from '../src/tools/screenshot-ocr/ocr'

vi.mock('../src/tools/screenshot-ocr/ocr', async importOriginal => ({
  ...await importOriginal<typeof import('../src/tools/screenshot-ocr/ocr')>(),
  recognizeScreenshot: vi.fn(),
}))

const recognize = vi.mocked(recognizeScreenshot)
const revokeObjectURL = vi.fn()
let page: VueWrapper | undefined

async function open(path: string) {
  await router.push(path)
  await router.isReady()
  page = mount(RouterView, { global: { plugins: [router] } })
  return page
}

function button(wrapper: VueWrapper, label: string) {
  const match = wrapper.findAll('button').find(item => item.text() === label)
  if (!match) throw new Error(`缺少按钮 ${label}`)
  return match
}

async function choosePicture(wrapper: VueWrapper, file: File) {
  const input = wrapper.get<HTMLInputElement>('input[type="file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [file] })
  await input.trigger('change')
  await wrapper.get('img[alt="待识别的图片"]').trigger('load')
}

beforeEach(() => {
  recognize.mockReset()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL(file: File) { return `blob:ocr-test/${file.name}` }
    static revokeObjectURL = revokeObjectURL
  })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  page?.unmount()
  page = undefined
  vi.unstubAllGlobals()
})

it('可通过工具箱搜索进入 OCR，粘贴截图后识别并复制校对后的结果', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  recognize.mockResolvedValueOnce('测试文字 OCR')
  const wrapper = await open('/?category=media')
  await wrapper.get('input[aria-label="搜索工具"]').setValue('OCR')
  const link = wrapper.get('a.tool-title-link')
  await router.push(link.attributes('href'))
  expect(wrapper.get('h1').text()).toBe('截图提取文字')

  const file = new File(['image'], '截图.png', { type: 'image/png' })
  const paste = new Event('paste', { cancelable: true })
  Object.defineProperty(paste, 'clipboardData', { value: { files: [file] } })
  window.dispatchEvent(paste)
  await flushPromises()
  expect(paste.defaultPrevented).toBe(true)
  await wrapper.get('img[alt="待识别的图片"]').trigger('load')
  await button(wrapper, '识别文字').trigger('click')
  await flushPromises()
  expect(recognize).toHaveBeenCalledWith(file, 'simplified', expect.any(AbortSignal), expect.any(Function))
  const output = wrapper.get<HTMLTextAreaElement>('textarea')
  expect(output.element.value).toBe('测试文字 OCR')

  await output.setValue('校对后的文字')
  await button(wrapper, '复制文字').trigger('click')
  expect(writeText).toHaveBeenCalledWith('校对后的文字')
})

it('更换图片时取消上次识别，仅保留当前图片的结果', async () => {
  let finishPrevious!: (text: string) => void
  recognize.mockReturnValueOnce(new Promise(resolve => { finishPrevious = resolve }))
    .mockResolvedValueOnce('第二张的文字')
  const wrapper = await open('/tools/screenshot-ocr')

  await choosePicture(wrapper, new File(['one'], 'first.png', { type: 'image/png' }))
  await button(wrapper, '识别文字').trigger('click')
  const oldSignal = recognize.mock.calls[0][2]

  const replacement = new File(['two'], 'second.webp', { type: 'image/webp' })
  await choosePicture(wrapper, replacement)
  expect(oldSignal.aborted).toBe(true)
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:ocr-test/first.png')
  await wrapper.get('#ocr-language').setValue('traditional')
  await button(wrapper, '识别文字').trigger('click')
  finishPrevious('已过期的结果')
  await flushPromises()

  expect(recognize).toHaveBeenLastCalledWith(replacement, 'traditional', expect.any(AbortSignal), expect.any(Function))
  expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toBe('第二张的文字')
})
