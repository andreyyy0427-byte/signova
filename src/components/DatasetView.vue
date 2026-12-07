<script setup>
import { computed, ref, watch } from 'vue'
import {
  Search,
  Database,
  Upload,
  ChevronLeft,
  ChevronRight,
  Languages,
  CheckCircle2,
  Loader2,
  Shuffle,
  Cpu,
} from 'lucide-vue-next'
import { ilocanoTranslator } from '../services/ilocanoTranslator'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()

const search = ref('')
const lexicalFilter = ref('all') // 'all' | 'ilocano-ready' | 'Noun' | 'Verb' | 'Adjective' | 'Number' | 'Minor'
const page = ref(1)
const PAGE_SIZE = 36
const fileInputEl = ref(null)
const importFeedback = ref('')
const isImporting = ref(false)

const isCompact = computed(() => store.viewportMode === 'dsi-800x480')

const datasetTabs = computed(() => {
  const base = [
    { id: 'asllex', label: 'ASL-LEX 2.0 (signdata)', count: store.aslLexEntries.length },
    { id: 'how2sign', label: 'How2Sign', count: store.how2SignEntries.length },
    { id: 'wlasl', label: 'WLASL-2000', count: store.wlaslEntries.length },
  ]
  store.customDatasets.forEach((d) => {
    base.push({ id: d.id, label: d.name, count: d.entries.length })
  })
  return base
})

const aslLexFilters = [
  { id: 'all', label: 'All (By Frequency)' },
  { id: 'with-video', label: 'Real .webm Video + AI Landmarks' },
  { id: 'ilocano-ready', label: 'Verified / Offline Ilocano' },
  { id: 'Noun', label: 'Nouns' },
  { id: 'Verb', label: 'Verbs' },
  { id: 'Adjective', label: 'Adjectives' },
  { id: 'Number', label: 'Numbers' },
  { id: 'Minor', label: 'Minor / Grammar' },
]

const activeList = computed(() => {
  if (store.activeDatasetId === 'asllex') return store.aslLexEntries
  if (store.activeDatasetId === 'how2sign') return store.how2SignEntries
  if (store.activeDatasetId === 'wlasl') return store.wlaslEntries
  const custom = store.customDatasets.find((d) => d.id === store.activeDatasetId)
  return custom ? custom.entries : []
})

function getOfflinePreview(entry) {
  if (entry.ilocanoPreset) return { ilocano: entry.ilocanoPreset, tier: 'verified' }
  const direct = ilocanoTranslator.lookupOffline(entry.english)
  if (direct) return direct
  if (Array.isArray(entry.synonyms)) {
    for (const syn of entry.synonyms) {
      const hit = ilocanoTranslator.lookupOffline(syn)
      if (hit) return hit
    }
  }
  return null
}

const filteredEntries = computed(() => {
  const q = search.value.trim().toLowerCase()
  return activeList.value.filter((entry) => {
    if (store.activeDatasetId === 'asllex' && lexicalFilter.value !== 'all') {
      if (lexicalFilter.value === 'with-video') {
        if (!entry.hasVideo) return false
      } else if (lexicalFilter.value === 'ilocano-ready') {
        if (!getOfflinePreview(entry)) return false
      } else if (entry.lexicalClass !== lexicalFilter.value) {
        return false
      }
    }
    if (!q) return true
    const inSyn = Array.isArray(entry.synonyms)
      ? entry.synonyms.some((s) => s.toLowerCase().includes(q))
      : false
    const inHandshape = entry.phonology?.handshape?.toLowerCase().includes(q)
    const inLoc = entry.phonology?.majorLocation?.toLowerCase().includes(q)
    return (
      entry.english.toLowerCase().includes(q) ||
      entry.aslGloss.toLowerCase().includes(q) ||
      inSyn ||
      inHandshape ||
      inLoc ||
      (entry.ilocanoPreset && entry.ilocanoPreset.toLowerCase().includes(q))
    )
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredEntries.value.length / PAGE_SIZE)))

const paginatedEntries = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE
  return filteredEntries.value.slice(start, start + PAGE_SIZE)
})

watch([() => store.activeDatasetId, search, lexicalFilter], () => {
  page.value = 1
})

function translateEntry(entry) {
  store.activeTab = 'translate'
  store.triggerDatasetEntry(entry, { instant: true })
}

function triggerFileImport() {
  fileInputEl.value?.click()
}

async function handleFileSelected(e) {
  const file = e.target.files?.[0]
  if (!file) return
  isImporting.value = true
  importFeedback.value = ''
  try {
    const res = await store.importDataset(file)
    importFeedback.value = `Imported "${res.name}" (${res.entries.length.toLocaleString()} entries).`
  } catch (err) {
    importFeedback.value = `Import failed: ${err?.message || 'Unsupported format'}`
  } finally {
    isImporting.value = false
    e.target.value = ''
  }
}
</script>

