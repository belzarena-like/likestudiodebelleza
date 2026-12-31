/**
 * Navigation for every page. Fills <header class="topbar"></header>:
 * a top bar on the public site, a sidebar in the admin.
 */
(function () {
  'use strict';

  const WHATSAPP = 'https://api.whatsapp.com/send?phone=34603749744&text=Hola,%20quiero%20reservar%20una%20cita';

  const MENUS = {
    public: {
      root: '',
      brand: 'Like Studio Academy',
      groups: [
        {
          items: [
            { label: 'Inicio', href: 'index.html' },
            { label: 'Servicios', href: 'servicios.html' },
            { label: 'Galería', href: 'gallery.html' },
            { label: 'Academia', href: 'index.html#academy' },
            { label: 'Contacto', href: 'index.html#contact' },
            { label: 'WhatsApp', href: WHATSAPP, external: true },
            { label: 'Reservar cita', href: 'reserva.html', className: 'btn btn-sm' },
          ],
        },
      ],
    },
    admin: {
      root: '../',
      brand: 'Like Studio',
      groups: [
        {
          label: 'Día a día',
          items: [
            { label: 'Agenda', href: 'booking-draft.html', icon: 'calendar' },
            { label: 'Clientes', href: 'clients.html', icon: 'users' },
            { label: 'Sesiones', href: 'sessions.html', icon: 'sparkle' },
            { label: 'Pagos', href: 'payments.html', icon: 'card' },
            { label: 'WhatsApp', href: 'whatsapp-chat.html', icon: 'chat' },
          ],
        },
        {
          label: 'Consentimientos',
          items: [
            {
              label: 'Firmados',
              href: 'index.html',
              icon: 'signature',
              also: ['consent-selector.html', 'consent-form.html', 'consent-view.html'],
            },
            {
              label: 'Plantillas',
              href: 'consent-templates.html',
              icon: 'template',
              also: ['consent-template-editor.html'],
            },
          ],
        },
        {
          label: 'Configuración',
          items: [
            { label: 'Servicios', href: 'services.html', icon: 'list' },
            { label: 'Horario', href: 'working-hours.html', icon: 'clock' },
            { label: 'Automatizaciones', href: 'whatsapp-automations.html', icon: 'bolt' },
            { label: 'Ajustes', href: 'settings.html', icon: 'settings' },
          ],
        },
        {
          label: 'Herramientas',
          items: [
            { label: 'Generador QR', href: 'qr-generator.html', icon: 'qr' },
            { label: 'Vídeos', href: 'videos.html', icon: 'video' },
            { label: 'Formación', href: 'https://academia.likestudiodebelleza.com/academy/like-studio/admin', icon: 'book', external: true },
          ],
        },
      ],
      // Quick access on phones, always at the bottom of the screen.
      tabs: [
        { label: 'Agenda', href: 'booking-draft.html', icon: 'calendar' },
        { label: 'Clientes', href: 'clients.html', icon: 'users' },
        { label: 'Chat', href: 'whatsapp-chat.html', icon: 'chat' },
      ],
      footer: [
        { label: 'Web pública', href: '../index.html', icon: 'globe' },
        { label: 'Cerrar sesión', href: '#', icon: 'logout', action: 'logout' },
      ],
    },
  };

  function icon(name, root) {
    return `<svg class="icon" aria-hidden="true"><use href="${root}assets/icons.svg#${name}"></use></svg>`;
  }

  function link(item, menu, page) {
    const isCurrent = item.href === page || (item.also || []).includes(page);
    const attributes = [
      `href="${item.href}"`,
      item.className ? `class="${item.className}"` : '',
      item.external ? 'target="_blank" rel="noreferrer"' : '',
      item.action ? `data-action="${item.action}"` : '',
      isCurrent ? 'aria-current="page"' : '',
    ];
    return `<a ${attributes.filter(Boolean).join(' ')}>${item.icon ? icon(item.icon, menu.root) : ''}${item.label}</a>`;
  }

  function render(type, header) {
    const menu = MENUS[type];
    const page = window.location.pathname.split('/').pop() || 'index.html';
    const links = (items) => items.map((item) => link(item, menu, page)).join('');

    const groups = menu.groups.map((group) => (group.label
      ? `<div class="menu-group"><p class="menu-group-label">${group.label}</p>${links(group.items)}</div>`
      : links(group.items)));
    const footer = menu.footer ? `<div class="menu-footer">${links(menu.footer)}</div>` : '';

    const tabs = menu.tabs ? `
      <nav class="tabbar" aria-label="Accesos rápidos">
        ${links(menu.tabs)}
        <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu">${icon('menu', menu.root)}Menú</button>
      </nav>` : '';

    header.innerHTML = `
      <a class="brand" href="index.html">
        <img class="brand-logo" src="${menu.root}assets/imgs/logo.png" alt="" />
        <span>${menu.brand}</span>
      </a>
      <button class="menu-toggle btn btn-secondary btn-sm" type="button" aria-expanded="false" aria-controls="site-menu">
        ${icon('menu', menu.root)} Menú
      </button>
      <nav class="menu" id="site-menu" aria-label="Principal">${groups.join('')}${footer}</nav>${tabs}`;

    if (type === 'admin') {
      header.classList.add('is-admin');
      document.body.classList.add('has-sidebar');
    }
    wire(header);
  }

  function wire(header) {
    const toggles = [...header.querySelectorAll('.menu-toggle')];
    const nav = header.querySelector('.menu');

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      toggles.forEach((toggle) => toggle.setAttribute('aria-expanded', String(open)));
    }

    toggles.forEach((toggle) => {
      toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
    });

    nav.addEventListener('click', (event) => {
      const target = event.target.closest('a');
      if (!target) return;
      if (target.dataset.action === 'logout') {
        event.preventDefault();
        window.likestudioAdminLogout();
      }
      setOpen(false);
    });

    document.addEventListener('click', (event) => {
      if (!header.contains(event.target)) setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        toggles.find((toggle) => toggle.offsetParent)?.focus();
      }
    });
  }

  function init() {
    const header = document.querySelector('header.topbar');
    if (!header || header.children.length) return;
    render(window.location.pathname.includes('/admin/') ? 'admin' : 'public', header);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
