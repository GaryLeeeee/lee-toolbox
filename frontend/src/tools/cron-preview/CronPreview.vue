<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { AlertCircle } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import CopyTextButton from '../../shared/components/CopyTextButton.vue'
import { cronDialects, defaultCronTimezone, describeCronFields, previewCron, runCount, type CronDialect } from './cron'

const dialect = ref<CronDialect>('linux')
const expression = ref<string>(cronDialects.linux.example)
const timezone = ref(defaultCronTimezone)
const error = ref('')
const preview = shallowRef<ReturnType<typeof previewCron>>()
const fields = computed(() => describeCronFields(expression.value, dialect.value))
const formattedRuns = computed(() => {
  const current = preview.value
  return current ? current.dates.map(date => current.format.format(date)) : []
})
const dayRules: Record<CronDialect, string> = {
  linux: '「日」和「星期」都用普通值限制时，满足任一即可。',
  go: '「日」和「星期」都有限制时，满足任一即可。支持 @every 1h30m，按间隔从计算基准往后推算。',
  spring: '「日」和「星期」都有限制时，需要同时满足。? 可在这两位代替 *。',
  quartz: '「日」和「星期」中须有一位用 ? 表示不指定。',
}
const timezones = Array.from(new Set([
  defaultCronTimezone, 'UTC', Intl.DateTimeFormat().resolvedOptions().timeZone,
  ...Intl.supportedValuesOf?.('timeZone') ?? [],
]))

const promptEnding = '第一行只输出 Cron 表达式。随后解释每一位的含义、时区如何配置，并给出接下来 5 次触发时间。需求无法用一条表达式表示时，请说明原因。'
const generalPrompt = computed(() => [
  `请为 ${cronDialects[dialect.value].name} 生成 Cron 表达式。`,
  ...(dialect.value === 'go' ? ['Go 语法：[填写默认 5 位，或启用 WithSeconds() 的 6 位]'] : []),
  `时区：${timezone.value.trim() || defaultCronTimezone}`,
  '执行需求：[填写日期、时间、重复周期和排除条件]',
  promptEnding,
].join('\n'))
const examplePrompt = [
  '请为 Java Quartz CronTrigger 生成 Cron 表达式。',
  '时区：Asia/Shanghai',
  '执行需求：每月最后一个工作日的 18:00 执行，工作日按周一至周五计算。',
  '计算基准：2026-12-01 00:00:00（Asia/Shanghai）。',
  promptEnding,
].join('\n')

watch([expression, dialect, timezone], () => {
  preview.value = undefined
  error.value = ''
})

function calculate() {
  preview.value = undefined
  error.value = ''
  try {
    preview.value = previewCron(expression.value, dialect.value, timezone.value, new Date(Date.now()))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    error.value = message.startsWith('CronPattern:')
      ? `表达式有误，请对照字段说明检查。${message.slice('CronPattern:'.length)}`
      : message || '无法计算触发时间。'
  }
}

calculate()
</script>

