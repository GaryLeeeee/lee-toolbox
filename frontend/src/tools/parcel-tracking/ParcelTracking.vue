<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertCircle, ArrowUpRight, Search } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import CopyTextButton from '../../shared/components/CopyTextButton.vue'
import { carrierGroups, carriers, detectCarrier } from './carriers'

const carrierCode = ref('')
const trackingNumber = ref('')
const error = ref('')
const result = ref<{ name: string; officialUrl: string; inlineUrl?: string; id: number }>()
let queryId = 0
const validTrackingNumber = computed(() => {
  const number = trackingNumber.value.trim()
  return /^[a-z0-9]{6,32}$/i.test(number) ? number : ''
})
const destination = computed(() => carrierCode.value
  ? carriers.find(item => item.code === carrierCode.value)
  : detectCarrier(validTrackingNumber.value))

watch([carrierCode, trackingNumber], () => {
  error.value = ''
  result.value = undefined
})

function query() {
  const number = validTrackingNumber.value
  if (!number) {
    error.value = '请输入 6 至 32 位数字或英文字母组成的运单号。'
    return
  }
  const carrier = destination.value
  if (!carrier) return

  result.value = {
    name: carrier.name,
    officialUrl: carrier.officialUrl,
    inlineUrl: carrier.inlineTrackingUrl?.(number),
    id: ++queryId,
  }
}

function clear() {
  carrierCode.value = ''
  trackingNumber.value = ''
  error.value = ''
  result.value = undefined
}
</script>

<template>
  <BrowserToolPage tool-id="parcel-tracking">
    <form class="panel browser-tool-panel" aria-label="查询运单" @submit.prevent="query">
      <div class="parcel-fields">
        <label class="browser-field" for="parcel-number">
          运单号
          <input id="parcel-number" v-model="trackingNumber" class="browser-control" type="text"
            :aria-invalid="Boolean(error)" :aria-describedby="error ? 'parcel-number-error' : undefined"
            placeholder="粘贴快递面单上的运单号" maxlength="64" autocomplete="off" spellcheck="false" autocapitalize="characters" />
        </label>
        <label class="browser-field" for="parcel-carrier">
          快递公司
          <select id="parcel-carrier" v-model="carrierCode" class="browser-control">
            <option value="">自动识别</option>
            <optgroup v-for="group in carrierGroups" :key="group.label" :label="group.label">
              <option v-for="item in group.options" :key="item.code" :value="item.code">{{ item.name }}</option>
            </optgroup>
          </select>
        </label>
      </div>
      <div v-if="error" id="parcel-number-error" class="banner error" role="alert">
        <AlertCircle :size="17" aria-hidden="true" /><span>{{ error }}</span>
      </div>
      <p v-if="validTrackingNumber && !carrierCode" class="parcel-detection" role="status">
        {{ destination ? `可能是${destination.name}，可手动改选。` : '暂无法确定快递公司，请手动选择。' }}
      </p>
      <div class="browser-actions">
        <button type="submit" class="button button-primary" :disabled="Boolean(validTrackingNumber) && !destination">
          <Search :size="16" aria-hidden="true" />查询物流
        </button>
        <CopyTextButton :text="validTrackingNumber">复制运单号</CopyTextButton>
        <button class="button button-ghost" type="button" :disabled="!carrierCode && !trackingNumber && !error" @click="clear">清空</button>
      </div>
    </form>
    <section v-if="result" class="panel browser-tool-panel parcel-result" aria-labelledby="parcel-result-title">
      <div class="browser-panel-heading">
        <h2 id="parcel-result-title">{{ result.name }}官网查件</h2>
        <a :href="result.inlineUrl ?? result.officialUrl" target="_blank" rel="noopener noreferrer"
          class="button button-light button-small">
          在官网打开<ArrowUpRight :size="14" aria-hidden="true" />
        </a>
      </div>
      <template v-if="result.inlineUrl">
        <p class="browser-hint">已带入运单号。如官网要求验证，可在下方继续。</p>
        <iframe :key="result.id" class="parcel-frame" :src="result.inlineUrl" :title="`${result.name}运单详情`"
          sandbox="allow-forms allow-scripts allow-same-origin" referrerpolicy="no-referrer" />
      </template>
      <p v-else class="browser-hint" role="status">该快递暂不支持页内直接查件。可复制运单号，到官网查询。</p>
    </section>
  </BrowserToolPage>
</template>

<style scoped>
.parcel-fields { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
.parcel-detection { color: var(--text); font-size: 13px; }
.parcel-result { margin-top: 18px; }
.parcel-frame { display: block; width: 100%; height: clamp(480px, 72vh, 840px); border: 1px solid var(--line); border-radius: 8px; background: #fff; }
@media (max-width: 540px) {
  .parcel-fields { grid-template-columns: minmax(0, 1fr); }
}
</style>
