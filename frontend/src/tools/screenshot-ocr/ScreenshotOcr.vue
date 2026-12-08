<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { AlertCircle, ImagePlus, ScanText } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import CopyTextButton from '../../shared/components/CopyTextButton.vue'
import { languages, recognizeScreenshot, type OcrLanguage, type OcrProgress } from './ocr'

const fileInput = ref<HTMLInputElement>()
const source = shallowRef<{ file: File; url: string }>()
const imageReady = ref(false)
const language = ref<OcrLanguage>('simplified')
const progress = ref<OcrProgress>()
const dragging = ref(false)
const complete = ref(false)
const text = ref('')
const error = ref('')
let recognition: AbortController | undefined

function cancelRecognition() {
  recognition?.abort()
  recognition = undefined
  progress.value = undefined
}

function clearImage() {
  cancelRecognition()
  if (source.value) URL.revokeObjectURL(source.value.url)
  source.value = undefined
  imageReady.value = false
  complete.value = false
  text.value = ''
  error.value = ''
}

function loadImage(file: File) {
  const supported = /^image\/(png|jpeg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name)
  if (!file.size || !supported) {
    error.value = '请选择有效的 PNG、JPG 或 WebP 图片。'
    return
  }
  clearImage()
  source.value = { file, url: URL.createObjectURL(file) }
}

function loadFiles(files?: FileList | null) {
  if (!files?.length) return
  if (files.length > 1) {
    error.value = '请一次选择一张图片。'
    return
  }
  loadImage(files[0])
}

function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  loadFiles(input.files)
  input.value = ''
}

function dropImage(event: DragEvent) {
  dragging.value = false
  loadFiles(event.dataTransfer?.files)
}

function leaveDropZone(event: DragEvent) {
  const zone = event.currentTarget as HTMLElement
  if (!(event.relatedTarget instanceof Node && zone.contains(event.relatedTarget))) dragging.value = false
}

function pasteImage(event: ClipboardEvent) {
  const clipboard = event.clipboardData
  if (!clipboard) return
  const file = Array.from(clipboard.files).find(item => item.type.startsWith('image/'))
    ?? Array.from(clipboard.items).find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
  if (!file) return
  event.preventDefault()
  loadImage(file)
}

function updatePreview(event: Event, ready: boolean) {
  const image = event.currentTarget as HTMLImageElement
  if (image.getAttribute('src') !== source.value?.url) return
  imageReady.value = ready
  if (!ready) error.value = '图片无法打开，请重新选择。'
}

async function recognize() {
  if (!source.value || !imageReady.value || recognition) return
  const task = new AbortController()
  recognition = task
  complete.value = false
  text.value = ''
  error.value = ''
  progress.value = { label: '正在启动识别引擎' }

  try {
    const result = await recognizeScreenshot(source.value.file, language.value, task.signal, update => {
      if (recognition === task) progress.value = update
    })
    if (recognition === task) {
      text.value = result
      complete.value = true
    }
  } catch (cause) {
    if (recognition === task) {
      error.value = cause instanceof Error ? cause.message : '识别失败，请重试。'
    }
  } finally {
    if (recognition === task) {
      recognition = undefined
      progress.value = undefined
    }
  }
}

onMounted(() => window.addEventListener('paste', pasteImage))
onBeforeUnmount(() => {
  window.removeEventListener('paste', pasteImage)
  clearImage()
})
</script>

