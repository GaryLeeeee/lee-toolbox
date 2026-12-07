import { expect, it } from 'vitest'
import { previewCron } from '../src/tools/cron-preview/cron'

const monday = new Date('2026-12-06T20:00:00Z')
const beijing = 'Asia/Shanghai'

it('区分 Linux、Go、Spring 和 Quartz 的星期编号', () => {
  const expression = '0 30 9 ? * 1'
  expect(previewCron(expression, 'spring', beijing, monday).dates[0].toISOString()).toBe('2026-12-07T01:30:00.000Z')
  expect(previewCron(expression, 'quartz', beijing, monday).dates[0].toISOString()).toBe('2026-12-13T01:30:00.000Z')
  expect(previewCron('30 9 * * 7', 'linux', beijing, monday).dates[0].toISOString()).toBe('2026-12-13T01:30:00.000Z')
  expect(() => previewCron('30 9 * * 7', 'go', beijing, monday)).toThrow('0–6')
})

it('同一个 Go 模式按字段个数识别分钟和秒级表达式', () => {
  expect(previewCron('30 9 * * MON', 'go', beijing, monday).dates[0].toISOString()).toBe('2026-12-07T01:30:00.000Z')
  expect(previewCron('  12  30\t9 * * MON ', 'go', beijing, monday).dates[0].toISOString()).toBe('2026-12-07T01:30:12.000Z')
  expect(previewCron('@weekly', 'go', beijing, monday).dates[0].toISOString()).toBe('2026-12-12T16:00:00.000Z')
  expect(() => previewCron('12 30 9 * * MON 2026', 'go', beijing, monday)).toThrow('5 或 6 位')
})

it('同一个日与星期条件在 Linux、Spring 和 Quartz 中按各自的规则处理', () => {
  const expression = '30 9 13 * MON'
  const linux = previewCron(expression, 'linux', beijing, monday).dates
  expect(linux.slice(0, 2).map(date => date.toISOString())).toEqual([
    '2026-12-07T01:30:00.000Z', '2026-12-13T01:30:00.000Z',
  ])
  expect(previewCron(`0 ${expression}`, 'spring', beijing, monday).dates[0].toISOString()).toBe('2027-09-13T01:30:00.000Z')
  expect(() => previewCron(`0 ${expression}`, 'quartz', beijing, monday)).toThrow('须有且只有一个')
})

it('Quartz 按年份计算指定月份的最后一个工作日', () => {
  const { dates } = previewCron('0 0 18 LW 1 ? 2027', 'quartz', beijing, monday)
  expect(dates.map(date => date.toISOString())).toEqual(['2027-01-29T10:00:00.000Z'])
  expect(previewCron('0 30 9 L-3 * *', 'spring', beijing, monday).dates[0].toISOString()).toBe('2026-12-28T01:30:00.000Z')
})

it('Go 的 @every 从基准时间按整秒间隔推算', () => {
  const from = new Date('2026-12-06T20:00:00.500Z')
  const { dates } = previewCron('@every 1h30m', 'go', beijing, from)
  expect(dates.slice(0, 2).map(date => date.toISOString())).toEqual([
    '2026-12-06T21:30:00.000Z', '2026-12-06T23:00:00.000Z',
  ])
  expect(() => previewCron('@every +', 'go', beijing, from)).toThrow('时间间隔')
})

it('按对应调度器处理纽约夏令时跳过或重复的时钟时间', () => {
  const zone = 'America/New_York'
  const springGap = new Date('2027-03-13T12:00:00Z')
  expect(previewCron('30 2 * * *', 'go', zone, springGap).dates[0].toISOString()).toBe('2027-03-15T06:30:00.000Z')
  expect(previewCron('0 30 2 * * *', 'spring', zone, springGap).dates[0].toISOString()).toBe('2027-03-15T06:30:00.000Z')
  expect(previewCron('0 30 2 * * ?', 'quartz', zone, springGap).dates[0].toISOString()).toBe('2027-03-15T06:30:00.000Z')

  const autumnOverlap = new Date('2026-10-31T12:00:00Z')
  const springRuns = previewCron('0 30 1 * * *', 'spring', zone, autumnOverlap).dates
  expect(springRuns.slice(0, 2).map(date => date.toISOString())).toEqual([
    '2026-11-01T05:30:00.000Z', '2026-11-01T06:30:00.000Z',
  ])
  const quartzRuns = previewCron('0 30 1 * * ?', 'quartz', zone, autumnOverlap).dates
  expect(quartzRuns.slice(0, 2).map(date => date.toISOString())).toEqual([
    '2026-11-01T06:30:00.000Z', '2026-11-02T06:30:00.000Z',
  ])
})
