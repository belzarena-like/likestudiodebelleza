/** Gallery page: category filter, thumbnails and lightbox. */

import { renderFilterTabs } from '../../src/ui/components/filter-tabs.js';

const ALL = 'Todos';
const FOLDERS = [
  { category: 'Cejas Femeninas', path: 'cejasFemininas/cejas_femininas', images: 13, videos: 0 },
  { category: 'Cejas Masculinas', path: 'cejasMasculinas/cejas_masculinas', images: 4, videos: 0 },
  { category: 'Micro Capilar', path: 'microCapilar/micropigmentacion-capilar-like', images: 8, videos: 5 },
];

const files = (folder, count, extension) =>
  Array.from({ length: count }, (_, i) => `assets/imgs/${folder.path} (${i + 1}).${extension}`);

const items = FOLDERS.flatMap((folder) => [
  ...files(folder, folder.images, 'jpeg').map((src) => ({ category: folder.category, src, poster: src })),
  ...files(folder, folder.videos, 'mp4').map((src) => ({
    category: folder.category, src, poster: src.replace('.mp4', '.jpeg'), isVideo: true,
  })),
]);

const grid = document.getElementById('gallery-grid');
const lightbox = document.getElementById('lightbox');
const lightboxContent = document.getElementById('lightbox-content');

function thumbnail(item) {
  const play = item.isVideo
    ? '<span class="gallery-play"><svg class="icon" aria-hidden="true"><use href="assets/icons.svg#play"></use></svg></span>'
    : '';
  const label = `${item.isVideo ? 'Ver vídeo' : 'Ampliar foto'}: ${item.category}`;
  return `
    <button class="gallery-item" type="button" data-index="${items.indexOf(item)}" aria-label="${label}">
      <img src="${item.poster}" alt="" loading="lazy" />${play}
    </button>`;
}

function show(category) {
  grid.innerHTML = items
    .filter((item) => category === ALL || item.category === category)
    .map(thumbnail)
    .join('');

  const url = new URL(window.location.href);
  if (category === ALL) url.searchParams.delete('cat');
  else url.searchParams.set('cat', category);
  window.history.replaceState({}, '', url);
}

grid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-index]');
  if (!button) return;
  const item = items[button.dataset.index];
  lightboxContent.innerHTML = item.isVideo
    ? `<video src="${item.src}" controls autoplay></video>`
    : `<img src="${item.src}" alt="${item.category}" />`;
  lightbox.showModal();
});

lightbox.addEventListener('click', (event) => {
  if (event.target === lightbox) lightbox.close();
});

// Emptying it also stops the video.
lightbox.addEventListener('close', () => { lightboxContent.innerHTML = ''; });

renderFilterTabs(
  document.getElementById('gallery-filter'),
  [ALL, ...FOLDERS.map((folder) => folder.category)],
  new URLSearchParams(window.location.search).get('cat') || ALL,
  show,
);
