/**
 * Filter tabs - Row of buttons where exactly one is active
 */

import { escapeHtml } from '../../core/utils.js';

/**
 * @param {HTMLElement} container
 * @param {string[]} options
 * @param {string} initial - Option selected at first
 * @param {(option: string) => void} onSelect - Also called with the initial option
 */
export function renderFilterTabs(container, options, initial, onSelect) {
  container.innerHTML = options
    .map((option) => `<button type="button">${escapeHtml(option)}</button>`)
    .join('');
  const buttons = [...container.children];

  function select(option) {
    buttons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(options[index] === option));
    });
    onSelect(option);
  }

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(options[index]));
  });
  select(options.includes(initial) ? initial : options[0]);
}
