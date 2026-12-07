import type { RegexInput } from './regexEngine'

interface RegexExample extends RegexInput {
  title: string
  description: string
}

export const regexExamples: RegexExample[] = [
  {
    title: '提取数字',
    description: '找出连续的 ASCII 数字，保留前导零。',
    pattern: String.raw`\d+`,
    text: '订单 A42，剩余 007 件\n全角数字 １２３',
  },
  {
    title: '提取邮箱',
    description: '从文本中找出常见格式的邮箱地址。',
    pattern: String.raw`[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}`,
    text: '开发 dev@example.com，支持 support@example.org\n内网账号 admin@local',
  },
  {
    title: '筛选日志',
    description: '逐行查找 WARN 或 ERROR，捕获日志级别和消息。',
    pattern: String.raw`(?im)^(?P<level>WARN|ERROR)[ \t]+(?P<message>[^\r\n]*)\r?$`,
    text: 'INFO 服务启动\nwarn 请求耗时过长\nERROR 请求超时',
  },
  {
    title: '校验用户名',
    description: '校验 3–16 个字符，由英文字母、数字或下划线组成，首位为字母或下划线。',
    pattern: String.raw`\A[A-Za-z_][A-Za-z0-9_]{2,15}\z`,
    text: 'lee_dev01',
  },
  {
    title: '提取汉字',
    description: '使用 Unicode 字符属性匹配连续汉字。',
    pattern: String.raw`\p{Han}+`,
    text: 'Go 解析：简体中文 / 繁體中文 / テスト',
  },
  {
    title: '手机号脱敏',
    description: '匹配以 1 开头的 11 位数字，用命名组保留前三位和后四位。',
    pattern: String.raw`\b(?P<head>1\d{2})\d{4}(?P<tail>\d{4})\b`,
    text: '测试号码 13800001234',
    replacement: '${head}****${tail}',
  },
]
