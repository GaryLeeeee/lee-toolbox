<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { AlertCircle } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import CopyTextButton from '../../shared/components/CopyTextButton.vue'
import { regexExamples } from './examples'
import type { RegexInput, RegexMatches, RegexReply, RegexRequest } from './regexEngine'

const example = {
  pattern: '(?P<method>GET|POST) (?P<path>\\S+) (?P<status>\\d{3})',
  text: '请求 GET /health 200\n请求 POST /api/tasks 201\nDELETE /api/tasks/1 204',
  replacement: '${status} ${method} ${path}',
}
const pattern = ref(example.pattern)
const patternField = ref<HTMLTextAreaElement | null>(null)
const source = ref(example.text)
const replaceEnabled = ref(false)
const replacement = ref(example.replacement)
const result = shallowRef<RegexMatches>()
const selected = ref(0)
const error = ref('')
const retry = ref(false)
const waiting = ref(false)
const matches = computed(() => result.value?.matches ?? [])

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
const bytes = computed(() => encoder.encode(source.value))
const read = (start: number, end?: number) => decoder.decode(bytes.value.subarray(start, end))

const highlight = computed(() => {
  let position = 0
  const spans = matches.value.map(([start, end]) => {
    const span = { before: read(position, start), value: read(start, end), start, end }
    position = end
    return span
  })
  return { spans, tail: read(position) }
})

const groups = computed(() => {
  const offsets = matches.value[selected.value]
  if (!offsets || !result.value) return []
  return result.value.names.map((name, index) => {
    const start = offsets[index * 2]
    const end = offsets[index * 2 + 1]
    return { index, name, start, end, value: start < 0 ? null : read(start, end) }
  })
})

let worker: Worker | undefined
let revision = 0
let debounce: number | undefined
let deadline: number | undefined

function stopWithError(message: string) {
  window.clearTimeout(debounce)
  window.clearTimeout(deadline)
  worker?.terminate()
  worker = undefined
  waiting.value = false
  error.value = message
  retry.value = true
}

function connect() {
  const connection = new Worker(new URL('./regexWorker.ts', import.meta.url), { type: 'module' })
  connection.onmessage = ({ data }: MessageEvent<RegexReply>) => {
    if (connection !== worker || data.id !== revision) return
    window.clearTimeout(deadline)
    waiting.value = false
    if ('engineError' in data) {
      stopWithError(data.engineError)
    } else if ('error' in data.result) {
      error.value = data.result.error
    } else {
      result.value = data.result
    }
  }
  connection.onerror = () => {
    if (connection === worker) stopWithError('无法启动 Go 正则引擎，请重试。')
  }
  return connection
}

function schedule() {
  const id = ++revision
  window.clearTimeout(debounce)
  window.clearTimeout(deadline)
  result.value = undefined
  selected.value = 0
  error.value = ''
  retry.value = false
  waiting.value = true
  debounce = window.setTimeout(() => {
    try {
      worker ??= connect()
      const request: RegexRequest = {
        id,
        input: {
          pattern: pattern.value,
          text: source.value,
          replacement: replaceEnabled.value ? replacement.value : undefined,
        },
      }
      worker.postMessage(request)
      deadline = window.setTimeout(() => {
        stopWithError('Go 正则引擎响应超时，请重试或缩小测试文本。')
      }, 20_000)
    } catch {
      stopWithError('无法启动 Go 正则引擎，请重试。')
    }
  }, 160)
}

function fillExample(input: RegexInput) {
  pattern.value = input.pattern
  source.value = input.text
  replacement.value = input.replacement ?? ''
}

function tryExample(input: RegexInput) {
  fillExample(input)
  replaceEnabled.value = input.replacement !== undefined
  patternField.value?.focus()
}

watch([pattern, source, replaceEnabled, replacement], schedule, { immediate: true })
onBeforeUnmount(() => {
  window.clearTimeout(debounce)
  window.clearTimeout(deadline)
  worker?.terminate()
})
</script>

