/** Services page: category filter and cards. */

import { services } from './services-data.js';
import { escapeHtml } from '../../src/core/utils.js';
import { renderFilterTabs } from '../../src/ui/components/filter-tabs.js';

const grid = document.getElementById('services-grid');
const categories = [...new Set(services.map((service) => service.category))];

function card(service) {
  const description = service.description
    .map((text) => `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`)
    .join('');
  const price = service.price
    ? `${service.price.toLocaleString('es-ES')} €`
    : 'Precio a consultar';

  return `
    <article class="card media-card service-card">
      <img src="${service.image}" alt="" loading="lazy" />
      <div class="media-content">
        <h3>${escapeHtml(service.name)}</h3>
        <div class="service-meta"><span>${service.duration}</span><strong>${price}</strong></div>
        <details><summary>Más información</summary>${description}</details>
        <a class="btn btn-ghost" href="reserva.html">Reservar</a>
      </div>
    </article>`;
}

renderFilterTabs(document.getElementById('services-filter'), categories, categories[0], (category) => {
  grid.innerHTML = services.filter((service) => service.category === category).map(card).join('');
});
