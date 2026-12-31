/** Shared behaviour of the public pages: footer and scroll reveal. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var footer = document.querySelector('footer.footer');
  if (footer && !footer.children.length) {
    footer.innerHTML =
      '<p>&copy; ' + new Date().getFullYear() + ' LIKE STUDIO ACADEMY, SOCIEDAD LIMITADA</p>' +
      '<nav aria-label="Pie de página">' +
      '<a class="text-link" href="reserva.html">Reservar cita</a>' +
      '<a class="text-link" href="index.html#contact">Contacto</a>' +
      '<a class="text-link" href="aviso-legal.html">Aviso legal</a>' +
      '</nav>';
  }

  var reveals = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    reveals.forEach(function (node) { node.classList.add('is-visible'); });
    return;
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08 });
  reveals.forEach(function (node) { observer.observe(node); });
})();
