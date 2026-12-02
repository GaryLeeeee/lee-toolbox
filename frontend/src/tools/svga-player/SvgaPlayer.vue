<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { AlertCircle, Clapperboard, FileUp, Link, LoaderCircle, Pause, Play, RotateCcw, X } from 'lucide-vue-next'
import { Player } from 'svgaplayerweb'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import { bytes } from '../../shared/format'
import { fetchSvga, LOAD_TIMEOUT_MS, parseSvga, svgaUrl, validateSvgaFile } from './svga'

interface AnimationInfo { name: string; size: number; width: number; height: number; fps: number; frames: number }
const url = ref('')
const stage = ref<HTMLDivElement>()
const info = ref<AnimationInfo | null>(null)
const loading = ref(false)
const playing = ref(false)
const error = ref('')
const loop = ref(true)
const frame = ref(0)
const background = ref('checker')
const dragging = ref(false)
let player: Player | null = null
let controller: AbortController | null = null
let request = 0
let observer: ResizeObserver | undefined
const backgrounds = [{ id: 'checker', name: '透明' }, { id: 'light', name: '浅色' }, { id: 'dark', name: '深色' }]
const totalTime = computed(() => info.value ? (info.value.frames / info.value.fps).toFixed(2) : '0.00')
const currentTime = computed(() => info.value ? (frame.value / info.value.fps).toFixed(2) : '0.00')

function releasePlayer() {
  player?.stopAnimation(true)
  player = null
  stage.value?.replaceChildren()
  info.value = null
  playing.value = false
  frame.value = 0
}

function clear() {
  request++
  controller?.abort()
  controller = null
  loading.value = false
  error.value = ''
  releasePlayer()
}

async function load(source: URL | File) {
  clear()
  const id = request
  const active = new AbortController()
  controller = active
  loading.value = true
  const timer = window.setTimeout(() => active.abort(new Error('加载超时，请重试或选择本地文件。')), LOAD_TIMEOUT_MS)
  try {
    const blob = source instanceof URL ? await fetchSvga(source, active.signal) : source
    const video = await parseSvga(blob, active.signal)
    if (id !== request) return
    let name = source instanceof URL ? source.pathname.split('/').pop() || '在线动画.svga' : source.name
    if (source instanceof URL) {
      try { name = decodeURIComponent(name) } catch { /* Keep invalid URL escapes as written. */ }
    }
    info.value = { name, size: blob.size, width: video.videoSize.width, height: video.videoSize.height, fps: video.FPS, frames: video.frames }
    await nextTick()
    if (id !== request || !stage.value) return
    player = new Player(stage.value)
    player.loops = loop.value ? 0 : 1
    player.clearsAfterStop = false
    player.setVideoItem(video)
    player.onFrame(value => { if (id === request) frame.value = value })
    player.onFinished(() => {
      if (id === request) {
        playing.value = false
        frame.value = video.frames - 1
      }
    })
    player.startAnimation()
    playing.value = true
  } catch (cause) {
    if (id !== request) return
    releasePlayer()
    error.value = cause instanceof Error ? cause.message : '加载失败，请确认文件有效后重试。'
  } finally {
    window.clearTimeout(timer)
    if (id === request) { loading.value = false; controller = null }
  }
}

function loadUrl() {
  try { void load(svgaUrl(url.value)) } catch (cause) {
    clear()
    error.value = cause instanceof Error ? cause.message : '请输入有效的文件地址。'
  }
}

function loadFiles(files: FileList | File[] | null) {
  if (!files?.length) return
  try {
    if (files.length !== 1) throw new Error('请每次选择一个 SVGA 文件。')
    validateSvgaFile(files[0]!)
    void load(files[0]!)
  } catch (cause) {
    clear()
    error.value = cause instanceof Error ? cause.message : '无法读取文件。'
  }
}

function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  loadFiles(input.files)
  input.value = ''
}

function dropFile(event: DragEvent) {
  dragging.value = false
  loadFiles(event.dataTransfer?.files ?? null)
}

function togglePlayback() {
  if (!player || !info.value) return
  if (playing.value) player.pauseAnimation()
  else {
    if (frame.value >= info.value.frames - 1) frame.value = 0
    player.stepToFrame(frame.value, true)
  }
  playing.value = !playing.value
}

function replay() {
  if (!player) return
  player.startAnimation()
  frame.value = 0
  playing.value = true
}

function seek(event: Event) {
  if (!player || !info.value) return
  frame.value = Math.max(0, Math.min(info.value.frames - 1, Number((event.target as HTMLInputElement).value)))
  player.stepToFrame(frame.value, playing.value)
}

watch(loop, () => {
  if (!player) return
  player.loops = loop.value ? 0 : 1
  player.stepToFrame(frame.value, playing.value)
})

