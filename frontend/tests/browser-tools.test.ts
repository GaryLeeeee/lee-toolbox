import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { RouterView } from 'vue-router'
import router from '../src/app/router'

let wrapper: VueWrapper | undefined

async function open(path: string) {
  await router.push(path)
  await router.isReady()
  wrapper = mount(RouterView, { global: { plugins: [router] } })
  return wrapper
}

beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}))
afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

it('在首页分类显示开发工具，点击链接可进入对应页面', async () => {
  const page = await open('/?category=developer')
  expect(page.findAll('.tool-card h3').map(title => title.text())).toEqual([
    'JSON 格式化', '时间戳转换', 'Base64 互转', 'URL 编解码', '文本差异对比', '分隔符批量替换', 'IP 归属地查询', 'Cron 时间预览', '正则测试器',
  ])
  const link = page.get('a.tool-title-link[href="/tools/json-format"]')
  await router.push(link.attributes('href'))
  expect(page.get('h1').text()).toBe('JSON 格式化')
  expect(page.get('#json-source').exists()).toBe(true)
})

it('Cron 工具按所选方言解释字段，切换时区后重新预览并显示对应提示词', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-06T20:00:00Z'))
  const page = await open('/tools/cron-preview')
  expect(page.get('h1').text()).toBe('Cron 时间预览')
  expect(page.findAll('.cron-runs li')).toHaveLength(10)
  expect(page.get('.cron-runs time').attributes('datetime')).toBe('2026-12-07T01:30:00.000Z')
  expect(page.findAll('tbody th').map(field => field.text())).toEqual(['分', '时', '日', '月', '星期'])

  const dial = page.get('#cron-dialect')
  const expression = page.get('#cron-expression')
  expect(dial.findAll('option').filter(option => option.text().startsWith('Go'))).toHaveLength(1)
  await dial.setValue('go')
  expect(page.findAll('tbody th').map(field => field.text())).toEqual(['分', '时', '日', '月', '星期'])
  await expression.setValue('12 30 9 * * MON')
  expect(page.findAll('tbody th').map(field => field.text())).toEqual(['秒', '分', '时', '日', '月', '星期'])
  await page.get('form').trigger('submit')
  expect(page.get('.cron-runs time').attributes('datetime')).toBe('2026-12-07T01:30:12.000Z')
  expect(page.findAll('.cron-prompts pre')[0].text()).toContain('WithSeconds()')

  await page.get('#cron-dialect').setValue('quartz')
  expect(page.find('.cron-runs').exists()).toBe(false)
  expect(page.findAll('tbody th').map(field => field.text())).toEqual(['秒', '分', '时', '日', '月', '星期', '年'])
  await page.get('#cron-expression').setValue('0 30 9 ? * 1')
  await page.get('#cron-timezone').setValue('UTC')
  await page.get('form').trigger('submit')
  expect(page.get('.cron-runs time').attributes('datetime')).toBe('2026-12-13T09:30:00.000Z')
  expect(page.findAll('.cron-prompts pre')[0].text()).toContain('Quartz CronTrigger')
  expect(page.findAll('.cron-prompts pre')[0].text()).toContain('UTC')
  expect(page.findAll('.cron-prompts pre')[1].text()).toContain('每月最后一个工作日')
})

it('正则示例在同一页填入测试文本，并按需启用替换', async () => {
  const page = await open('/tools/regex-tester')
  const examples = page.get('section[aria-labelledby="regex-examples-title"]')
  await examples.get('button[aria-label="试用手机号脱敏"]').trigger('click')
  expect(page.get<HTMLTextAreaElement>('#regex-source').element.value).toBe('测试号码 13800001234')
  expect(page.get<HTMLTextAreaElement>('#regex-replacement').element.value).toBe('${head}****${tail}')

  await examples.get('button[aria-label="试用提取数字"]').trigger('click')
  expect(page.get<HTMLTextAreaElement>('#regex-pattern').element.value).toBe(String.raw`\d+`)
  expect(page.find('#regex-replacement').exists()).toBe(false)
})

