<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vitepress'
import {
  applyReadingSettings,
  readFontChoice,
  readPaperChoice,
  resetReadingSettings,
  setFontChoice,
  setPaperChoice,
  type FontChoice,
  type PaperChoice,
} from './reading-settings'

const open = ref(false)
const font = ref<FontChoice>('site')
const paper = ref<PaperChoice>('default')
const isDark = ref(false)
const root = ref<HTMLElement | null>(null)
const route = useRoute()

// 换页时顺手收起面板，避免挡着新页面
watch(
  () => route.path,
  () => {
    open.value = false
  },
)

let observer: MutationObserver | undefined

function chooseFont(value: FontChoice) {
  font.value = value
  setFontChoice(value)
}

function choosePaper(value: PaperChoice) {
  paper.value = value
  setPaperChoice(value)
}

function reset() {
  font.value = 'site'
  paper.value = 'default'
  resetReadingSettings()
}

function closeOnPointerDown(event: PointerEvent) {
  if (!open.value) return
  const target = event.target
  if (target instanceof Node && root.value?.contains(target)) return
  open.value = false
}

function closeOnKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false
}

onMounted(() => {
  font.value = readFontChoice()
  paper.value = readPaperChoice()
  applyReadingSettings(font.value, paper.value)

  const syncDark = () => {
    isDark.value = document.documentElement.classList.contains('dark')
  }
  syncDark()
  observer = new MutationObserver(syncDark)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  document.addEventListener('pointerdown', closeOnPointerDown, true)
  document.addEventListener('keydown', closeOnKeydown)
})

onUnmounted(() => {
  observer?.disconnect()
  document.removeEventListener('pointerdown', closeOnPointerDown, true)
  document.removeEventListener('keydown', closeOnKeydown)
})
</script>

<template>
  <div ref="root" class="ms-reading">
    <button
      type="button"
      class="ms-reading__trigger"
      :class="{ 'is-open': open }"
      aria-label="阅读设置"
      title="阅读设置"
      :aria-expanded="open"
      @click="open = !open"
    >
      Aa
    </button>

    <div v-if="open" class="ms-reading__panel" role="dialog" aria-label="阅读设置">
      <p class="ms-reading__heading">阅读设置</p>

      <div class="ms-reading__group">
        <span class="ms-reading__group-title">字体</span>
        <div class="ms-reading__options">
          <button
            type="button"
            class="ms-reading__option"
            :class="{ 'is-selected': font === 'site' }"
            :aria-pressed="font === 'site'"
            @click="chooseFont('site')"
          >
            站点字体
          </button>
          <button
            type="button"
            class="ms-reading__option"
            :class="{ 'is-selected': font === 'system' }"
            :aria-pressed="font === 'system'"
            @click="chooseFont('system')"
          >
            系统默认
          </button>
        </div>
      </div>

      <div class="ms-reading__group">
        <span class="ms-reading__group-title">页面颜色</span>
        <div class="ms-reading__options">
          <button
            type="button"
            class="ms-reading__option"
            :class="{ 'is-selected': paper === 'default' }"
            :aria-pressed="paper === 'default'"
            @click="choosePaper('default')"
          >
            默认
          </button>
          <button
            type="button"
            class="ms-reading__option"
            :class="{ 'is-selected': paper === 'beige' }"
            :aria-pressed="paper === 'beige'"
            @click="choosePaper('beige')"
          >
            米色
          </button>
        </div>
        <p v-if="isDark" class="ms-reading__hint">米色只在浅色外观下生效。</p>
      </div>

      <button type="button" class="ms-reading__reset" @click="reset">恢复默认</button>
    </div>
  </div>
</template>
