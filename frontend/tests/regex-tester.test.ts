// @vitest-environment node

import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { beforeAll, expect, it } from 'vitest'
import { regexExamples } from '../src/tools/regex-tester/examples'
import { startGoRegexp, type RegexRunner } from '../src/tools/regex-tester/regexEngine'

let run: RegexRunner

beforeAll(async () => {
  const url = new URL('../src/tools/regex-tester/engine/go-regexp.wasm.gz', import.meta.url)
  const binary = Uint8Array.from(gunzipSync(await readFile(url)))
  run = await startGoRegexp(binary.buffer)
})

it('用实际 Go 引擎返回 UTF-8 字节位置和命名组，并展开 Go 替换模板', () => {
  const result = run({
    pattern: String.raw`(?P<kind>GET|POST) (\S+)(?: (\d+))?`,
    text: '请求 GET /api 中文\nPOST /health 200',
    replacement: '${kind}:${2}:${3}$$',
  })
  expect(result).toMatchObject({
    names: ['', 'kind', '', ''],
    matches: [[7, 15, 7, 10, 11, 15, -1, -1], [23, 39, 23, 27, 28, 35, 36, 39]],
    replacement: '请求 GET:/api:$ 中文\nPOST:/health:200$',
  })
})

it('Go 拒绝环视和反向引用，并按规则处理零宽匹配和空模板', () => {
  expect(run({ pattern: 'a(?=b)', text: 'ab' })).toHaveProperty('error', expect.stringContaining('unsupported'))
  expect(run({ pattern: String.raw`(a)\1`, text: 'aa' })).toHaveProperty('error', expect.stringContaining('escape'))
  expect(run({ pattern: '^|$', text: '汉', replacement: '-' })).toMatchObject({
    matches: [[0, 0], [3, 3]],
    replacement: '-汉-',
  })
  expect(run({ pattern: 'a', text: 'aba', replacement: '' })).toHaveProperty('replacement', 'b')
})

it('超过展示上限时仍预览完整替换结果', () => {
  const result = run({ pattern: 'x', text: 'x'.repeat(101), replacement: 'y' })
  expect(result).toMatchObject({
    truncated: true,
    replacement: 'y'.repeat(101),
  })
  expect('matches' in result && result.matches?.length).toBe(100)
})

it('常见示例能在 Go 引擎匹配对应内容，脱敏示例保留首尾位', () => {
  const expected: Record<string, string[]> = {
    提取数字: ['42', '007'],
    提取邮箱: ['dev@example.com', 'support@example.org'],
    筛选日志: ['warn 请求耗时过长', 'ERROR 请求超时'],
    校验用户名: ['lee_dev01'],
    提取汉字: ['解析', '简体中文', '繁體中文'],
    手机号脱敏: ['13800001234'],
  }
  for (const example of regexExamples) {
    const result = run(example)
    if ('error' in result) throw new Error(result.error)
    const bytes = Buffer.from(example.text)
    expect(result.matches?.map(([start, end]) => bytes.subarray(start, end).toString())).toEqual(expected[example.title])
    if (example.replacement) expect(result.replacement).toBe('测试号码 138****1234')
  }
})