it('输入时实时校验和格式化 JSON，切换缩进或压缩立即生效', async () => {
  const page = await open('/tools/json-format')
  const input = page.get<HTMLTextAreaElement>('#json-source')
  const output = () => page.findAll('#json-result code').map(line => line.element.textContent).join('\n')
  const format = page.get('#json-output-format')
  await input.setValue(String.raw`{ "2": 9007199254740993, "1": [ [], "a \" b" ] }`)
  expect(output()).toContain('\n  "2": 9007199254740993,')
  expect(page.get('.json-key').text()).toBe('"2"')
  expect(page.get('.json-number').text()).toBe('9007199254740993')
  expect(page.get('.json-string').text()).toBe(String.raw`"a \" b"`)

  await format.setValue('4')
  expect(output()).toBe([
    '{', '    "2": 9007199254740993,', '    "1": [', '        [],', String.raw`        "a \" b"`, '    ]', '}',
  ].join('\n'))

  await format.setValue('0')
  expect(output()).toBe(String.raw`{"2":9007199254740993,"1":[[],"a \" b"]}`)
  expect(page.find('.json-fold').exists()).toBe(false)
  await input.setValue('{"a":1,}')
  expect(page.get('[role="alert"]').text()).toContain('JSON 格式无效')
  expect(output()).toBe('')
  await input.setValue(' { "a": 1 } ')
  expect(page.find('[role="alert"]').exists()).toBe(false)
  expect(output()).toBe('{"a":1}')
})

it('折叠对象和数组只收起对应行，复制仍返回完整 JSON', async () => {
  const page = await open('/tools/json-format')
  const viewer = page.get('#json-result')
  await page.get('#json-source').setValue('{"user":{"enabled":true,"note":"<img src=x>"},"scores":[12,null]}')
  const complete = viewer.findAll('code').map(line => line.element.textContent).join('\n')
  expect(viewer.get('.json-boolean').text()).toBe('true')
  expect(viewer.get('.json-null').text()).toBe('null')
  expect(viewer.find('img').exists()).toBe(false)

  await viewer.get('button[aria-label="折叠第 2 行的对象"]').trigger('click')
  expect(viewer.get('button[aria-label="展开第 2 行的对象"]').attributes('aria-expanded')).toBe('false')
  expect(viewer.find('.json-boolean').exists()).toBe(false)
  expect(viewer.get('.json-ellipsis').text()).toBe('… },')

  await viewer.get('button[aria-label="折叠第 6 行的数组"]').trigger('click')
  expect(viewer.find('.json-null').exists()).toBe(false)
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  try {
    await page.findAll('button').find(button => button.text() === '复制结果')!.trigger('click')
    expect(writeText).toHaveBeenCalledWith(complete)
  } finally {
    vi.unstubAllGlobals()
  }

  await viewer.get('button[aria-label="展开第 2 行的对象"]').trigger('click')
  expect(viewer.get('.json-boolean').text()).toBe('true')
  expect(viewer.find('.json-null').exists()).toBe(false)
})

it('打开即显示同一时刻，日期和秒级时间戳均没有小数', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1700000000123)
  const page = await open('/tools/timestamp-convert')
  const timestampForm = page.get('form[aria-labelledby="timestamp-to-date-title"]')
  const dateForm = page.get('form[aria-labelledby="date-to-timestamp-title"]')
  const timestampInput = page.get<HTMLInputElement>('#unix-timestamp')
  const dateInput = page.get<HTMLInputElement>('#date-time')
  expect(timestampInput.element.value).toBe('1700000000000')
  expect(dateInput.element.value).toBe('2023-11-15 06:13:20')
  expect(timestampForm.findAll('code').map(value => value.text())).toEqual([
    '2023-11-15 06:13:20', '2023-11-14 22:13:20',
  ])
  expect(dateForm.findAll('code').map(value => value.text())).toEqual(['1700000000', '1700000000000'])

  await page.get('#timestamp-unit').setValue('seconds')
  await timestampInput.setValue('0.5')
  await timestampForm.trigger('submit')
  expect(timestampForm.findAll('code').map(value => value.text())).toEqual([
    '1970-01-01 08:00:00', '1970-01-01 00:00:00',
  ])

  await page.get('#date-zone').setValue('utc')
  await dateInput.setValue('1969-12-31 23:59:59.999')
  await dateForm.trigger('submit')
  expect(dateForm.findAll('code').map(value => value.text())).toEqual(['-1', '-1'])

  await dateInput.setValue('2026-02-29 12:00:00')
  await dateForm.trigger('submit')
  expect(dateForm.get('[role="alert"]').text()).toContain('日期或时间无效')
  expect(dateForm.findAll('code')).toHaveLength(0)
})