<template>
  <section class="flex flex-col h-full min-h-0 app-surface border rounded-2xl overflow-hidden shadow-sm">
    <!-- Top Dataset Toolbar -->
    <div
      class="border-b border-theme shrink-0 space-y-2"
      :class="isCompact ? 'p-2.5' : 'p-4'"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <!-- Dataset Switcher Pills -->
        <div class="flex items-center gap-1.5 overflow-x-auto signova-scroll">
          <button
            v-for="tab in datasetTabs"
            :key="tab.id"
            type="button"
            @click="store.activeDatasetId = tab.id"
            class="shrink-0 flex items-center gap-1.5 rounded-xl border font-semibold transition active:scale-95 cursor-pointer"
            :class="[
              isCompact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs',
              store.activeDatasetId === tab.id
                ? 'border-transparent text-white shadow-sm'
                : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme',
            ]"
            :style="
              store.activeDatasetId === tab.id
                ? {
                    backgroundColor: 'var(--accent-strong)',
                    color: store.settings.theme === 'high-contrast' ? '#000' : '#fff',
                  }
                : {}
            "
          >
            <Database class="w-3.5 h-3.5" />
            <span>{{ tab.label }}</span>
            <span class="font-mono text-[10px] opacity-80">({{ tab.count.toLocaleString() }})</span>
          </button>
        </div>

        <!-- Search + Import + Random -->
        <div class="flex items-center gap-1.5 flex-1 sm:flex-initial justify-end">
          <div class="relative flex-1 sm:w-56">
            <Search class="w-4 h-4 text-muted-theme absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="search"
              type="text"
              placeholder="Search sign, handshape, location…"
              class="w-full app-surface-2 border border-theme rounded-xl pl-9 pr-3 text-xs text-primary-theme placeholder:text-muted-theme focus:outline-none focus:border-teal-500"
              :class="isCompact ? 'h-8' : 'h-9'"
            />
          </div>

          <input
            ref="fileInputEl"
            type="file"
            accept=".csv,.tsv,.json"
            class="hidden"
            @change="handleFileSelected"
          />
          <button
            type="button"
            @click="triggerFileImport"
            :disabled="isImporting"
            title="Import ASL-LEX CSV, How2Sign CSV/TSV, or WLASL JSON"
            class="shrink-0 flex items-center gap-1.5 rounded-xl border border-theme app-surface-2 hover:border-teal-500/50 text-primary-theme font-semibold transition active:scale-95 cursor-pointer"
            :class="isCompact ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs'"
          >
            <Loader2 v-if="isImporting" class="w-3.5 h-3.5 animate-spin text-teal-400" />
            <Upload v-else class="w-3.5 h-3.5 text-teal-400" />
            <span class="hidden sm:inline">Import CSV/JSON</span>
          </button>

          <button
            type="button"
            @click="store.triggerRandomFromDataset(store.activeDatasetId)"
            title="Translate a Random Entry from Current Dataset"
            class="shrink-0 flex items-center gap-1 rounded-xl border border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25 font-semibold transition active:scale-95 cursor-pointer"
            :class="isCompact ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs'"
          >
            <Shuffle class="w-3.5 h-3.5" />
            <span class="hidden md:inline">Random</span>
          </button>
        </div>
      </div>

      <!-- ASL-LEX Lexical Class & Ilocano-Ready Filters -->
      <div
        v-if="store.activeDatasetId === 'asllex'"
        class="flex items-center gap-1.5 overflow-x-auto pb-0.5 signova-scroll"
      >
        <button
          v-for="f in aslLexFilters"
          :key="f.id"
          type="button"
          @click="lexicalFilter = f.id"
          class="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer"
          :class="
            lexicalFilter === f.id
              ? 'bg-teal-600/25 border-teal-500/50 text-teal-300'
              : 'app-surface-2 border-theme text-secondary-theme hover:text-primary-theme'
          "
        >
          {{ f.label }}
        </button>
      </div>

      <p v-if="importFeedback" class="text-xs text-teal-400 font-medium">
        {{ importFeedback }}
      </p>
    </div>

    <!-- Loading State -->
    <div
      v-if="store.datasetsLoading"
      class="flex-1 flex flex-col items-center justify-center gap-2 text-secondary-theme"
    >
      <Loader2 class="w-7 h-7 animate-spin text-teal-400" />
      <p class="text-sm font-medium">Loading ASL-LEX 2.0 (signdata.csv), How2Sign, WLASL &amp; Ilocano lexicons…</p>
    </div>

    <!-- Dataset Entries Grid -->
    <div
      v-else
      class="flex-1 min-h-0 overflow-y-auto signova-scroll grid gap-2 content-start"
      :class="
        store.activeDatasetId === 'how2sign'
          ? isCompact
            ? 'p-2.5 grid-cols-1'
            : 'p-4 grid-cols-1 md:grid-cols-2'
          : isCompact
            ? 'p-2.5 grid-cols-2 sm:grid-cols-3'
            : 'p-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
      "
    >
      <article
        v-for="entry in paginatedEntries"
        :key="entry.id"
        class="rounded-xl border border-theme app-surface-2 hover:border-teal-500/50 transition flex flex-col justify-between gap-2"
        :class="isCompact ? 'p-2.5' : 'p-3'"
      >
        <div class="min-w-0">
          <div class="flex items-center justify-between gap-1.5">
            <span class="font-mono text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded app-surface border border-theme text-teal-400 truncate">
              <template v-if="entry.phonology?.handshape">
                HS: {{ entry.phonology.handshape }}
              </template>
              <template v-else-if="entry.instances">
                {{ entry.instances }} clips
              </template>
              <template v-else-if="entry.durationSec">
                {{ entry.durationSec }}s
              </template>
              <template v-else>
                {{ entry.source }}
              </template>
            </span>

            <span
              v-if="getOfflinePreview(entry)"
              class="inline-flex items-center gap-1 text-[10px] font-semibold shrink-0"
              :class="getOfflinePreview(entry).tier === 'verified' ? 'text-emerald-400' : 'text-teal-400'"
            >
              <CheckCircle2 class="w-3 h-3" />
              <span>&lt;1ms</span>
            </span>
          </div>

          <p
            class="mt-1.5 font-bold text-primary-theme leading-snug break-words"
            :class="entry.kind === 'word' ? 'text-base capitalize' : 'text-sm'"
          >
            {{ entry.english }}
          </p>

          <!-- Instant Offline Ilocano Preview -->
          <p
            v-if="getOfflinePreview(entry)"
            class="mt-0.5 text-xs font-semibold truncate"
            style="color: var(--accent-text)"
          >
            → {{ getOfflinePreview(entry).ilocano }}
          </p>

          <!-- ASL-LEX 2.0 Phonology & Frequency Chips -->
          <div
            v-if="entry.phonology"
            class="mt-1.5 flex flex-wrap gap-1 text-[10px] text-muted-theme"
          >
            <span v-if="entry.lexicalClass" class="px-1.5 py-0.2 rounded app-surface border border-theme">
              {{ entry.lexicalClass }}
            </span>
            <span v-if="entry.phonology.majorLocation" class="px-1.5 py-0.2 rounded app-surface border border-theme">
              {{ entry.phonology.majorLocation }}
            </span>
            <span v-if="entry.phonology.movement && entry.phonology.movement !== 'None'" class="px-1.5 py-0.2 rounded app-surface border border-theme">
              {{ entry.phonology.movement }}
            </span>
            <span v-if="entry.frequency" class="font-mono px-1.5 py-0.2 rounded app-surface border border-theme">
              ★{{ entry.frequency }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            @click="translateEntry(entry)"
            class="flex-1 flex items-center justify-center gap-1.5 rounded-lg font-semibold transition active:scale-95 cursor-pointer"
            :class="isCompact ? 'h-8 text-xs' : 'h-9 text-xs'"
            style="background: var(--accent-soft); color: var(--accent-text)"
          >
            <Languages class="w-3.5 h-3.5" />
            <span>Translate</span>
          </button>

          <button
            v-if="entry.hasVideo"
            type="button"
            @click="store.runAslVideoThroughAi(entry)"
            title="Feed this real ASL-LEX .webm clip silently through MediaPipe AI"
            class="flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 font-semibold transition active:scale-95 cursor-pointer px-2.5"
            :class="isCompact ? 'h-8 text-[11px]' : 'h-9 text-xs'"
          >
            <Cpu class="w-3.5 h-3.5" />
            <span>Video AI</span>
          </button>
        </div>
      </article>
    </div>

    <!-- Pagination Footer -->
    <div
      class="border-t border-theme app-surface-2 flex items-center justify-between gap-2 shrink-0 text-xs text-secondary-theme"
      :class="isCompact ? 'px-3 py-1.5' : 'px-4 py-2'"
    >
      <span>
        Showing {{ paginatedEntries.length }} of {{ filteredEntries.length.toLocaleString() }} entries
        <span class="hidden sm:inline text-muted-theme">
          · {{ store.verifiedCount }} verified + {{ store.lexiconMeta.mappingCount.toLocaleString() }} Kaikki Ilocano terms
        </span>
      </span>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          @click="page = Math.max(1, page - 1)"
          :disabled="page <= 1"
          class="flex items-center justify-center w-8 h-8 rounded-lg border border-theme app-surface text-primary-theme disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft class="w-4 h-4" />
        </button>
        <span class="font-mono text-xs px-1">
          {{ page }} / {{ totalPages }}
        </span>
        <button
          type="button"
          @click="page = Math.min(totalPages, page + 1)"
          :disabled="page >= totalPages"
          class="flex items-center justify-center w-8 h-8 rounded-lg border border-theme app-surface text-primary-theme disabled:opacity-40 cursor-pointer"
        >
          <ChevronRight class="w-4 h-4" />
        </button>
      </div>
    </div>
  </section>
</template>
