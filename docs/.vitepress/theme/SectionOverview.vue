<script setup lang="ts">
/**
 * 栏目首页的数据概览小组件（Material You 风格，自绘样式）。
 * 数据来自 ../data/sections.data.ts，构建期已算好，SSR 与客户端一致。
 */
import { computed } from 'vue'
import { data } from '../data/sections.data'

const props = defineProps<{ section: 'bounbo' | 'settings' }>()

const stats = computed(() => data[props.section])
const number = new Intl.NumberFormat('zh-CN')
const pad = (value: number): string => String(value).padStart(2, '0')

// 固定按北京时间显示：构建机可能是 UTC（GitHub Actions 容器），
// 用服务器本地时区会把 16:13 的提交显示成 08:13。
const TZ = 'Asia/Shanghai'
const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const timeFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const editedAt = computed<{ date: string; time: string } | null>(() => {
  const raw = stats.value?.lastEdited
  if (!raw) return null
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return null
  const parts = Object.fromEntries(
    dateFormat.formatToParts(date).map((part) => [part.type, part.value]),
  )
  const timeParts = Object.fromEntries(
    timeFormat.formatToParts(date).map((part) => [part.type, part.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${pad(Number(timeParts.hour ?? 0))}:${timeParts.minute ?? '00'}`,
  }
})

const countLabel = computed(() => (props.section === 'bounbo' ? '总节数' : '总条目数'))
const countUnit = computed(() => (props.section === 'bounbo' ? '节' : '条'))
</script>

<template>
  <div class="ms-stats" role="list" aria-label="栏目数据概览">
    <div class="ms-stats__card" role="listitem">
      <span class="ms-stats__icon ms-icon" aria-hidden="true">schedule</span>
      <p class="ms-stats__label">上次编辑</p>
      <p class="ms-stats__value">
        <template v-if="editedAt">{{ editedAt.date }}<span class="ms-stats__unit">{{ editedAt.time }}</span></template>
        <template v-else>未记录</template>
      </p>
    </div>
    <div class="ms-stats__card" role="listitem">
      <span class="ms-stats__icon ms-icon" aria-hidden="true">article</span>
      <p class="ms-stats__label">总字数</p>
      <p class="ms-stats__value">
        {{ number.format(stats?.words ?? 0) }}<span class="ms-stats__unit">字</span>
      </p>
    </div>
    <div class="ms-stats__card" role="listitem">
      <span class="ms-stats__icon ms-icon" aria-hidden="true">format_list_bulleted</span>
      <p class="ms-stats__label">{{ countLabel }}</p>
      <p class="ms-stats__value">
        {{ number.format(stats?.items ?? 0) }}<span class="ms-stats__unit">{{ countUnit }}</span>
      </p>
    </div>
  </div>
</template>