it('两个填入当前时间按钮分别更新对应的输入和结果', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1700000000123)
  const page = await open('/tools/timestamp-convert')
  const timestampForm = page.get('form[aria-labelledby="timestamp-to-date-title"]')
  const dateForm = page.get('form[aria-labelledby="date-to-timestamp-title"]')
  const timestampInput = page.get<HTMLInputElement>('#unix-timestamp')
  const dateInput = page.get<HTMLInputElement>('#date-time')

  await page.get('#date-zone').setValue('utc')
  await dateInput.setValue('2000-01-01 00:00:00')
  await dateForm.trigger('submit')
  await page.get('#timestamp-unit').setValue('seconds')

  clock.mockReturnValue(1700000001123)
  await timestampForm.get('.browser-actions button[type="button"]').trigger('click')
  expect(timestampInput.element.value).toBe('1700000001')
  expect(dateInput.element.value).toBe('2000-01-01 00:00:00')
  expect(dateForm.findAll('code').map(value => value.text())).toEqual(['946684800', '946684800000'])

  clock.mockReturnValue(1700000002123)
  await dateForm.get('.browser-actions button[type="button"]').trigger('click')
  expect(dateInput.element.value).toBe('2023-11-14 22:13:22')
  expect(dateForm.findAll('code').map(value => value.text())).toEqual(['1700000002', '1700000002000'])
  expect(timestampInput.element.value).toBe('1700000001')
  expect(timestampForm.findAll('code').map(value => value.text())).toEqual([
    '2023-11-15 06:13:21', '2023-11-14 22:13:21',
  ])
})

it('顶部时间戳独立更新，复制的是当前显示的整数秒', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(1700000000123)
  const page = await open('/tools/timestamp-convert')
  const clock = page.get('section[aria-labelledby="timestamp-clock-title"]')
  expect(clock.get('code').text()).toBe('1700000000')

  await vi.advanceTimersByTimeAsync(1877)
  expect(clock.get('code').text()).toBe('1700000002')
  expect(page.get<HTMLInputElement>('#unix-timestamp').element.value).toBe('1700000000000')
  expect(page.get<HTMLInputElement>('#date-time').element.value).toBe('2023-11-15 06:13:20')

  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  try {
    await clock.get('button[aria-label="复制当前时间戳"]').trigger('click')
    expect(writeText).toHaveBeenCalledWith('1700000002')
  } finally {
    vi.unstubAllGlobals()
  }
})

it('Base64 可往返中文和 Emoji，拒绝非 UTF-8 字节', async () => {
  const page = await open('/tools/base64-convert')
  const input = page.get<HTMLTextAreaElement>('#base64-source')
  const output = page.get<HTMLTextAreaElement>('#base64-result')
  const encode = page.findAll('button').find(button => button.text() === '编码为 Base64')!
  const decode = page.findAll('button').find(button => button.text() === '解码为文本')!
  await input.setValue('中文😃\n')
  await encode.trigger('click')
  expect(output.element.value).toBe('5Lit5paH8J+Ygwo=')

  await input.setValue('5Lit5paH8J-Ygwo')
  await decode.trigger('click')
  expect(output.element.value).toBe('中文😃\n')

  await input.setValue('/w==')
  await decode.trigger('click')
  expect(page.get('[role="alert"]').text()).toContain('不是有效的 UTF-8')
  expect(output.element.value).toBe('')
})

