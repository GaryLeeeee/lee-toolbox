<script setup lang="ts">
import { ref, watch } from 'vue'
import { AlertCircle } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import CopyTextButton from '../../shared/components/CopyTextButton.vue'

const source = ref('')
const mode = ref<'url' | 'form'>('url')
const output = ref('')
const error = ref('')

watch([source, mode], () => {
  output.value = ''
  error.value = ''
})

function encode(value: string) {
  if (mode.value === 'url') return encodeURIComponent(value)
  return new URLSearchParams({ value }).toString().slice('value='.length)
}

function decode(value: string) {
  return decodeURIComponent(mode.value === 'form' ? value.replace(/\+/g, ' ') : value)
}

function convert(direction: 'encode' | 'decode') {
  output.value = ''
  error.value = ''
  try {
    output.value = direction === 'encode' ? encode(source.value) : decode(source.value)
  } catch {
    error.value = direction === 'encode'
      ? '编码失败，请检查输入的 Unicode 字符是否完整。'
      : '解码失败，请检查百分号编码和 UTF-8 字节是否完整。'
  }
}
</script>

<template>
  <BrowserToolPage tool-id="url-codec">
    <section class="panel browser-tool-panel" aria-label="URL 转换">
      <div class="browser-panel-heading">
        <label class="browser-inline-field url-codec-mode" for="url-codec-mode">
          转换方式
          <select id="url-codec-mode" class="browser-control" v-model="mode">
            <option value="url">URL 参数值（空格用 %20）</option>
            <option value="form">表单参数值（空格用 +）</option>
          </select>
        </label>
        <RouterLink class="text-link" :to="{ name: 'base64-convert' }">Base64 互转</RouterLink>
      </div>
      <div class="browser-tool-grid">
        <label class="browser-field" for="url-codec-source">
          输入
          <textarea id="url-codec-source" v-model="source" class="browser-editor" spellcheck="false"
            placeholder="粘贴文本或百分号编码，例如 %E5%8E%A6%E9%97%A8%E5%B8%82" :aria-invalid="!!error"
            :aria-describedby="error ? 'url-codec-error' : undefined" />
        </label>
        <label class="browser-field" for="url-codec-result">
          转换结果
          <textarea id="url-codec-result" :value="output" class="browser-editor" readonly spellcheck="false"
            placeholder="编码或解码后的结果" />
        </label>
      </div>
      <div v-if="error" id="url-codec-error" class="banner error" role="alert">
        <AlertCircle :size="17" aria-hidden="true" /><span>{{ error }}</span>
      </div>
      <div class="browser-actions">
        <button type="button" class="button button-primary" :disabled="!source" @click="convert('encode')">URL 编码</button>
        <button type="button" class="button button-light" :disabled="!source" @click="convert('decode')">URL 解码</button>
        <CopyTextButton :text="output">复制结果</CopyTextButton>
        <button type="button" class="button button-ghost" :disabled="!source" @click="source = ''">清空</button>
      </div>
    </section>
  </BrowserToolPage>
</template>

<style scoped>
.url-codec-mode { flex-wrap: wrap; }
</style>
