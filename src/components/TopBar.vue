<script setup>
import { computed } from 'vue'
import {
  Languages,
  Database,
  History,
  Settings,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Contrast,
} from 'lucide-vue-next'
import { useSignovaStore } from '../stores/signovaStore'

const store = useSignovaStore()

const isCompact = computed(() => store.viewportMode === 'dsi-800x480')

const navItems = [
  { id: 'translate', label: 'Translate', icon: Languages },
  { id: 'dataset', label: 'ASL Dataset', icon: Database },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
]

const statusMeta = computed(() => {
  switch (store.pipelineState) {
    case 'speaking':
      return { label: 'Speaking Ilocano', dot: 'bg-teal-400 animate-ping', badge: 'text-teal-300 border-teal-500/40 bg-teal-500/15' }
    case 'translating':
      return { label: 'Translating…', dot: 'bg-cyan-400 animate-pulse', badge: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/15' }
    case 'confirming':
      return { label: 'Recognizing…', dot: 'bg-amber-400 animate-pulse', badge: 'text-amber-300 border-amber-500/40 bg-amber-500/15' }
    case 'tracking':
      return { label: 'Sensor Active', dot: 'bg-emerald-400 animate-pulse', badge: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/15' }
    case 'translated':
      return { label: 'Translated', dot: 'bg-emerald-400', badge: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/15' }
    case 'low_confidence':
      return { label: 'Repeat Sign', dot: 'bg-rose-400 animate-pulse', badge: 'text-rose-300 border-rose-500/40 bg-rose-500/15' }
    case 'paused':
      return { label: 'Paused', dot: 'bg-slate-400', badge: 'text-slate-300 border-slate-500/40 bg-slate-500/15' }
    default:
      return { label: 'Ready', dot: 'bg-teal-400', badge: 'text-teal-300 border-teal-500/35 bg-teal-500/10' }
  }
})

const themeIcon = computed(() => {
  if (store.settings.theme === 'light') return Sun
  if (store.settings.theme === 'high-contrast') return Contrast
  return Moon
})

const themeLabel = computed(() => {
  if (store.settings.theme === 'light') return 'Light'
  if (store.settings.theme === 'high-contrast') return 'High Contrast'
  return 'Dark'
})
</script>

<template>
  <header
    class="app-surface border-b flex items-center justify-between gap-2 shrink-0 select-none"
    :class="isCompact ? 'h-12 px-2.5' : 'h-14 px-4'"
  >
    <!-- Brand -->
    <div class="flex items-center gap-2 min-w-0">
      <div
        class="rounded-xl flex items-center justify-center shrink-0 shadow-sm"
        :class="isCompact ? 'w-8 h-8' : 'w-9 h-9'"
        style="background: linear-gradient(135deg, #0d9488 0%, #14b8a6 100%)"
      >
        <svg viewBox="0 0 28 28" class="w-5 h-5 text-white" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 14V7.5a1.25 1.25 0 0 1 2.5 0V12" />
          <path d="M11.5 11.5V6.5a1.25 1.25 0 0 1 2.5 0V12" />
          <path d="M14 12V8a1.25 1.25 0 0 1 2.5 0v6.5" />
          <path d="M9 13.5l-1.6-1.4a1.2 1.2 0 0 0-1.7 1.7l3.2 4.5A5 5 0 0 0 13 20.5h1a5 5 0 0 0 5-5V12" />
          <path d="M22 9.5a5 5 0 0 1 0 7" stroke-opacity="0.85" />
          <path d="M24.5 7.5a8 8 0 0 1 0 11" stroke-opacity="0.55" />
        </svg>
      </div>
      <div class="leading-tight truncate">
        <div class="flex items-center gap-1.5">
          <span class="font-bold tracking-wide text-primary-theme" :class="isCompact ? 'text-sm' : 'text-base'">
            SIGNOVA
          </span>
          <span
            class="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md border"
            style="background: var(--accent-soft); color: var(--accent-text); border-color: var(--accent)"
          >
            ASL → ILO
          </span>
        </div>
        <p v-if="!isCompact" class="text-[11px] text-secondary-theme truncate">
          ASL-LEX 2.0 · How2Sign · WLASL
        </p>
      </div>
    </div>

    <!-- Primary Touch Navigation -->
    <nav class="flex items-center gap-1" aria-label="Primary Navigation">
      <button
        v-for="item in navItems"
        :key="item.id"
        type="button"
        @click="store.activeTab = item.id"
        class="relative flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-all cursor-pointer active:scale-95"
        :class="[
          isCompact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3.5 text-sm',
          store.activeTab === item.id
            ? 'text-white shadow-sm'
            : 'text-secondary-theme hover:text-primary-theme app-surface-2 border border-transparent hover:border-theme',
        ]"
        :style="
          store.activeTab === item.id
            ? { backgroundColor: 'var(--accent-strong)', color: store.settings.theme === 'high-contrast' ? '#000' : '#fff' }
            : {}
        "
      >
        <component :is="item.icon" class="w-4 h-4" />
        <span :class="isCompact ? 'hidden sm:inline' : ''">{{ item.label }}</span>
        <span
          v-if="item.id === 'dataset' && store.totalDatasetCount > 0 && !isCompact"
          class="text-[10px] font-bold px-1.5 py-0.2 rounded-full"
          :class="
            store.activeTab === 'dataset'
              ? 'bg-black/25 text-current'
              : 'bg-teal-500/20 text-teal-400'
          "
        >
          {{ store.totalDatasetCount.toLocaleString() }}
        </span>
        <span
          v-if="item.id === 'history' && store.history.length > 0"
          class="text-[10px] font-bold px-1.5 py-0.2 rounded-full"
          :class="
            store.activeTab === 'history'
              ? 'bg-black/25 text-current'
              : 'bg-teal-500/20 text-teal-400'
          "
        >
          {{ store.history.length }}
        </span>
      </button>
    </nav>

    <!-- Status Pill + Quick Controls -->
    <div class="flex items-center gap-1.5 shrink-0">
      <div
        class="hidden md:flex items-center gap-2 rounded-full border font-medium"
        :class="[statusMeta.badge, isCompact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1 text-xs']"
      >
        <span class="relative flex h-2 w-2">
          <span class="relative inline-flex rounded-full h-2 w-2" :class="statusMeta.dot"></span>
        </span>
        <span class="whitespace-nowrap">{{ statusMeta.label }}</span>
      </div>

      <button
        type="button"
        @click="store.toggleMute"
        :title="store.settings.muted ? 'Unmute Speech Output' : 'Mute Speech Output'"
        class="flex items-center justify-center rounded-xl border border-theme app-surface-2 transition active:scale-95 cursor-pointer"
        :class="[
          isCompact ? 'w-9 h-9' : 'w-10 h-10',
          store.settings.muted ? 'text-rose-400 border-rose-500/40' : 'text-primary-theme',
        ]"
      >
        <VolumeX v-if="store.settings.muted" class="w-4 h-4" />
        <Volume2 v-else class="w-4 h-4" />
      </button>

      <button
        type="button"
        @click="store.cycleTheme"
        :title="`Switch Theme (Current: ${themeLabel})`"
        class="flex items-center justify-center rounded-xl border border-theme app-surface-2 text-primary-theme transition active:scale-95 cursor-pointer"
        :class="isCompact ? 'w-9 h-9' : 'w-10 h-10'"
      >
        <component :is="themeIcon" class="w-4 h-4" />
      </button>
    </div>
  </header>
</template>