it('可从 Base64 进入 URL 编解码，往返中文并按所选方式处理加号', async () => {
  const page = await open('/tools/base64-convert')
  await router.push(page.get('a[href="/tools/url-codec"]').attributes('href'))
  expect(page.get('h1').text()).toBe('URL 编解码')
  const input = page.get<HTMLTextAreaElement>('#url-codec-source')
  const output = page.get<HTMLTextAreaElement>('#url-codec-result')
  const encode = page.findAll('button').find(button => button.text() === 'URL 编码')!
  const decode = page.findAll('button').find(button => button.text() === 'URL 解码')!

  await input.setValue('%E5%8E%A6%E9%97%A8%E5%B8%82')
  await decode.trigger('click')
  expect(output.element.value).toBe('厦门市')
  await input.setValue('厦门市')
  await encode.trigger('click')
  expect(output.element.value).toBe('%E5%8E%A6%E9%97%A8%E5%B8%82')

  await input.setValue('a+b%2Bc')
  await decode.trigger('click')
  expect(output.element.value).toBe('a+b+c')
  await page.get('#url-codec-mode').setValue('form')
  await decode.trigger('click')
  expect(output.element.value).toBe('a b+c')
  await input.setValue('a b+c')
  await encode.trigger('click')
  expect(output.element.value).toBe('a+b%2Bc')

  await input.setValue('%E5%8E')
  await decode.trigger('click')
  expect(page.get('[role="alert"]').text()).toContain('UTF-8')
  expect(output.element.value).toBe('')
})

it('文本对比保留空白差异、行号和末尾换行，并可筛掉相同行', async () => {
  const page = await open('/tools/text-diff')
  await page.get('#original-text').setValue('相同\n改动 \n结尾')
  await page.get('#modified-text').setValue('相同\n改动\n结尾\n')
  await page.get('form').trigger('submit')
  expect(page.get('.diff-counts').text()).toContain('新增 2 行')
  expect(page.get('.diff-counts').text()).toContain('删除 2 行')
  expect(page.findAll('tbody tr')).toHaveLength(5)

  const [onlyChanges, whitespace] = page.findAll('input[type="checkbox"]')
  await onlyChanges.setValue(true)
  await whitespace.setValue(true)
  expect(page.findAll('tbody tr')).toHaveLength(4)
  expect(page.get('tr.removed code').text()).toBe('改动·')
  expect(page.get('.diff-no-newline').text()).toBe('无行尾换行')
  const removedLine = page.get('tr.removed').findAll('td').slice(0, 2).map(cell => cell.text())
  expect(removedLine).toEqual(['2', ''])
})

it('批量替换混合分隔符，可选择跳过空项和去重', async () => {
  const page = await open('/tools/separator-replace')
  const input = page.get('#separator-source')
  const output = page.get<HTMLTextAreaElement>('#separator-result')
  await input.setValue('甲\n乙\n乙')
  expect(output.element.value).toBe('甲,乙,乙')

  await page.get('input[value=","]').setValue(true)
  await page.get('input[value=" "]').setValue(true)
  await page.get('#separator-target').setValue(';')
  await input.setValue('甲\r\n乙, 甲 丙,')
  expect(output.element.value).toBe('甲;乙;;甲;丙;')

  await page.get('#separator-skip-empty').setValue(true)
  expect(output.element.value).toBe('甲;乙;甲;丙')
  await page.get('#separator-deduplicate').setValue(true)
  expect(output.element.value).toBe('甲;乙;丙')
})

it('自定义分隔符按字面匹配，可复制结果并清空输入', async () => {
  const page = await open('/tools/separator-replace')
  const input = page.get<HTMLTextAreaElement>('#separator-source')
  const output = page.get<HTMLTextAreaElement>('#separator-result')
  await input.setValue('甲||乙|丙\n丁')
  await page.get('input[value="|"]').setValue(true)
  await page.get('input[value="custom"]').setValue(true)
  expect(page.get('[role="alert"]').text()).toContain('自定义原分隔符')

  await page.get('#separator-custom-source').setValue('||')
  await page.get('#separator-target').setValue('custom')
  expect(page.get('[role="alert"]').text()).toContain('自定义目标分隔符')
  await page.get('#separator-custom-target').setValue('$&')
  expect(output.element.value).toBe('甲$&乙$&丙$&丁')

  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  try {
    await page.findAll('button').find(button => button.text() === '复制结果')!.trigger('click')
    expect(writeText).toHaveBeenCalledWith('甲$&乙$&丙$&丁')
  } finally {
    vi.unstubAllGlobals()
  }

  await page.get('#separator-target').setValue('')
  expect(output.element.value).toBe('甲乙丙丁')
  await page.findAll('button').find(button => button.text() === '清空')!.trigger('click')
  expect(input.element.value).toBe('')
  expect(output.element.value).toBe('')
})

