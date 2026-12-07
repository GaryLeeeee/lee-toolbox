import { Cron, CronDate, CronPattern, type CronOptions } from 'croner'

export const cronDialects = {
  linux: { name: 'Linux（crontab）', example: '30 9 * * MON-FRI', fieldCounts: [5] },
  go: { name: 'Go（robfig/cron v3）', example: '30 9 * * MON-FRI', fieldCounts: [5, 6] },
  spring: { name: 'Java（Spring @Scheduled）', example: '0 30 9 * * MON-FRI', fieldCounts: [6] },
  quartz: { name: 'Java（Quartz CronTrigger）', example: '0 30 9 ? * MON-FRI', fieldCounts: [6, 7] },
} as const

export type CronDialect = keyof typeof cronDialects
export const runCount = 10
export const defaultCronTimezone = 'Asia/Shanghai'

const weeklyNames = 'SUN–SAT'
const macros = new Map([
  ['@yearly', '0 0 1 1 *'],
  ['@annually', '0 0 1 1 *'],
  ['@monthly', '0 0 1 * *'],
  ['@weekly', '0 0 * * SUN'],
  ['@daily', '0 0 * * *'],
  ['@midnight', '0 0 * * *'],
  ['@hourly', '0 * * * *'],
])

const timeFields = [
  { name: '秒', range: '0–59', description: '一分钟内的第几秒。' },
  { name: '分', range: '0–59', description: '一小时内的第几分钟。' },
  { name: '时', range: '0–23', description: '按所选时区的 24 小时制计算。' },
  { name: '日', range: '1–31', description: '一个月内的第几天。' },
  { name: '月', range: '1–12 或 JAN–DEC', description: '一年内的第几个月。' },
] as const

const weekdays = {
  linux: `0–7 或 ${weeklyNames}，周日为 0 或 7`,
  go: `0–6 或 ${weeklyNames}，周日为 0`,
  spring: `0–7 或 ${weeklyNames}，周日为 0 或 7`,
  quartz: `1–7 或 ${weeklyNames}，周日为 1`,
}

function readCronFields(expression: string, dialect: CronDialect) {
  const source = expression.trim()
  const { fieldCounts } = cronDialects[dialect]
  const macro = dialect === 'quartz' ? undefined : macros.get(source)
  const pattern = macro ? (fieldCounts[0] === 5 ? macro : `0 ${macro}`) : source
  const values = pattern ? pattern.split(/\s+/) : []
  const fieldCount = fieldCounts.find(count => count === values.length)
  return { values, fieldCount }
}

export function describeCronFields(expression: string, dialect: CronDialect) {
  const { values, fieldCount } = readCronFields(expression, dialect)
  const hasSeconds = (fieldCount ?? cronDialects[dialect].fieldCounts[0]) >= 6
  const fields = [
    ...timeFields.slice(hasSeconds ? 0 : 1),
    { name: '星期', range: weekdays[dialect], description: '一周内的哪几天。' },
  ]
  if (dialect === 'quartz') {
    fields.push({ name: '年', range: '1970–2099', description: '可省略，省略时匹配预览范围内的年份。' })
  }
  return fields.map((field, index) => ({ ...field, value: fieldCount ? values[index] : undefined }))
}

const durationUnits: Record<string, bigint> = {
  ns: 1n, us: 1000n, 'µs': 1000n, 'μs': 1000n, ms: 1000000n,
  s: 1000000000n, m: 60000000000n, h: 3600000000000n,
}

function intervalRuns(duration: string, from: Date) {
  const unsigned = duration.replace(/^[+-]/, '')
  const parts = Array.from(unsigned.matchAll(/(\d+(?:\.\d*)?|\.\d+)(ns|[uµμ]s|ms|s|m|h)/g))
  if (!unsigned || (unsigned !== '0' && parts.map(part => part[0]).join('') !== unsigned)) {
    throw new Error('请输入 Go 的时间间隔，例如 @every 1h30m 或 @every 20s。')
  }
  const nanoseconds = parts.reduce((total, [, amount, unit]) => {
    const [whole, fraction = ''] = amount.split('.')
    return total + BigInt(whole + fraction) * durationUnits[unit] / (10n ** BigInt(fraction.length))
  }, 0n)
  const maxDuration = duration.startsWith('-') ? 2n ** 63n : 2n ** 63n - 1n
  if (nanoseconds > maxDuration) throw new Error('时间间隔超出 Go time.Duration 的范围。')
  const seconds = duration.startsWith('-') ? 1 : Math.max(1, Number(nanoseconds / durationUnits.s))
  const start = Math.floor(from.getTime() / 1000)
  return Array.from({ length: runCount }, (_, index) => new Date((start + (index + 1) * seconds) * 1000))
}

function fieldEndpoints(field: string) {
  return field.split(',').flatMap(item => item.split('/', 1)[0].split('-'))
}

function offsetAt(date: Date, zone: string) {
  const local = new CronDate(date, zone)
  return Date.UTC(local.year, local.month, local.day, local.hour, local.minute, local.second) - date.getTime()
}

