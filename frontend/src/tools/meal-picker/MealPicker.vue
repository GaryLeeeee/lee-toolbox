<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Shuffle, Soup } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'
import { readPreference, savePreference } from '../../shared/preferences'
import { defaultMenu, mealTagGroups, parseMealMenu, type MealTag } from './meals'

const menuKey = 'lee-toolbox:meal-picker:menu'
const lastMealKey = 'lee-toolbox:meal-picker:last-meal'
const savedMenu = readPreference<unknown>(menuKey, null)
const savedLastMeal = readPreference<unknown>(lastMealKey, null)

const menu = ref(typeof savedMenu === 'string' ? savedMenu : defaultMenu)
const result = ref('')
const excluded = ref(new Set<string>())
const selectedTags = ref(new Set<MealTag>())
const skipLast = ref(true)
const meals = computed(() => parseMealMenu(menu.value))
const matchingMeals = computed(() => {
  const preferences = mealTagGroups.map(group => group.tags.filter(tag => selectedTags.value.has(tag)))
  return meals.value.filter(meal => preferences.every(tags =>
    tags.length === 0 || tags.some(tag => meal.tags.includes(tag)),
  ))
})
const enabledMeals = computed(() => matchingMeals.value.filter(meal => !excluded.value.has(meal.name)))
const currentMeal = computed(() => enabledMeals.value.find(meal => meal.name === result.value))

watch(menu, value => savePreference(menuKey, value))

function toggleTag(tag: MealTag) {
  if (selectedTags.value.has(tag)) selectedTags.value.delete(tag)
  else selectedTags.value.add(tag)
}

function toggleMeal(name: string) {
  if (excluded.value.has(name)) excluded.value.delete(name)
  else excluded.value.add(name)
}

function drawMeal() {
  const previous = result.value || savedLastMeal
  const choices = skipLast.value && enabledMeals.value.length > 1
    ? enabledMeals.value.filter(meal => meal.name !== previous)
    : enabledMeals.value
  if (choices.length === 0) return

  const meal = choices[Math.floor(Math.random() * choices.length)]
  result.value = meal.name
  savePreference(lastMealKey, meal.name)
}
</script>

<template>
  <BrowserToolPage tool-id="meal-picker">
    <div class="browser-tool-grid">
      <section class="panel browser-tool-panel" aria-label="抽取餐食">
        <div class="meal-stage">
          <div class="meal-result">
            <div class="meal-status" role="status" aria-atomic="true">
              <p v-if="currentMeal" :key="currentMeal.name" class="meal-name">{{ currentMeal.name }}</p>
              <template v-else>
                <Soup :size="44" :stroke-width="1.5" aria-hidden="true" />
                <p>{{ enabledMeals.length ? '等你来抽' : '没有可抽取的餐食' }}</p>
              </template>
            </div>
            <p v-if="currentMeal?.tags.length" class="meal-result-tags">{{ currentMeal.tags.join(' · ') }}</p>
          </div>
        </div>

        <div class="browser-actions meal-draw-actions">
          <button class="button button-primary" type="button" :disabled="!enabledMeals.length" @click="drawMeal">
            <Shuffle :size="17" aria-hidden="true" />{{ currentMeal ? '再抽一次' : '随机抽一个' }}
          </button>
          <label class="browser-inline-field meal-skip">
            <input v-model="skipLast" type="checkbox" aria-describedby="meal-skip-hint" />
            跳过上次结果
          </label>
          <span id="meal-skip-hint" class="sr-only">至少有两项参与时生效。</span>
        </div>
      </section>

      <section class="panel browser-tool-panel meal-options" aria-labelledby="meal-options-title">
        <div class="meal-preferences" role="group" aria-labelledby="meal-preferences-title">
          <div class="browser-panel-heading">
            <h2 id="meal-preferences-title">偏好标签</h2>
            <button class="button button-light button-small" type="button" :disabled="!selectedTags.size"
              @click="selectedTags.clear()">清空偏好</button>
          </div>
          <div v-for="group in mealTagGroups" :key="group.label" class="meal-tag-group" role="group"
            :aria-label="group.label">
            <span class="meal-tag-label">{{ group.label }}</span>
            <div class="meal-tags">
              <button v-for="tag in group.tags" :key="tag" type="button" class="meal-tag"
                :aria-pressed="selectedTags.has(tag)" @click="toggleTag(tag)">{{ tag }}</button>
            </div>
          </div>
          <p class="browser-hint">同组满足任意一个标签，类型和口味同时筛选。</p>
        </div>

        <div class="browser-panel-heading">
          <h2 id="meal-options-title">候选餐食</h2>
          <span class="browser-hint">已选 {{ enabledMeals.length }} / {{ matchingMeals.length }} 项</span>
        </div>

        <div v-if="matchingMeals.length" class="meal-choices">
          <p class="browser-hint">{{ enabledMeals.length ? '点选餐食可临时排除或恢复。' : '请至少选中一道餐食。' }}</p>
          <div class="meal-options-list">
            <button v-for="meal in matchingMeals" :key="meal.name" type="button" class="meal-option"
              :aria-pressed="!excluded.has(meal.name)" :title="meal.tags.join(' · ')" @click="toggleMeal(meal.name)">
              <Check :size="14" aria-hidden="true" />
              <span>{{ meal.name }}</span>
            </button>
          </div>
        </div>
        <p v-else-if="meals.length" class="browser-hint">没有符合偏好的餐食，调整标签后再抽。</p>
        <p v-else class="browser-hint">打开「编辑名单」添加餐食。</p>

        <details class="meal-editor">
          <summary>编辑名单</summary>
          <label class="browser-field" for="meal-menu">
            每行一道，也可用逗号或顿号分隔
            <textarea id="meal-menu" v-model="menu" class="browser-control" rows="6" maxlength="2400"
              aria-describedby="meal-menu-hint" placeholder="番茄鸡蛋面 | 面 不辣" />
          </label>
          <p id="meal-menu-hint" class="browser-hint">给餐食添加标签时可写成 <code>番茄鸡蛋面 | 面 不辣</code>。名单自动保存在当前浏览器。</p>
        </details>
      </section>
    </div>
  </BrowserToolPage>
