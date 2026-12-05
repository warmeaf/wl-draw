<script setup lang="ts">
interface Props {
  value: string
  size?: 'small' | 'medium' | 'large'
  circle?: boolean
}

type Emits = { 'update:value': [value: string] }

const props = withDefaults(defineProps<Props>(), {
  size: 'small',
  circle: true,
})
const emit = defineEmits<Emits>()

function updateColor(value: string | null) {
  if (value !== null) emit('update:value', value)
}
</script>

<template>
  <n-color-picker :size="props.size" :value="props.value" @update:value="updateColor">
    <template #trigger="{ value: currentValue, onClick, ref: setTriggerRef }">
      <button
        :ref="setTriggerRef"
        type="button"
        class="color-trigger"
        :class="{ 'color-trigger--circle': props.circle }"
        :aria-label="`选择颜色（当前 ${currentValue ?? props.value}）`"
        @click="onClick"
      >
        <span class="color-swatch" :style="{ backgroundColor: currentValue ?? props.value }" />
      </button>
    </template>
  </n-color-picker>
</template>

<style scoped>
.color-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: 6px;
  cursor: pointer;
}

.color-trigger--circle {
  border-radius: 9999px;
}

.color-swatch {
  width: 18px;
  height: 18px;
  border: 1px solid rgb(0 0 0 / 0.12);
  border-radius: 4px;
}

.color-trigger--circle .color-swatch {
  border-radius: 9999px;
}
</style>
