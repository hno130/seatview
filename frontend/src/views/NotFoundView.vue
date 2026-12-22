<script setup>
import BaseButton from '@/components/common/BaseButton.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';
</script>

<template>
  <main class="page missing">
    <section class="box">
      <VvsMascot state="empty" :width="280" alt="" />
      <h1>페이지를 찾지 못했어요</h1>
      <p>주소가 바뀌었거나 없는 페이지예요.</p>
      <BaseButton size="md" :to="{ name: 'performances' }">공연 목록으로</BaseButton>
    </section>
  </main>
</template>

<style scoped>
.missing {
  max-width: 560px;
  padding: 64px 24px;
}
.box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 48px 28px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  text-align: center;
}
.box h1 { margin: 8px 0 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
.box p { margin: 0 0 8px; color: var(--color-text-sub); }
</style>