</template>

<style scoped>
.meal-stage {
  display: grid;
  place-items: center;
  min-height: 245px;
  padding: 24px;
  border: 1px solid #eee5d5;
  border-radius: 9px;
  background: radial-gradient(circle at center, #fffdf6 0 79px, #eaddc3 80px 81px, #fff9eb 82px 98px, #efe4d0 99px 100px, #f8f3e7 101px);
}
.meal-result, .meal-status {
  display: grid;
  justify-items: center;
  gap: 10px;
  min-width: 0;
}
.meal-result {
  color: #735e42;
  text-align: center;
}
.meal-result-tags { font-size: 13px; }
.meal-name {
  color: var(--green-dark);
  font-size: clamp(28px, 4.5vw, 42px);
  font-weight: 650;
  line-height: 1.3;
  overflow-wrap: anywhere;
  animation: reveal-meal .22s ease-out;
}
@keyframes reveal-meal {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
.meal-draw-actions { gap: 10px 16px; }
.meal-skip { min-height: 38px; cursor: pointer; }
.meal-skip input { margin: 0; accent-color: var(--green); }

.meal-options h2 { font-size: 16px; }
.meal-preferences {
  display: grid;
  gap: 10px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.meal-tag-group {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 10px;
}
.meal-tag-label { padding-top: 8px; color: #57695e; font-size: 13px; }
.meal-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.meal-tag {
  min-height: 34px;
  padding: 5px 12px;
  border: 1px solid #dce6df;
  border-radius: 999px;
  background: #fff;
  color: var(--green-dark);
  font-size: 13px;
}
.meal-tag[aria-pressed='true'] { border-color: var(--green); background: var(--green); color: #fff; }
.meal-tag:hover { border-color: var(--green); }
.meal-choices { display: grid; gap: 10px; }
.meal-options-list {
  display: flex;
  flex-wrap: wrap;
  align-content: start;
  gap: 8px;
  max-height: 240px;
  overflow-y: auto;
  padding: 4px;
  margin: -4px;
}
.meal-option {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 38px;
  max-width: 100%;
  padding: 7px 11px;
  border: 1px solid #dbe8de;
  border-radius: 7px;
  background: var(--green-light);
  color: var(--green-dark);
  text-align: left;
}
.meal-option span { overflow-wrap: anywhere; }
.meal-option[aria-pressed='false'] { border-color: var(--line); background: #fff; color: #617266; }
.meal-option[aria-pressed='false'] svg { visibility: hidden; }
.meal-option:hover { border-color: #8eb69f; }

.meal-editor { border-top: 1px solid var(--line); }
.meal-editor summary { padding-block: 12px 0; color: var(--green-dark); cursor: pointer; }
.meal-editor .browser-field { margin-block: 12px 8px; font-size: 13px; }
.meal-editor textarea { resize: vertical; line-height: 1.55; }

@media (max-width: 540px) {
  .meal-stage { min-height: 218px; }
  .meal-tag { min-height: 38px; }
  .meal-option { min-height: 42px; }
}
</style>
