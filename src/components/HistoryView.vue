<script setup>
import { computed, ref } from 'vue'
import {
  Volume2,
  Trash2,
  Download,
  Search,
  Clock,
  CheckCircle2,
  FileText,
} from 'lucide-vue-next'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()
const query = ref('')

const isCompact = computed(() => store.viewportMode === 'dsi-800x480')

const filteredHistory = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return store.history
  return store.history.filter(
    (item) =>
      item.ilocano.toLowerCase().includes(q) ||
      item.english.toLowerCase().includes(q) ||
      item.aslGloss.toLowerCase().includes(q)
  )
})

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return ''
  }
}

function exportJson() {
  const blob = new Blob([JSON.stringify(store.history, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `signova-translation-log-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function exportCsv() {
  const header = 'Timestamp,ASL_Gloss,English,Ilocano,Confidence,Latency_ms'
  const rows = store.history.map((h) =>
    [
      h.timestamp,
      `"${(h.aslGloss || '').replace(/"/g, '""')}"`,
      `"${(h.english || '').replace(/"/g, '""')}"`,
      `"${(h.ilocano || '').replace(/"/g, '""')}"`,
      h.confidence ?? '',
      h.latencyMs ?? '',
    ].join(',')
  )
  const blob = new Blob([[header, ...rows].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `signova-translation-log-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section class="flex flex-col h-full min-h-0 app-surface border rounded-2xl overflow-hidden shadow-sm">
    <!-- Header Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-theme shrink-0"
      :class="isCompact ? 'p-2.5' : 'p-4'"
    >
      <div class="flex items-center gap-2 flex-1 min-w-[180px]">
        <div class="relative flex-1 max-w-md">
          <Search class="w-4 h-4 text-muted-theme absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            v-model="query"
            type="text"
            placeholder="Search Ilocano, English, or ASL gloss…"
            class="w-full app-surface-2 border border-theme rounded-xl pl-9 pr-3 text-sm text-primary-theme placeholder:text-muted-theme focus:outline-none focus:border-teal-500"
            :class="isCompact ? 'h-9 text-xs' : 'h-10'"
          />
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          @click="exportCsv"
          :disabled="store.history.length === 0"
          class="flex items-center gap-1.5 rounded-xl border border-theme app-surface-2 hover:border-theme-strong text-primary-theme font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40"
          :class="isCompact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3 text-xs'"
        >
          <FileText class="w-3.5 h-3.5 text-teal-400" />
          <span>CSV</span>
        </button>

        <button
          type="button"
          @click="exportJson"
          :disabled="store.history.length === 0"
          class="flex items-center gap-1.5 rounded-xl border border-theme app-surface-2 hover:border-theme-strong text-primary-theme font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40"
          :class="isCompact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3 text-xs'"
        >
          <Download class="w-3.5 h-3.5 text-teal-400" />
          <span>JSON</span>
        </button>

        <button
          type="button"
          @click="store.clearHistory"
          :disabled="store.history.length === 0"
          class="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40"
          :class="isCompact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3 text-xs'"
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span>Clear All</span>
        </button>
      </div>
    </div>

    <!-- History List -->
    <div class="flex-1 min-h-0 overflow-y-auto signova-scroll" :class="isCompact ? 'p-2.5 space-y-2' : 'p-4 space-y-2.5'">
      <div
        v-if="filteredHistory.length === 0"
        class="h-full flex flex-col items-center justify-center text-center py-10"
      >
        <Clock class="w-10 h-10 text-muted-theme mb-2" />
        <p class="font-semibold text-primary-theme">No translation logs yet</p>
        <p class="text-xs text-secondary-theme mt-1">
          Recognized ASL → Ilocano signs will appear here for replay and thesis evaluation export.
        </p>
      </div>

      <article
        v-for="item in filteredHistory"
        :key="item.uid"
        class="flex items-center justify-between gap-3 rounded-xl border border-theme app-surface-2 hover:border-theme-strong transition"
        :class="isCompact ? 'p-2.5' : 'p-3.5'"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h3 class="font-bold text-primary-theme" :class="isCompact ? 'text-base' : 'text-lg'">
              {{ item.ilocano }}
            </h3>
            <span v-if="item.ipa || item.phonetic" class="text-xs font-mono" style="color: var(--accent-text)">
              {{ item.ipa || item.phonetic }}
            </span>
          </div>

          <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-secondary-theme">
            <span v-if="item.source" class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-400">
              {{ item.source }}
            </span>
            <span>EN: {{ item.english }}</span>
            <span class="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400">
              <CheckCircle2 class="w-3 h-3" />
              {{ Math.round((item.confidence || 0) * 100) }}%
            </span>
            <span class="font-mono text-[11px] text-muted-theme">
              {{ formatTime(item.timestamp) }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            @click="store.speakText(item.ilocano)"
            title="Replay Ilocano Speech"
            class="flex items-center justify-center gap-1 rounded-xl font-semibold transition active:scale-95 cursor-pointer"
            :class="isCompact ? 'h-9 px-3 text-xs' : 'h-10 px-3.5 text-sm'"
            style="background: var(--accent-soft); color: var(--accent-text)"
          >
            <Volume2 class="w-4 h-4" />
            <span class="hidden sm:inline">Speak</span>
          </button>

          <button
            type="button"
            @click="store.deleteHistoryItem(item.uid)"
            title="Delete Entry"
            class="flex items-center justify-center rounded-xl border border-theme app-surface text-muted-theme hover:text-rose-400 hover:border-rose-500/40 transition active:scale-95 cursor-pointer"
            :class="isCompact ? 'w-9 h-9' : 'w-10 h-10'"
          >
            <Trash2 class="w-4 h-4" />
          </button>
        </div>
      </article>
    </div>
  </section>
</template>