it('两个公网地址独立返回，IPv4 始终排在 IPv6 前面', async () => {
  const ipv4 = Promise.withResolvers<Response>()
  const fetchIp = vi.fn()
    .mockReturnValueOnce(ipv4.promise)
    .mockResolvedValueOnce(Response.json({ ip: '2606:4700:4700::1111', country_code: 'CN', region: 'Guangdong', city: 'Guangzhou' }))
    .mockResolvedValueOnce(Response.json({ ip: '2001:4860:4860::8888', country_code: 'JP', region: 'Tokyo', city: 'Tokyo' }))
  vi.stubGlobal('fetch', fetchIp)
  try {
    const page = await open('/tools/ip-location')
    const current = page.get('section[aria-labelledby="current-ip-title"]')
    const form = page.get('form[aria-labelledby="ip-query-title"]')
    const versions = () => current.findAll('.ip-version').map(label => label.text())
    await vi.waitFor(() => expect(versions()).toEqual(['IPv6']))
    expect(current.get('[role="status"]').text()).toContain('正在查询 IPv4')

    expect(fetchIp).toHaveBeenNthCalledWith(1, 'https://api-ipv4.ip.sb/geoip', expect.objectContaining({ credentials: 'omit' }))
    expect(fetchIp).toHaveBeenNthCalledWith(2, 'https://api-ipv6.ip.sb/geoip', expect.any(Object))
    ipv4.resolve(Response.json({ ip: '1.1.1.1', country_code: 'CN', region: 'Fujian', city: 'Xiamen' }))
    await vi.waitFor(() => expect(versions()).toEqual(['IPv4', 'IPv6']))
    const details = current.findAll('.ip-details')
    expect(details[0].findAll('dd').map(field => field.text())).toEqual(['中国', '福建省', '厦门市'])
    expect(details[1].findAll('dd').map(field => field.text())).toEqual(['中国', '广东省', '广州市'])

    await form.get('#ip-query-input').setValue(' 2001:4860:4860:0000:0000:0000:0000:8888 ')
    await form.trigger('submit')
    await flushPromises()

    expect(fetchIp).toHaveBeenNthCalledWith(3, 'https://api.ip.sb/geoip/2001%3A4860%3A4860%3A%3A8888', expect.any(Object))
    expect(form.get('code').text()).toBe('2001:4860:4860::8888')
    expect(form.get('.ip-version').text()).toBe('IPv6')
    expect(form.findAll('dd').map(field => field.text())).toEqual(['日本', '东京都', '东京'])
    expect(current.findAll('code').map(value => value.text())).toEqual(['1.1.1.1', '2606:4700:4700::1111'])
  } finally {
    vi.unstubAllGlobals()
  }
})

it('公网查询限流后可刷新，只有 IPv4 可用时仍显示结果', async () => {
  const fetchIp = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ ip: '8.8.8.8', country: 'United States' }))
    .mockRejectedValueOnce(new TypeError('IPv6 unavailable'))
  vi.stubGlobal('fetch', fetchIp)
  try {
    const page = await open('/tools/ip-location')
    const current = page.get('section[aria-labelledby="current-ip-title"]')
    const form = page.get('form[aria-labelledby="ip-query-title"]')
    await flushPromises()
    expect(current.get('[role="alert"]').text()).toContain('查询次数过多')

    await form.get('#ip-query-input').setValue('256.0.1.1')
    await form.trigger('submit')
    expect(form.get('#ip-query-error').text()).toContain('有效的 IPv4 或 IPv6')

    await form.get('#ip-query-input').setValue('::ffff:192.168.1.20')
    await form.trigger('submit')
    expect(form.get('#ip-query-error').text()).toContain('私网')
    expect(fetchIp).toHaveBeenCalledTimes(2)

    await current.get('button[aria-label="刷新当前公网 IP"]').trigger('click')
    await flushPromises()
    expect(fetchIp).toHaveBeenCalledTimes(4)
    expect(current.find('[role="alert"]').exists()).toBe(false)
    expect(current.findAll('.ip-version').map(label => label.text())).toEqual(['IPv4'])
    expect(current.get('code').text()).toBe('8.8.8.8')
    expect(current.findAll('dd').map(field => field.text())).toEqual(['United States', '暂无数据', '暂无数据'])
  } finally {
    vi.unstubAllGlobals()
  }
})