<template>
  <BrowserToolPage tool-id="cron-preview">
    <div class="cron-layout">
      <div class="browser-tool-grid">
        <form class="panel browser-tool-panel" aria-label="Cron 时间预览" @submit.prevent="calculate">
          <label class="browser-field" for="cron-dialect">
            调度器
            <select id="cron-dialect" v-model="dialect" class="browser-control">
              <option v-for="(config, id) in cronDialects" :key="id" :value="id">{{ config.name }}</option>
            </select>
          </label>
          <div class="browser-field">
            <label for="cron-expression">Cron 表达式</label>
            <input id="cron-expression" v-model="expression" class="browser-control cron-expression"
              type="text" :placeholder="cronDialects[dialect].example" maxlength="256"
              autocomplete="off" spellcheck="false" autocapitalize="off"
              :aria-describedby="dialect === 'go' ? 'cron-go-help' : undefined" />
            <p v-if="dialect === 'go'" id="cron-go-help" class="browser-hint">自动识别 5 位或 6 位。6 位从秒开始，对应 WithSeconds()。</p>
          </div>
          <label class="browser-field" for="cron-timezone">
            时区
            <input id="cron-timezone" v-model="timezone" class="browser-control" type="text"
              list="cron-timezones" maxlength="80" autocomplete="off" spellcheck="false" autocapitalize="off" />
            <datalist id="cron-timezones"><option v-for="zone in timezones" :key="zone" :value="zone" /></datalist>
          </label>
          <div class="browser-actions">
            <button type="submit" class="button button-primary">预览时间</button>
            <button type="button" class="button button-light" @click="expression = cronDialects[dialect].example">填入示例</button>
          </div>
          <div v-if="error" class="banner error browser-error-message" role="alert">
            <AlertCircle :size="17" aria-hidden="true" /><span>{{ error }}</span>
          </div>
        </form>
        <section class="panel browser-tool-panel" aria-labelledby="cron-results-title">
          <div class="browser-panel-heading">
            <h2 id="cron-results-title">接下来 {{ runCount }} 次触发</h2>
            <CopyTextButton v-if="formattedRuns.length" :text="formattedRuns.join('\n')">复制时间</CopyTextButton>
          </div>
          <template v-if="preview">
            <p class="browser-hint">
              {{ preview.zone }} · 从 <time :datetime="preview.from.toISOString()">{{ preview.format.format(preview.from) }}</time> 起
            </p>
            <ol v-if="formattedRuns.length" class="cron-runs" aria-label="预计触发时间">
              <li v-for="(date, index) in preview.dates" :key="date.getTime()">
                <time :datetime="date.toISOString()">{{ formattedRuns[index] }}</time>
              </li>
            </ol>
            <p v-else class="browser-hint" role="status">没有匹配的未来触发时间，请检查日期和年份。</p>
          </template>
          <p v-else class="browser-hint">点击「预览时间」计算。</p>
        </section>
      </div>

      <section class="panel browser-tool-panel" aria-labelledby="cron-fields-title">
        <h2 id="cron-fields-title">字段说明</h2>
        <div class="cron-table">
          <table>
            <thead>
              <tr><th scope="col">位置</th><th scope="col">字段</th><th scope="col">当前值</th><th scope="col">允许值与含义</th></tr>
            </thead>
            <tbody>
              <tr v-for="(field, index) in fields" :key="field.name">
                <td>{{ index + 1 }}</td><th scope="row">{{ field.name }}</th><td><code>{{ field.value || '—' }}</code></td>
                <td>{{ field.range }}。{{ field.description }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="browser-hint"><code>*</code> 任意值，<code>,</code> 列表，<code>-</code> 范围，<code>/</code> 步长。{{ dayRules[dialect] }}</p>
        <p v-if="dialect === 'spring' || dialect === 'quartz'" class="browser-hint">
          <code>L</code> 表示最后，<code>W</code> 表示最近的周一至周五，<code>#</code> 表示每月第几次出现的指定星期。
        </p>
      </section>

      <details class="panel cron-ai">
        <summary>用 AI 生成 Cron 表达式</summary>
        <div class="cron-prompts">
          <section v-for="prompt in [{ title: '通用提示词', text: generalPrompt }, { title: '示例提示词', text: examplePrompt }]" :key="prompt.title">
            <div class="browser-panel-heading">
              <h3>{{ prompt.title }}</h3>
              <CopyTextButton :text="prompt.text">复制{{ prompt.title }}</CopyTextButton>
            </div>
            <pre>{{ prompt.text }}</pre>
          </section>
          <p class="browser-hint">把 AI 生成的表达式粘贴到上方，核对时区和触发时间。</p>
        </div>
      </details>
    </div>
  </BrowserToolPage>
</template>

<style scoped>
.cron-layout { display: grid; gap: 18px; }
.cron-expression, .cron-runs time, code { font-family: var(--editor-font); }
.cron-runs { margin: 0; padding-left: 28px; line-height: 1.95; font-variant-numeric: tabular-nums; }
.cron-runs li { padding-left: 4px; }
.cron-table { overflow-x: auto; }
.cron-table table { width: 100%; min-width: 490px; border-collapse: collapse; text-align: left; }
.cron-table th, .cron-table td { padding: 8px 12px; border-bottom: 1px solid var(--line); }
.cron-table thead { background: #f6f8f6; }
.cron-table th { font-weight: 600; }
.cron-table code { overflow-wrap: anywhere; }
.cron-ai summary { padding: 17px 24px; cursor: pointer; color: var(--text); font-weight: 600; }
.cron-prompts { display: grid; gap: 16px; padding: 0 24px 24px; }
.cron-prompts pre { margin: 10px 0 0; padding: 13px; border-radius: 7px; background: #f6f8f6; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 540px) {
  .cron-ai summary { padding-inline: 17px; }
  .cron-prompts { padding-inline: 17px; }
}
</style>
