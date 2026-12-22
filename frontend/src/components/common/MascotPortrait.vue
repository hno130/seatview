<script setup>
import view from '@/assets/mascot/char-view.svg';
import venue from '@/assets/mascot/char-venue.svg';
import seat from '@/assets/mascot/char-seat.svg';

const portraits = { view, venue, seat };

defineProps({
  character: { type: String, required: true },
});
</script>

<template>
  <span class="portrait" aria-hidden="true">
    <img :src="portraits[character]" alt="" />
  </span>
</template>

<style scoped>
.portrait {
  display: inline-grid;
  flex: none;
  place-items: center;
  inline-size: var(--mascot-size, 48px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 48% 36%, #fff7ef, #f1c7c9);
  box-shadow: inset 0 0 0 1px rgb(255 246 239 / 0.48);
}
.portrait img {
  display: block;
  width: 66%;
  height: 76%;
  object-fit: contain;
}
</style>