it('生活工具分类包含快递查询入口', async () => {
  const page = await open('/?category=life')
  expect(page.findAll('.tool-card h3').map(title => title.text())).toEqual([
    '日期计算器', '星座与四象', '快递查询', '答案之书', '今天吃什么',
  ])
  await router.push(page.get('a.tool-title-link[href="/tools/parcel-tracking"]').attributes('href'))
  expect(page.get('h1').text()).toBe('快递查询')
})

it('答案之书支持默想和写下问题，连续翻页会换一句答案', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const page = await open('/?category=life')
  await router.push(page.get('a.tool-title-link[href="/tools/answer-book"]').attributes('href'))
  expect(page.get('h1').text()).toBe('答案之书')
  expect(page.get('form button').text()).toBe('翻开答案')

  await page.get('form').trigger('submit')
  const firstAnswer = page.get('blockquote').text()
  expect(firstAnswer).toBeTruthy()
  expect(page.get('form button').text()).toBe('再翻一页')

  await page.get('#book-question').setValue('  现在开始写草稿吗？  ')
  await page.get('form').trigger('submit')
  expect(page.get('[role="status"]').text()).toContain('现在开始写草稿吗？')
  expect(page.get('blockquote').text()).not.toBe(firstAnswer)
})

it('今天吃什么按启用的餐食抽签，重开后记住名单和上次结果', async () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  const page = await open('/?category=life')
  await router.push(page.get('a.tool-title-link[href="/tools/meal-picker"]').attributes('href'))
  const menu = '牛肉面，馄饨\n煲仔饭、牛肉面'
  const options = () => page.findAll('button.meal-option')
  const draw = () => page.get<HTMLButtonElement>('button.button-primary')
  try {
    expect(page.get('h1').text()).toBe('今天吃什么')
    expect(options().length).toBeGreaterThan(1)

    await page.get('#meal-menu').setValue(menu)
    expect(options().map(option => option.text())).toEqual(['牛肉面', '馄饨', '煲仔饭'])
    await options()[0].trigger('click')
    expect(options()[0].attributes('aria-pressed')).toBe('false')
    await draw().trigger('click')
    expect(page.get('[role="status"]').text()).toBe('馄饨')
    await draw().trigger('click')
    expect(page.get('[role="status"]').text()).toBe('煲仔饭')

    await router.push('/')
    await router.push('/tools/meal-picker')
    expect(page.get<HTMLTextAreaElement>('#meal-menu').element.value).toBe(menu)
    expect(options()[0].attributes('aria-pressed')).toBe('true')
    random.mockReturnValue(0.99)
    await draw().trigger('click')
    expect(page.get('[role="status"]').text()).toBe('馄饨')

    await page.get('input[type="checkbox"]').setValue(false)
    random.mockReturnValue(0.4)
    await draw().trigger('click')
    expect(page.get('[role="status"]').text()).toBe('馄饨')

    await page.get('#meal-menu').setValue(' ')
    expect(draw().element.disabled).toBe(true)
  } finally {
    localStorage.removeItem('lee-toolbox:meal-picker:menu')
    localStorage.removeItem('lee-toolbox:meal-picker:last-meal')
  }
})