<template>
  <BrowserToolPage tool-id="regex-tester">
    <div class="regex-layout">
      <div class="browser-tool-grid">
        <section class="panel browser-tool-panel" aria-label="正则输入">
          <div class="browser-field">
            <label for="regex-pattern">正则表达式</label>
            <textarea id="regex-pattern" ref="patternField" v-model="pattern" class="browser-control regex-code" rows="2"
              autocomplete="off" spellcheck="false" autocapitalize="off"
              aria-describedby="regex-syntax-hint regex-preview-hint" />
            <p id="regex-syntax-hint" class="browser-hint">
              引擎为 Go <code>regexp</code>（RE2 语法），直接输入表达式。<code>(?i)</code> 忽略大小写，<code>(?m)</code> 按行匹配行首行尾。
              <a class="regex-link" href="https://pkg.go.dev/regexp/syntax" target="_blank" rel="noopener noreferrer">Go 语法</a>
            </p>
            <p id="regex-preview-hint" class="browser-hint">
              自定义正则的匹配和替换结果仅供调试参考。用于生产前，请在项目使用的 Go 版本和实际业务场景中验证。
            </p>
          </div>
          <label class="browser-field" for="regex-source">
            测试文本
            <textarea id="regex-source" v-model="source" class="browser-editor" rows="7" spellcheck="false" autocapitalize="off" />
          </label>
          <label class="regex-toggle">
            <input v-model="replaceEnabled" type="checkbox" />
            预览替换
          </label>
          <div v-if="replaceEnabled" class="browser-field">
            <label for="regex-replacement">替换模板</label>
            <textarea id="regex-replacement" v-model="replacement" class="browser-control regex-code" rows="2"
              spellcheck="false" autocapitalize="off" aria-describedby="regex-replacement-hint" />
            <p id="regex-replacement-hint" class="browser-hint">
              <code>${1}</code> 引用第 1 组，<code>${name}</code> 引用命名组，<code>$$</code> 输出美元符号。留空会删除匹配内容。
            </p>
          </div>
          <div class="browser-actions">
            <button type="button" class="button button-light" @click="fillExample(example)">填入示例</button>
            <button v-if="retry" type="button" class="button button-light" @click="schedule">重试</button>
          </div>
        </section>

        <section class="panel browser-tool-panel" aria-labelledby="regex-result-title">
          <div class="browser-panel-heading"><h2 id="regex-result-title">匹配结果</h2></div>
          <p v-if="waiting" class="browser-hint" role="status">正在匹配…</p>
          <div v-else-if="error" class="banner error regex-error" role="alert">
            <AlertCircle :size="17" aria-hidden="true" /><span>{{ error }}</span>
          </div>
          <template v-else-if="result">
            <p class="browser-hint" role="status">
              {{ result.truncated ? '已显示前 100 项匹配' : `匹配 ${matches.length} 项` }}。位置以 UTF-8 字节计，结束位置不包含在内。
            </p>
            <template v-if="matches.length">
              <pre class="regex-highlight" aria-label="匹配高亮"><template v-for="(span, index) in highlight.spans" :key="index">{{ span.before }}<mark
                :class="{ 'regex-zero': span.start === span.end }" :aria-label="span.start === span.end ? '零宽匹配' : undefined"
                :title="`字节 [${span.start}, ${span.end})`">{{ span.value }}</mark></template>{{ highlight.tail }}</pre>
              <label class="browser-field" for="regex-match">
                查看匹配与捕获组
                <select id="regex-match" v-model.number="selected" class="browser-control">
                  <option v-for="(match, index) in matches" :key="index" :value="index">
                    第 {{ index + 1 }} 项 · 字节 [{{ match[0] }}, {{ match[1] }})
                  </option>
                </select>
              </label>
              <dl class="regex-groups">
                <div v-for="group in groups" :key="group.index">
                  <dt><code>${{ group.index }}</code>{{ group.name ? ` · ${group.name}` : group.index === 0 ? ' · 整个匹配' : '' }}</dt>
                  <dd v-if="group.value === null" class="browser-hint">未参与匹配</dd>
                  <dd v-else>
                    <code v-if="group.value">{{ group.value }}</code><span v-else class="browser-hint">空字符串</span>
                    <span class="browser-hint">[{{ group.start }}, {{ group.end }})</span>
                  </dd>
                </div>
              </dl>
            </template>
            <div v-if="replaceEnabled" class="regex-replace-result">
              <div class="browser-panel-heading">
                <h3>替换结果</h3>
                <CopyTextButton v-if="result.replacement !== undefined" :text="result.replacement">复制替换结果</CopyTextButton>
              </div>
              <p v-if="result.replacementError" class="browser-hint" role="status">{{ result.replacementError }}</p>
              <pre v-else-if="result.replacement" class="regex-highlight">{{ result.replacement }}</pre>
              <p v-else class="browser-hint">替换结果为空。</p>
            </div>
          </template>
        </section>
      </div>

      <details class="panel regex-help">
        <summary>不同引擎与场景的区别</summary>
        <div class="regex-help-body">
          <dl class="regex-engines">
            <div>
              <dt>Go <code>regexp</code>（本工具）</dt>
              <dd>例如 <code>(?P&lt;name&gt;...)</code>。环视和反向引用会报语法错误，<code>&#92;d</code>、<code>&#92;w</code> 匹配 ASCII 字符，汉字可写 <code>&#92;p{Han}</code>。</dd>
            </div>
            <div>
              <dt>JavaScript / Java</dt>
              <dd>命名组可写 <code>(?&lt;name&gt;...)</code>，支持环视。JavaScript 的命名组替换写成 <code>$&lt;name&gt;</code>，Java 则写 <code>${name}</code>。</dd>
            </div>
            <div>
              <dt>Python <code>re</code></dt>
              <dd>命名组可写 <code>(?P&lt;name&gt;...)</code>。Python 字符串上的 <code>&#92;d</code> 默认包含 Unicode 数字，命名组替换写 <code>&#92;g&lt;name&gt;</code>。</dd>
            </div>
            <div>
              <dt>GNU <code>grep</code></dt>
              <dd>默认用 BRE，<code>-E</code> 用 ERE，<code>-P</code> 用 PCRE。语法取决于命令选项和系统安装的版本。</dd>
            </div>
          </dl>
          <p>工具默认查找所有非重叠匹配。Go 中若要验证整段输入，可把表达式写成 <code>&#92;A(?:表达式)&#92;z</code>。</p>
          <p>同一个 <code>&#92;d+</code> 放进 Go 源码，原始字符串写 <code>&#96;&#92;d+&#96;</code>，双引号字符串写 <code>"&#92;&#92;d+"</code>。</p>
        </div>
      </details>

      <section class="panel browser-tool-panel" aria-labelledby="regex-examples-title">
        <h2 id="regex-examples-title">常见示例</h2>
        <ul class="regex-examples">
          <li v-for="item in regexExamples" :key="item.title">
            <div class="browser-panel-heading">
              <h3>{{ item.title }}</h3>
              <button type="button" class="button button-light button-small"
                :aria-label="`试用${item.title}`" @click="tryExample(item)">试用</button>
            </div>
            <p class="browser-hint">{{ item.description }}</p>
            <code class="regex-example-pattern">{{ item.pattern }}</code>
          </li>
        </ul>
        <p class="browser-hint">示例用于演示 Go 正则写法。用于生产校验或脱敏前，请用项目的 Go 版本验证应匹配和不应匹配的样本。</p>
      </section>
    </div>
  </BrowserToolPage>