onMounted(() => {
  if (stage.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => player?.setContentMode('AspectFit'))
    observer.observe(stage.value)
  }
})
onBeforeUnmount(() => { clear(); observer?.disconnect() })
</script>

<template>
  <BrowserToolPage tool-id="svga-player">
    <div class="svga-layout">
      <section class="panel browser-tool-panel svga-source" aria-labelledby="svga-source-title">
        <h2 id="svga-source-title">选择动画</h2>
        <form class="svga-url-form" @submit.prevent="loadUrl">
          <label class="browser-field" for="svga-url"><span><Link :size="15" aria-hidden="true" />资源 URL</span>
            <input id="svga-url" v-model="url" class="browser-control" type="url" inputmode="url" spellcheck="false"
              autocomplete="off" placeholder="https://example.com/animation.svga" />
          </label>
          <button class="button button-primary" type="submit" :disabled="!url.trim()">
            <Play :size="15" aria-hidden="true" />加载并播放
          </button>
          <p class="browser-hint">填写 SVGA 文件的直接地址。资源网站需允许跨域（CORS），受限时可下载后选择本地文件。</p>
        </form>
        <div class="svga-separator"><span>或选择本地文件</span></div>
        <label class="svga-upload" :class="{ dragging }" for="svga-file"
          @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="dropFile">
          <input id="svga-file" class="sr-only" type="file" accept=".svga" @change="selectFile" />
          <FileUp :size="28" :stroke-width="1.5" aria-hidden="true" />
          <strong>点击选择或拖入 SVGA 文件</strong>
          <span>单个文件不超过 50 MB</span>
        </label>
        <div v-if="error" class="banner error browser-error-message" role="alert">
          <AlertCircle :size="17" aria-hidden="true" /><span>{{ error }}</span>
        </div>
        <p class="browser-hint">支持 SVGA 2.x 动画画面预览，暂不播放音轨。文件在当前浏览器中处理，不上传到服务器。</p>
      </section>

      <section class="panel browser-tool-panel svga-preview" aria-labelledby="svga-preview-title" :aria-busy="loading">
        <div class="browser-panel-heading">
          <h2 id="svga-preview-title">动画预览</h2>
          <div class="svga-backgrounds" role="group" aria-label="预览背景">
            <button v-for="item in backgrounds" :key="item.id" type="button" :aria-pressed="background === item.id"
              :aria-label="`${item.name}背景`" :class="{ selected: background === item.id }" @click="background = item.id">
              <span class="svga-swatch" :class="`svga-bg-${item.id}`" />{{ item.name }}
            </button>
          </div>
        </div>
        <div class="svga-stage" :class="`svga-bg-${background}`">
          <div ref="stage" class="svga-canvas-host" :class="{ 'svga-hidden': !info }" role="img" :aria-label="info ? `${info.name} 动画` : '动画画布'" />
          <div v-if="loading" class="svga-placeholder" role="status">
            <LoaderCircle :size="34" :stroke-width="1.5" class="spin" aria-hidden="true" />
            <strong>正在加载动画…</strong><span>正在读取并解析 SVGA 文件</span>
            <button class="button button-light button-small" type="button" @click="clear"><X :size="14" aria-hidden="true" />取消加载</button>
          </div>
          <div v-else-if="!info" class="svga-placeholder">
            <Clapperboard :size="38" :stroke-width="1.3" aria-hidden="true" />
            <strong>在这里播放你的 SVGA</strong><span>粘贴资源 URL，或选择一个本地文件</span>
          </div>
        </div>
        <div class="svga-playback">
          <div class="svga-timeline">
            <label class="sr-only" for="svga-progress">播放进度</label>
            <input id="svga-progress" type="range" min="0" :max="Math.max(1, (info?.frames ?? 1) - 1)"
              step="1" :value="frame" :disabled="!info" :aria-valuetext="`第 ${frame + 1} 帧，共 ${info?.frames ?? 0} 帧`" @input="seek" />
            <span>{{ currentTime }} / {{ totalTime }} 秒</span>
          </div>
          <div class="browser-panel-heading">
            <div class="browser-actions">
              <button class="button button-primary button-small" type="button" :disabled="!info" @click="togglePlayback">
                <Pause v-if="playing" :size="15" aria-hidden="true" /><Play v-else :size="15" aria-hidden="true" />{{ playing ? '暂停' : '播放' }}
              </button>
              <button class="button button-light button-small" type="button" :disabled="!info" @click="replay"><RotateCcw :size="14" aria-hidden="true" />重播</button>
              <label class="browser-inline-field svga-loop"><input v-model="loop" type="checkbox" />循环播放</label>
            </div>
            <button class="button button-ghost button-small" type="button" :disabled="!info && !loading && !error" @click="clear">清空</button>
          </div>
        </div>
        <div v-if="info" class="svga-info">
          <strong :title="info.name">{{ info.name }}</strong>
          <span>{{ bytes(info.size) }}</span><span>{{ info.width }} × {{ info.height }}</span>
          <span>{{ info.fps }} FPS</span><span>第 {{ frame + 1 }} / {{ info.frames }} 帧</span>
        </div>
      </section>
    </div>
  </BrowserToolPage>