it('今天吃什么按多选的类型和口味筛选，兼容已有名单和自定义标签', async () => {
  const page = await open('/tools/meal-picker')
  const options = () => page.findAll('button.meal-option')
  const names = () => options().map(option => option.text())
  const draw = () => page.get<HTMLButtonElement>('button.button-primary')
  async function toggleTag(label: string) {
    const tag = page.findAll('button.meal-tag').find(button => button.text() === label)
    if (!tag) throw new Error(`缺少偏好标签 ${label}`)
    await tag.trigger('click')
  }

  try {
    expect(options().length).toBeGreaterThan(12)
    await page.get('#meal-menu').setValue('煲仔饭、馄饨\n自制辣拌面 | 面 辣\n自制泡菜饭｜饭 辣\n今日特餐')
    await toggleTag('面')
    await toggleTag('饭')
    expect(names()).toEqual(['煲仔饭', '自制辣拌面', '自制泡菜饭'])

    await toggleTag('辣')
    expect(names()).toEqual(['自制辣拌面', '自制泡菜饭'])
    await options()[0].trigger('click')
    await draw().trigger('click')
    expect(page.get('[role="status"]').text()).toBe('自制泡菜饭')

    await toggleTag('面')
    await toggleTag('饭')
    await toggleTag('粥')
    expect(names()).toEqual([])
    expect(draw().element.disabled).toBe(true)
    expect(page.text()).toContain('没有符合偏好的餐食')

    await page.get('.meal-preferences .browser-panel-heading button').trigger('click')
    expect(names()).toEqual(['煲仔饭', '馄饨', '自制辣拌面', '自制泡菜饭', '今日特餐'])
    expect(options()[2].attributes('aria-pressed')).toBe('false')
  } finally {
    localStorage.removeItem('lee-toolbox:meal-picker:menu')
    localStorage.removeItem('lee-toolbox:meal-picker:last-meal')
  }
})

it.each([
  [' 79000000000000 ', '中通快递', 'https://www.zto.com/check/detail?waybills=79000000000000'],
  ['SF0000000000000', '顺丰速运', 'https://www.sf-express.com/chn/sc/waybill/waybill-detail/SF0000000000000'],
  ['YT0000000000000', '圆通速递', 'https://www.yto.net.cn/ytoExpress/waybill/waybillDetail?mailNo=YT0000000000000'],
])('输入 %s 识别为 %s，提交时内嵌带单号的官网详情', async (number, name, url) => {
  const openOfficial = vi.spyOn(window, 'open').mockReturnValue(null)
  const page = await open('/tools/parcel-tracking')
  expect(page.get('#parcel-carrier option:checked').text()).toBe('自动识别')
  await page.get('#parcel-number').setValue(number)
  expect(page.get('[role="status"]').text()).toContain(`可能是${name}`)
  expect(page.find('iframe').exists()).toBe(false)

  await page.get('form').trigger('submit')
  const frame = page.get('iframe')
  expect(frame.attributes('title')).toBe(`${name}运单详情`)
  expect(frame.attributes('src')).toBe(url)
  expect(page.get('a[target="_blank"]').attributes('href')).toBe(url)
  expect(openOfficial).not.toHaveBeenCalled()
})