function quartzRuns(cron: Cron, from: Date, zone: string) {
  const dates: Date[] = []
  for (const date of cron.enumerate(from)) {
    const instant = date.getTime()
    const laterOffset = offsetAt(new Date(instant + 86_400_000), zone)
    const rollback = offsetAt(date, zone) - laterOffset
    // Quartz's Calendar resolves an ambiguous wall time to its later occurrence.
    if (rollback > 0 && offsetAt(new Date(instant + rollback), zone) === laterOffset) continue
    dates.push(date)
    if (dates.length === runCount) break
  }
  return dates
}

function cronDateFormat(timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    timeZoneName: 'shortOffset',
  })
}

export function previewCron(source: string, dialect: CronDialect, timeZone: string, from: Date) {
  const expression = source.trim()
  if (!expression) throw new Error('请输入 Cron 表达式。')
  if (expression.length > 256) throw new Error('Cron 表达式最多 256 个字符。')
  const zone = timeZone.trim()
  if (!zone) throw new Error('请输入时区，例如 Asia/Shanghai。')
  let format: Intl.DateTimeFormat
  try {
    format = cronDateFormat(zone)
  } catch {
    throw new Error('时区无效，请使用 Asia/Shanghai、UTC 等时区名称。')
  }

  if (expression === '@reboot') throw new Error('@reboot 在调度器启动时触发，没有固定的未来时间。')
  if (expression === '-' && dialect === 'spring') throw new Error('Spring 的 - 表示禁用该任务。')
  if (/^(?:CRON_TZ|TZ)=/.test(expression)) throw new Error('请在「时区」中填写时区，表达式栏只填 Cron 表达式。')
  if (dialect === 'go' && /^@every\s+\S+$/.test(expression)) {
    return { dates: intervalRuns(expression.split(/\s+/)[1], from), from, zone, format }
  }

  const { values, fieldCount } = readCronFields(expression, dialect)
  if (fieldCount === undefined) {
    const count = dialect === 'quartz' ? '6 位，或加上年份共 7 位' : `${cronDialects[dialect].fieldCounts.join(' 或 ')} 位`
    throw new Error(`所选方言需要 ${count}。请只填写表达式。`)
  }
  const fields = values.map(value => value.toUpperCase())
  if (fieldCount === 5) fields.unshift('0')

  const day = fields[3]
  const weekday = fields[5]
  const java = dialect === 'spring' || dialect === 'quartz'
  if (expression.includes('+') || (dialect === 'linux' && expression.includes('?'))) {
    throw new Error('表达式包含所选方言不支持的符号。')
  }
  if (java && fields.some((field, index) => field.includes('?')
    && (field !== '?' || (index !== 3 && index !== 5)))) {
    throw new Error('? 只能单独用在「日」或「星期」字段。')
  }
  if (!java && (/[LW]/.test(day) || /[LW#]/.test(weekday.replace(/SUN|MON|TUE|WED|THU|FRI|SAT/g, '')))) {
    throw new Error('L、W 和 # 是 Spring、Quartz 的日历扩展。')
  }
  if (dialect === 'go' && fieldEndpoints(weekday).some(value => Number(value) === 7)) {
    throw new Error('robfig/cron v3 的星期数字为 0–6，周日请写 0 或 SUN。')
  }
  if (dialect === 'quartz') {
    if ((day === '?') === (weekday === '?')) throw new Error('Quartz 的「日」和「星期」须有且只有一个填 ?。')
    if (weekday === 'L') fields[5] = '7'
    if (fields[6] && fieldEndpoints(fields[6]).some(value => /^\d+$/.test(value)
      && (Number(value) < 1970 || Number(value) > 2099))) {
      throw new Error('Quartz 模式的预览年份范围为 1970–2099。')
    }
  }

  let dayOffset = 0
  const lastDayOffset = /^L-([1-9]\d?)$/.exec(day)
  if (lastDayOffset) {
    dayOffset = -Number(lastDayOffset[1])
    if (dayOffset < -27 || (weekday !== '?' && weekday !== '*')) {
      throw new Error('L-偏移支持 1–27 天，请将星期留空约束（* 或 ?）。')
    }
    fields[3] = 'L'
  } else if (day.includes('L-')) {
    throw new Error('L-偏移需单独使用，例如 L-3。')
  }
  const options: CronOptions = {
    paused: true,
    timezone: zone,
    alternativeWeekdays: dialect === 'quartz',
    domAndDow: dialect === 'spring' || (dialect === 'linux' && (day.startsWith('*') || weekday.startsWith('*'))),
    sloppyRanges: java || dialect === 'go',
    fixedTimeRule: dialect === 'linux' ? 'no-wildcard' : 'single-value',
    dayOffset,
    stopAt: dialect === 'quartz' ? '2100-01-01T00:00:00' : undefined,
  }
  if (dialect !== 'linux') {
    const parsed = new CronPattern(fields.join(' '), zone, options)
    if (parsed.isFixedTime) {
      // Keep the same second without Croner's fixed-time catch-up after a DST gap.
      const second = parsed.second.indexOf(1)
      fields[0] = `${second}-${second}/1`
    }
  }
  const cron = new Cron(fields.join(' '), options)
  const dates = dialect === 'quartz' ? quartzRuns(cron, from, zone) : cron.nextRuns(runCount, from)
  return { dates, from, zone, format }
}