</template>

<style scoped>
.svga-layout { display: grid; grid-template-columns: minmax(270px, .85fr) minmax(0, 1.65fr); gap: 18px; align-items: start; }
.svga-source, .svga-preview { gap: 20px; }
.svga-url-form { display: grid; gap: 13px; }
.svga-url-form .browser-field > span { display: flex; gap: 7px; align-items: center; }
.svga-url-form .browser-control { font-size: 13px; }
.svga-separator { display: flex; align-items: center; gap: 12px; color: #8a978f; font-size: 12px; }
.svga-separator::before, .svga-separator::after { content: ''; flex: 1; height: 1px; background: var(--line); }
.svga-upload { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 11px; min-height: 160px; padding: 22px 12px; border: 1px dashed #b7cebf; border-radius: 9px; color: #73927e; background: #f7faf7; cursor: pointer; text-align: center; }
.svga-upload strong { color: #486b54; font-size: 13px; font-weight: 500; }
.svga-upload > span { font-size: 12px; color: #82918a; }
.svga-upload:hover, .svga-upload.dragging { border-color: var(--green); background: var(--green-light); }
.svga-upload:focus-within { outline: 2px solid #88bda4; outline-offset: 3px; }
.svga-backgrounds { display: flex; gap: 4px; }
.svga-backgrounds button { display: flex; align-items: center; gap: 5px; border: 1px solid transparent; background: transparent; padding: 5px 7px; border-radius: 5px; font-size: 12px; color: #7a8c80; }
.svga-backgrounds button.selected { background: var(--green-light); border-color: #d7e7da; color: var(--green); }
.svga-swatch { width: 13px; height: 13px; border: 1px solid #cdd8d1; border-radius: 3px; }
.svga-bg-checker { background-color: #fff; background-image: conic-gradient(#eaf0ec 25%, transparent 0 50%, #eaf0ec 0 75%, transparent 0); background-size: 20px 20px; }
.svga-swatch.svga-bg-checker { background-size: 8px 8px; }
.svga-bg-light { background: #fff; }
.svga-bg-dark { background: #26382f; }
.svga-stage { position: relative; height: clamp(280px, 38vw, 460px); border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
.svga-canvas-host { width: 100%; height: 100%; }
.svga-canvas-host :deep(canvas) { display: block; }
.svga-hidden { visibility: hidden; }
.svga-placeholder { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 13px; padding: 20px; text-align: center; color: #7b9483; }
.svga-placeholder strong { font-size: 14px; font-weight: 500; color: #4d6b57; }
.svga-placeholder > span { font-size: 12px; color: #7d8e81; line-height: 1.7; }
.svga-bg-dark .svga-placeholder, .svga-bg-dark .svga-placeholder strong, .svga-bg-dark .svga-placeholder > span { color: #c6d9ca; }
.svga-playback { display: grid; gap: 13px; }
.svga-timeline { display: flex; align-items: center; gap: 13px; }
.svga-timeline input { flex: 1; min-width: 0; margin: 0; accent-color: var(--green); cursor: pointer; }
.svga-timeline input:disabled { cursor: default; opacity: .45; }
.svga-timeline > span { white-space: nowrap; font-size: 12px; color: #7b8e80; font-variant-numeric: tabular-nums; }
.svga-loop { margin-left: 4px; font-size: 12px; }
.svga-loop input { accent-color: var(--green); }
.svga-info { display: flex; flex-wrap: wrap; gap: 8px 14px; border-top: 1px solid var(--line); padding-top: 17px; font-size: 12px; color: #7b8e80; font-variant-numeric: tabular-nums; }
.svga-info strong { flex-basis: 100%; color: #4e6b57; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 1100px) { .svga-layout { grid-template-columns: minmax(0, 1fr); } .svga-stage { height: clamp(280px, 52vw, 460px); } }
@media (max-width: 540px) {
  .svga-preview > .browser-panel-heading { gap: 10px; }
  .svga-backgrounds button { padding: 5px; }
  .svga-url-form .browser-control { font-size: 16px; }
  .svga-timeline { gap: 8px; }
  .svga-loop { margin-left: 0; }
}
</style>