it('运单号无法识别时可手选，切换公司会清除旧详情', async () => {
  const page = await open('/tools/parcel-tracking')
  const number = page.get('#parcel-number')
  const company = page.get('#parcel-carrier')
  const form = page.get('form')
  await number.setValue(' 00000001 ')
  expect(page.get('[role="status"]').text()).toContain('请手动选择')
  expect(page.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(true)
  await form.trigger('submit')
  expect(page.find('iframe').exists()).toBe(false)

  await company.setValue('zhongtong')
  await form.trigger('submit')
  expect(page.get('iframe').attributes('src')).toBe('https://www.zto.com/check/detail?waybills=00000001')

  await company.setValue('shunfeng')
  expect(page.find('iframe').exists()).toBe(false)
  await number.setValue('79000000000000')
  await form.trigger('submit')
  expect(page.get('iframe').attributes('title')).toBe('顺丰速运运单详情')
})

it('快递查询拦截粘贴了整段订单文案的输入', async () => {
  const page = await open('/tools/parcel-tracking')
  await page.get('#parcel-carrier').setValue('zhongtong')
  await page.get('#parcel-number').setValue('运单号：00000001')
  await page.get('form').trigger('submit')
  expect(page.get('[role="alert"]').text()).toContain('6 至 32 位')
  expect(page.find('iframe').exists()).toBe(false)
})

it('无法页内查件时提示并提供官网入口，不自动跳转', async () => {
  const openOfficial = vi.spyOn(window, 'open').mockReturnValue(null)
  const page = await open('/tools/parcel-tracking')
  await page.get('#parcel-number').setValue('JT0000000000000')
  await page.get('form').trigger('submit')
  expect(page.get('.parcel-result [role="status"]').text()).toContain('暂不支持页内直接查件')
  expect(page.get('a[target="_blank"]').attributes('href')).toBe('https://www.jtexpress.com.cn/track')
  expect(page.find('iframe').exists()).toBe(false)
  expect(openOfficial).not.toHaveBeenCalled()
})

it('重复查询会刷新详情，清空单号会移除当前详情', async () => {
  const page = await open('/tools/parcel-tracking')
  await page.get('#parcel-number').setValue('79000000000000')
  const form = page.get('form')
  await form.trigger('submit')
  const firstFrame = page.get('iframe').element
  await form.trigger('submit')
  expect(page.get('iframe').element).not.toBe(firstFrame)
  await page.get('#parcel-number').setValue('')
  expect(page.find('iframe').exists()).toBe(false)
})

it('日期计算默认用北京时间的今天，能计算日期差并显示推算日期的星期和农历', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-16T16:05:00Z'))
  const page = await open('/tools/date-calculator')
  const difference = page.get('form[aria-labelledby="date-difference-title"]')
  const projection = page.get('form[aria-labelledby="date-projection-title"]')
  const start = page.get<HTMLInputElement>('#date-difference-first')
  const end = page.get('#date-difference-second')
  expect(start.element.value).toBe('2026-11-17')
  expect(page.get<HTMLInputElement>('#date-projection-base').element.value).toBe('2026-11-17')

  await end.setValue('2025-01-21')
  await difference.trigger('submit')
  expect(difference.get('[role="status"] strong').text()).toBe('665')

  await start.setValue('2024-02-28')
  await end.setValue('2024-03-01')
  await difference.trigger('submit')
  expect(difference.get('[role="status"] strong').text()).toBe('2')

  await page.get('#date-projection-direction').setValue('-1')
  await page.get('#date-projection-amount').setValue('90')
  await projection.trigger('submit')
  expect(projection.get('time').attributes('datetime')).toBe('2026-08-19')
  expect(projection.get('[role="status"]').text()).toContain('星期三')
  expect(projection.get('[role="status"]').text()).toContain('马年七月初七')
})

it('按工作日推算时能向前和向后跨过周末', async () => {
  const page = await open('/tools/date-calculator')
  const projection = page.get('form[aria-labelledby="date-projection-title"]')
  await page.get('#date-projection-base').setValue('2026-11-22')
  await page.get('#date-projection-unit').setValue('workdays')
  await page.get('#date-projection-amount').setValue('6')
  await projection.trigger('submit')
  expect(projection.get('time').text()).toBe('2026-11-30')

  await page.get('#date-projection-direction').setValue('-1')
  await page.get('#date-projection-amount').setValue('1')
  await projection.trigger('submit')
  expect(projection.get('time').text()).toBe('2026-11-20')

  await page.get('#date-projection-amount').setValue('-1')
  await projection.trigger('submit')
  expect(projection.get('[role="alert"]').text()).toContain('大于或等于 0 的整数天数')
  expect(projection.find('time').exists()).toBe(false)
})

it('星座查询处理跨年边界和闰日，并展示十二星座与四象分组', async () => {
  const page = await open('/tools/zodiac-lookup')
  const birthday = page.get('#zodiac-birthday')
  expect(page.findAll('.zodiac-table tbody tr')).toHaveLength(12)
  expect(page.findAll('.zodiac-elements dd').map(group => group.text())).toEqual([
    '白羊座、狮子座、射手座', '金牛座、处女座、摩羯座', '双子座、天秤座、水瓶座', '巨蟹座、天蝎座、双鱼座',
  ])

  for (const date of ['1999-12-22', '2000-01-19']) {
    await birthday.setValue(date)
    expect(page.get('.zodiac-result h3').text()).toBe('摩羯座')
    expect(page.get('.zodiac-result .element-badge').text()).toBe('土象')
    expect(page.get('.zodiac-match').text()).toContain('12月22日 – 1月19日')
  }

  await birthday.setValue('2000-01-20')
  expect(page.get('.zodiac-result h3').text()).toBe('水瓶座')
  await birthday.setValue('2000-02-29')
  expect(page.get('.zodiac-result h3').text()).toBe('双鱼座')
  expect(page.get('.zodiac-result .element-badge').text()).toBe('水象')
})