</template>

<style scoped>
.regex-layout { display: grid; gap: 18px; }
.regex-code, .regex-highlight, code { font-family: var(--editor-font); }
.regex-code { line-height: 1.65; resize: vertical; }
.regex-link { color: var(--green); text-decoration: underline; text-underline-offset: 2px; }
.regex-toggle { display: flex; gap: 8px; align-items: center; font-size: 14px; }
.regex-toggle input { accent-color: var(--green); }
.regex-highlight {
  min-width: 0; max-height: 320px; margin: 0; padding: 13px; overflow: auto;
  background: #f6f8f6; border: 1px solid var(--line); border-radius: 7px;
  font-size: 13px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere;
}
.regex-highlight mark { background: #d1eedc; color: #194b38; border-radius: 2px; }
.regex-highlight .regex-zero { border-left: 2px solid var(--green); }
.regex-error { white-space: pre-line; overflow-wrap: anywhere; }
.regex-groups, .regex-engines { display: grid; gap: 9px; margin: 0; }
.regex-groups > div { display: grid; gap: 4px; padding-bottom: 8px; border-bottom: 1px solid var(--line); }
.regex-groups dd { display: flex; justify-content: space-between; gap: 10px; margin: 0; }
.regex-groups dd code { white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; }
.regex-replace-result { display: grid; gap: 9px; }
.regex-help summary { padding: 17px 24px; cursor: pointer; color: var(--text); font-weight: 600; }
.regex-help-body { display: grid; gap: 12px; padding: 0 24px 24px; font-size: 13px; line-height: 1.65; }
.regex-engines dt { font-weight: 600; }
.regex-engines dd { margin: 0; }
.regex-examples {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 10px; margin: 0; padding: 0; list-style: none;
}
.regex-examples li {
  display: grid; align-content: start; gap: 6px; min-width: 0;
  padding: 12px; border: 1px solid var(--line); border-radius: 7px;
}
.regex-example-pattern {
  display: block; padding: 7px 8px; border-radius: 4px; background: #f6f8f6;
  font-size: 12px; overflow-wrap: anywhere;
}
@media (max-width: 540px) {
  .regex-help summary, .regex-help-body { padding-inline: 17px; }
}
</style>
