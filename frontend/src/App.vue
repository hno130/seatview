<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from '@/components/common/AppHeader.vue';
import StepBar from '@/components/common/StepBar.vue';
import ToastHost from '@/components/common/ToastHost.vue';
import ChatLauncher from '@/components/chat/ChatLauncher.vue';

const route = useRoute();
const step = computed(() => route.meta.step ?? (route.name === 'reservations' && route.query.done ? 5 : null));
</script>

<template>
  <AppHeader />
  <StepBar v-if="step" :current="step" />
  <RouterView />
  <ChatLauncher v-if="!route.meta.hideChat" />
  <ToastHost />
</template>
