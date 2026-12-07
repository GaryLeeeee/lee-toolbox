<script setup lang="ts">
import { ref } from 'vue'
import { BookOpen } from 'lucide-vue-next'
import BrowserToolPage from '../../shared/components/BrowserToolPage.vue'

const answers = [
  '先做最容易验证的一步。',
  '让这个想法过一夜。',
  '可以试一次，给自己留点余地。',
  '你现在可以给出答复。',
  '再等一条有用的线索。',
  '试着把顾虑说清楚。',
  '选那个明天也愿意做的。',
  '今天就把这件事放下吧。',
  '从你最有把握的地方开始。',
  '先问问那个熟悉这件事的人。',
  '时机到了，可以往前走。',
  '留一点时间给别的可能。',
  '先想想你最想保留什么。',
  '试试成本最低的那个办法。',
  '把第一步安排进今天。',
  '现在适合等一等。',
  '给自己一个重新选择的机会。',
  '最初那个答案值得再看看。',
  '听听另一种意见再决定。',
  '做一个小版本，看看感觉如何。',
  '选一个能回头的起点。',
  '把最担心的事写下来。',
  '你可以先约定一个期限。',
  '容易忽略的细节值得看看。',
  '这一页提醒你，先休息一下。',
  '把今天能做的部分做完。',
  '问问自己会不会愿意再来一次。',
  '可以把这件事交给时间。',
  '那个简单的办法值得一试。',
  '先确认这还是你想要的。',
  '和能说真话的人聊一聊。',
  '把选择缩到两个，再看一遍。',
]

const question = ref('')
const page = ref<{ index: number; question: string } | null>(null)

function turnPage() {
  const previous = page.value?.index
  const available = previous === undefined ? answers.length : answers.length - 1
  const choice = Math.floor(Math.random() * available)
  const index = previous !== undefined && choice >= previous ? choice + 1 : choice
  page.value = { index, question: question.value.trim() }
}
</script>

<template>
  <BrowserToolPage tool-id="answer-book">
    <form class="answer-book" aria-label="翻阅答案之书" @submit.prevent="turnPage">
      <label class="browser-field book-question" for="book-question">
        问题（选填）
        <input id="book-question" v-model="question" class="browser-control" type="text"
          placeholder="写下你想问的事" maxlength="120" autocomplete="off" />
      </label>

      <div class="book-cover">
        <div class="book-page" role="status">
          <div v-if="page" :key="page.index" class="book-reading">
            <p v-if="page.question" class="book-reading-question">{{ page.question }}</p>
            <blockquote class="book-answer">{{ answers[page.index] }}</blockquote>
          </div>
          <BookOpen v-else class="book-icon" :size="54" :stroke-width="1.15" aria-hidden="true" />
        </div>
      </div>

      <button class="button button-primary book-flip" type="submit">{{ page ? '再翻一页' : '翻开答案' }}</button>
    </form>
  </BrowserToolPage>
</template>

<style scoped>
.answer-book {
  display: grid;
  gap: 21px;
  width: min(100%, 640px);
  margin-inline: auto;
  justify-items: center;
}
.book-question { width: min(100%, 440px); }
.book-cover {
  position: relative;
  width: 100%;
  padding: 9px 10px 15px 17px;
  border: 1px solid #255648;
  border-radius: 9px 15px 15px 9px;
  background: linear-gradient(105deg, #255447, #326954);
  box-shadow: 0 13px 22px #244f3c1f;
}
.book-cover::before {
  position: absolute;
  inset: 9px auto 11px 8px;
  width: 1px;
  background: #80a78c66;
  content: '';
}
.book-page {
  position: relative;
  display: grid;
  place-items: center;
  min-height: clamp(190px, 24vw, 270px);
  padding: clamp(26px, 5vw, 53px);
  border-radius: 3px 9px 9px 3px;
  background: linear-gradient(90deg, #efe3c9, #fcf7e8 8%, #fcf7e8 97%, #f4ecd7);
  box-shadow: 0 3px 0 #e7d9b8, 0 6px 0 #cbbc97;
  text-align: center;
}
.book-page::after {
  position: absolute;
  inset: 11px;
  border: 1px solid #dbccae;
  border-radius: 3px 6px 6px 3px;
  content: '';
  pointer-events: none;
}
.book-icon { color: #856945; }
.book-reading { min-width: 0; overflow-wrap: anywhere; animation: reveal-page .23s ease-out; }
.book-reading-question { margin-bottom: 12px; color: #72644b; font-size: 13px; line-height: 1.6; }
.book-answer {
  margin: 0;
  color: #363c2e;
  font-family: 'Songti SC', STSong, 'Noto Serif CJK SC', serif;
  font-size: clamp(25px, 4.6vw, 38px);
  font-weight: 600;
  line-height: 1.55;
}
.book-flip { min-width: 132px; }
@keyframes reveal-page {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
