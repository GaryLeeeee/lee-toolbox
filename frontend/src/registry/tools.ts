import type { Component } from 'vue'
import { Binary, BookOpen, Braces, CalendarClock, CalendarDays, Clapperboard, Clock3, Code2, Diff, Download, Film, Globe, Images, Link2, Regex, ReplaceAll, ScanText, Soup, Sparkles, Truck } from 'lucide-vue-next'

export interface ToolDefinition {
  id: string
  name: string
  description: string
  category: string
  tags: string[]
  route: string
  execution: 'browser' | 'server'
  icon: Component
  component: () => Promise<unknown>
}
export interface ToolCategory { id: string; name: string; description: string; icon: Component }
export const categories: ToolCategory[] = [{
  id: 'media', name: '图片与影音', description: '处理图片和视频，在线预览动画素材。', icon: Film,
}, {
  id: 'developer', name: '开发工具', description: '在浏览器中处理 JSON、时间戳、Base64 和文本。', icon: Code2,
}, {
  id: 'life', name: '生活工具', description: '查询快递物流、计算日期，按生日查询星座与四象。', icon: CalendarDays,
}]
export const tools: ToolDefinition[] = [{
  id: 'video-download', name: '视频下载',
  description: '粘贴抖音分享链接，解析视频信息，选择画质并保存到本地。',
  category: 'media', tags: ['抖音', '视频', '下载', '分享链接'],
  route: '/tools/video-download', execution: 'server', icon: Download,
  component: () => import('../tools/video-download/VideoDownload.vue'),
}, {
  id: 'xiaohongshu-export', name: '小红书导出',
  description: '解析小红书分享链接，选择图片或视频导出；Live 内容可拆分保存，暂不直接导出 Live Photo。',
  category: 'media', tags: ['小红书', '图片', '视频', 'MP4', '导出'],
  route: '/tools/xiaohongshu-export', execution: 'server', icon: Images,
  component: () => import('../tools/xiaohongshu-export/XiaohongshuExport.vue'),
}, {
  id: 'svga-player', name: 'SVGA 在线播放器',
  description: '通过 URL 或本地文件预览 SVGA 动画，支持暂停、重播和逐帧查看。',
  category: 'media', tags: ['SVGA', '动画', '播放', '预览', 'URL', '上传'],
  route: '/tools/svga-player', execution: 'browser', icon: Clapperboard,
  component: () => import('../tools/svga-player/SvgaPlayer.vue'),
}, {
  id: 'screenshot-ocr', name: '截图提取文字',
  description: '粘贴或选择图片，在浏览器中识别中英文，可编辑并复制结果。',
  category: 'media', tags: ['OCR', '截图', '图片', '文字识别', '简体中文', '繁体中文', '英文'],
  route: '/tools/screenshot-ocr', execution: 'browser', icon: ScanText,
  component: () => import('../tools/screenshot-ocr/ScreenshotOcr.vue'),
}, {
  id: 'json-format', name: 'JSON 格式化',
  description: '实时校验、格式化或压缩 JSON，保留原有字段顺序和数字精度。',
  category: 'developer', tags: ['JSON', '校验', '格式化', '压缩'],
  route: '/tools/json-format', execution: 'browser', icon: Braces,
  component: () => import('../tools/json-format/JsonFormat.vue'),
}, {
  id: 'timestamp-convert', name: '时间戳转换',
  description: '将秒级或毫秒级 Unix 时间戳与北京时间、UTC 日期互转。',
  category: 'developer', tags: ['时间戳', 'Unix', 'UTC', '日期'],
  route: '/tools/timestamp-convert', execution: 'browser', icon: Clock3,
  component: () => import('../tools/timestamp-convert/TimestampConvert.vue'),
}, {
  id: 'base64-convert', name: 'Base64 互转',
  description: '在 UTF-8 文本和 Base64 之间转换，支持中文和 Emoji。',
  category: 'developer', tags: ['Base64', 'Base64URL', '编码', '解码'],
  route: '/tools/base64-convert', execution: 'browser', icon: Binary,
  component: () => import('../tools/base64-convert/Base64Convert.vue'),
}, {
  id: 'url-codec', name: 'URL 编解码',
  description: '将文本与 UTF-8 百分号编码互转，支持 URL 参数值和表单参数值。',
  category: 'developer', tags: ['URL', 'URI', '编码', '解码', '百分号编码', '查询参数', '表单'],
  route: '/tools/url-codec', execution: 'browser', icon: Link2,
  component: () => import('../tools/url-codec/UrlCodec.vue'),
}, {
  id: 'text-diff', name: '文本差异对比',
  description: '逐行比较两段文本，标出新增、删除及对应行号。',
  category: 'developer', tags: ['文本', 'Diff', '差异', '对比'],
  route: '/tools/text-diff', execution: 'browser', icon: Diff,
  component: () => import('../tools/text-diff/TextDiff.vue'),
}, {
  id: 'separator-replace', name: '分隔符批量替换',
  description: '把换行符、空格、逗号等批量替换成指定分隔符，支持自定义和去重。',
  category: 'developer', tags: ['分隔符', '文本', '替换', '制表符', 'Tab', '去重'],
  route: '/tools/separator-replace', execution: 'browser', icon: ReplaceAll,
  component: () => import('../tools/separator-replace/SeparatorReplace.vue'),
}, {
  id: 'ip-location', name: 'IP 归属地查询',
  description: '查看当前公网 IP 和对应地区，也可查询其他 IPv4 或 IPv6 地址的归属地。',
  category: 'developer', tags: ['IP', '地区', '公网', 'IPv4', 'IPv6'],
  route: '/tools/ip-location', execution: 'browser', icon: Globe,
  component: () => import('../tools/ip-location/IpLocation.vue'),
}, {
  id: 'cron-preview', name: 'Cron 时间预览',
  description: '选择调度器和时区，查看 Cron 表达式的字段含义和接下来 10 次触发时间。',
  category: 'developer', tags: ['Cron', 'Crontab', '定时任务', '调度', 'Linux', 'Go', 'Java', 'Spring', 'Quartz'],
  route: '/tools/cron-preview', execution: 'browser', icon: CalendarClock,
  component: () => import('../tools/cron-preview/CronPreview.vue'),
}, {
  id: 'regex-tester', name: '正则测试器',
  description: '使用 Go regexp 实时查看匹配高亮、捕获组、字节位置和替换结果。',
  category: 'developer', tags: ['正则', 'Regex', 'Regexp', 'Go', 'Golang', 'RE2', '捕获组', '替换'],
  route: '/tools/regex-tester', execution: 'browser', icon: Regex,
  component: () => import('../tools/regex-tester/RegexTester.vue'),
}, {
  id: 'date-calculator', name: '日期计算器',
  description: '计算两个日期相差多少天，也可按天或工作日向前、向后推算。',
  category: 'life', tags: ['日期', '天数', '工作日', '星期', '农历'],
  route: '/tools/date-calculator', execution: 'browser', icon: CalendarDays,
  component: () => import('../tools/date-calculator/DateCalculator.vue'),
}, {
  id: 'zodiac-lookup', name: '星座与四象',
  description: '输入公历生日查询星座与四象，查看十二星座日期和分组。',
  category: 'life', tags: ['星座', '生日', '四象', '火象', '土象', '风象', '水象'],
  route: '/tools/zodiac-lookup', execution: 'browser', icon: Sparkles,
  component: () => import('../tools/zodiac-lookup/ZodiacLookup.vue'),
}, {
  id: 'parcel-tracking', name: '快递查询',
  description: '按运单号识别快递公司，在工具箱内查看中通、顺丰、圆通的官网物流。',
  category: 'life', tags: ['快递', '物流', '运单号', '顺丰', '中通', '圆通', '韵达', '京东', '极兔', 'EMS', 'DHL'],
  route: '/tools/parcel-tracking', execution: 'browser', icon: Truck,
  component: () => import('../tools/parcel-tracking/ParcelTracking.vue'),
}, {
  id: 'answer-book', name: '答案之书',
  description: '默想或写下一个问题，翻开一页，随机获得一句答案。',
  category: 'life', tags: ['答案', '随机', '翻页', '娱乐'],
  route: '/tools/answer-book', execution: 'browser', icon: BookOpen,
  component: () => import('../tools/answer-book/AnswerBook.vue'),
}, {
  id: 'meal-picker', name: '今天吃什么',
  description: '按类型和口味筛选后随机选餐，支持自定义名单、临时排除和跳过上次结果。',
  category: 'life', tags: ['美食', '吃饭', '菜单', '午餐', '晚餐', '抽签', '随机'],
  route: '/tools/meal-picker', execution: 'browser', icon: Soup,
  component: () => import('../tools/meal-picker/MealPicker.vue'),
}]
