<template>
  <div role="alert" class="rounded-card border border-rose-200 bg-surface px-6 py-10 text-center">
    <i aria-hidden="true" class="pi pi-exclamation-circle text-2xl text-rose-700"></i>
    <h2 class="mt-3 text-base font-semibold text-text-primary">{{ title }}</h2>
    <p class="mx-auto mt-1 max-w-md text-sm text-text-muted">{{ message }}</p>
    <button type="button" class="portal-primary-action mt-5" @click="$emit('retry')">Try again</button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; message: string }>()
defineEmits<{ retry: [] }>()
</script>