<template>
  <BrowserToolPage tool-id="screenshot-ocr">
    <div class="browser-tool-grid">
      <section class="panel browser-tool-panel ocr-panel" aria-labelledby="ocr-source-title">
        <div class="browser-panel-heading">
          <h2 id="ocr-source-title">原图</h2>
          <div v-if="source" class="browser-actions">
            <button type="button" class="button button-light button-small" @click="fileInput?.click()">更换图片</button>
            <button type="button" class="button button-light button-small" @click="clearImage">移除</button>
          </div>
        </div>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          aria-label="选择图片" hidden @change="selectFile" />
        <div class="ocr-source" :class="{ 'is-dragging': dragging, 'has-image': source }"
          @dragover.prevent="dragging = true" @dragleave="leaveDropZone" @drop.prevent="dropImage">
          <img v-if="source" :key="source.url" :src="source.url" alt="待识别的图片"
            @load="updatePreview($event, true)" @error="updatePreview($event, false)" />
          <div v-else class="ocr-source-empty">
            <span class="ocr-source-icon"><ImagePlus :size="26" :stroke-width="1.6" aria-hidden="true" /></span>
            <p>粘贴或拖入一张截图</p>
            <span class="browser-hint"><kbd>Ctrl</kbd> 或 <kbd>⌘</kbd> + <kbd>V</kbd></span>
            <button type="button" class="button button-light" @click="fileInput?.click()">选择图片</button>
          </div>
        </div>
        <p v-if="source" class="browser-hint ocr-filename" :title="source.file.name">{{ source.file.name }}</p>
        <p v-else class="browser-hint">支持 PNG、JPG 和 WebP，图片在当前浏览器处理。</p>

        <div class="browser-actions ocr-actions">
          <label class="browser-inline-field" for="ocr-language">
            识别语言
            <select id="ocr-language" v-model="language" class="browser-control" :disabled="!!progress">
              <option v-for="(option, id) in languages" :key="id" :value="id">{{ option.label }}</option>
            </select>
          </label>
          <button type="button" class="button button-primary" :disabled="!imageReady || !!progress" @click="recognize">
            <ScanText :size="16" aria-hidden="true" />{{ complete ? '重新识别' : '识别文字' }}
          </button>
          <button v-if="progress" type="button" class="button button-light" @click="cancelRecognition">取消识别</button>
        </div>
        <div v-if="error" class="banner error" role="alert">
          <AlertCircle :size="17" aria-hidden="true" /><span>{{ error }}</span>
        </div>
      </section>

      <section class="panel browser-tool-panel ocr-panel" aria-labelledby="ocr-result-title">
        <div class="browser-panel-heading">
          <h2 id="ocr-result-title">识别结果</h2>
          <CopyTextButton :text="text">复制文字</CopyTextButton>
        </div>
        <textarea v-model="text" class="browser-editor ocr-result" :readonly="!complete" spellcheck="false"
          aria-labelledby="ocr-result-title" placeholder="识别出的文字会显示在这里" />
        <div class="ocr-status" role="status">
          <template v-if="progress">
            <span>{{ progress.label }}</span>
            <progress class="ocr-progress" max="100" :value="progress.percent" aria-label="识别进度" />
          </template>
          <span v-else-if="complete">{{ text ? '识别完成，可直接编辑或复制文字。' : '结果为空。可换一张文字更清晰的图片重试。' }}</span>
        </div>
      </section>
    </div>
  </BrowserToolPage>
</template>

<style scoped>
.ocr-panel h2 { font-size: 16px; }
.ocr-panel > .browser-panel-heading { min-height: 34px; }
.ocr-source {
  display: grid;
  place-items: center;
  min-height: 280px;
  border: 1px dashed #bdcfc2;
  border-radius: 8px;
  background: #f5f8f5;
}
.ocr-source.has-image { border-style: solid; }
.ocr-source.is-dragging { border-color: var(--green); background: var(--green-light); }
.ocr-source img {
  width: 100%;
  height: 280px;
  padding: 12px;
  object-fit: contain;
}
.ocr-source-empty { display: grid; justify-items: center; gap: 9px; padding: 20px; text-align: center; }
.ocr-source-empty p { color: var(--green-dark); font-weight: 550; }
.ocr-source-empty kbd { font: inherit; }
.ocr-source-empty .button { margin-top: 4px; }
.ocr-source-icon {
  display: grid;
  place-items: center;
  width: 49px;
  height: 49px;
  border-radius: 11px;
  background: var(--green-light);
  color: var(--green);
}
.ocr-filename { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ocr-actions { gap: 10px 12px; }
.ocr-actions label { flex-wrap: wrap; }
.ocr-result { min-height: 280px; font-family: inherit; font-size: 14px; }
.ocr-status { display: grid; gap: 6px; color: #607264; font-size: 12px; line-height: 1.65; }
.ocr-status:empty { display: none; }
.ocr-progress { width: 100%; height: 7px; accent-color: var(--green); }
@media (max-width: 540px) {
  .ocr-source, .ocr-result { min-height: 220px; }
  .ocr-source img { height: 220px; }
  .ocr-result { font-size: 16px; }
}
</style>
