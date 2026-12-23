/* Renders every menu page from the JSON files in assets/. See README.md. */
(function () {
  'use strict';

  const HOUSEPOUR_URL = 'https://oaklandlabs.app/housepour/';

  const NAV = [
    ['index.html', 'Bar Menu'],
    ['beer.html', 'Beer and Wine'],
    ['classics.html', 'Classic Cocktails'],
    ['seasonal.html', 'Seasonal Cocktails'],
    ['pomegranate.html', 'Pomegranate Tasting'],
    ['spirits.html', 'Spirits List'],
    ['homebrew.html', 'Homebrewing'],
  ];

  // Filters are [type in the JSON, button label].
  const PAGES = {
    home: { file: 'index.html', render: renderHome },
    classics: {
      file: 'classics.html',
      render: renderCocktails,
      groupByType: true,
      filters: [
        ['whiskey', 'Whiskey'],
        ['gin', 'Gin'],
        ['rum', 'Rum'],
        ['tequila-mezcal', 'Agave'],
        ['vodka', 'Vodka'],
        ['brandy', 'Brandy'],
        ['other', 'Other'],
      ],
    },
    seasonal: {
      file: 'seasonal.html',
      render: renderCocktails,
      filters: [
        ['whiskey', 'Whiskey'],
        ['gin', 'Gin'],
        ['rum', 'Rum'],
        ['tequila-mezcal', 'Agave'],
      ],
    },
    pomegranate: {
      file: 'pomegranate.html',
      render: renderCocktails,
      filters: [
        ['sherry', 'Sherry'],
        ['spritz', 'Spritz'],
        ['tequila', 'Tequila'],
        ['whiskey', 'Whiskey'],
      ],
    },
    spirits: {
      file: 'spirits.html',
      render: renderList,
      data: 'spirits',
      placeholder: 'Search spirits...',
      filters: [
        ['whiskey', 'Whiskey'],
        ['gin', 'Gin'],
        ['rum', 'Rum'],
        ['tequila-mezcal', 'Agave'],
        ['other', 'Other'],
      ],
    },
    beer: {
      file: 'beer.html',
      render: renderList,
      data: 'beverages',
      placeholder: 'Search drinks...',
      filters: [
        ['beer', 'Beer'],
        ['cider', 'Cider'],
        ['rtd', 'Ready to Drink'],
        ['seltzer', 'Seltzer'],
        ['wine', 'Wine'],
      ],
    },
    homebrew: { file: 'homebrew.html', render: renderBrews },
  };

  /* ---------- Helpers ---------- */

  // Children are always inserted as text or nodes, never parsed as HTML.
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, '');
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    node.append(...children.flat().filter((child) => child != null && child !== false));
    return node;
  }

  const isOut = (item) => item.available === false;
  const outBadge = (item) => isOut(item) && el('span', { class: 'out-badge' }, 'Out');
  const outClass = (item) => (isOut(item) ? ' unavailable' : '');
  const bullets = (items) => el('ul', { class: 'bullet-list' }, items.map((i) => el('li', {}, i)));
  const steps = (items) => el('ol', { class: 'instructions-list' }, items.map((i) => el('li', {}, i)));

  // Lowercase and drop accents, so "creme" finds "Crème".
  const normalize = (text) =>
    text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  async function load(name) {
    const response = await fetch(`assets/${name}.json`);
    if (!response.ok) throw new Error(`${name}.json returned ${response.status}`);
    return response.json();
  }

  /* ---------- Header and footer ---------- */

  function renderChrome(file) {
    const nav = el(
      'nav',
      { 'aria-label': 'Menus' },
      NAV.map(([href, label]) =>
        el('a', { href, class: href === file && 'active', 'aria-current': href === file && 'page' }, label),
      ),
    );
    document.body.prepend(
      el(
        'header',
        { id: 'main-header' },
        el('img', {
          src: 'images/logo-seal-240.webp', alt: 'The Tipsy Griffin', class: 'seal-logo', width: 120, height: 120,
        }),
        nav,
      ),
    );
    // On phones the nav scrolls sideways, so start with the current page in view.
    const active = nav.querySelector('.active');
    if (active) nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;

    document.body.append(
      el(
        'footer',
        {},
        el('p', {}, `© ${new Date().getFullYear()} Griffin Ansel | The Tipsy Griffin`),
        el('p', { class: 'disclaimer' }, 'Please drink responsibly.'),
        el('p', {}, 'Stock your own bar with ', el('a', { href: HOUSEPOUR_URL }, 'Housepour'), ', an app I built.'),
      ),
    );
  }

  /* ---------- Search and filters ---------- */

  // entries: [{ node, types, text, out }]. onChange runs after each update.
  function renderControls(root, page, entries, onChange) {
    const state = { type: 'all', hideOut: false };
    const empty = el('p', { class: 'empty-message', role: 'status' });

    const input = el('input', {
      type: 'search',
      class: 'search-input',
      placeholder: page.placeholder || 'Search cocktails...',
      'aria-label': 'Search this menu',
      oninput: update,
    });

    const buttons = [['all', 'All'], ...page.filters].map(([type, label]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'filter-btn',
          'data-type': type,
          onclick: () => {
            state.type = type;
            update();
          },
        },
        label,
      ),
    );

    const hideOut =
      entries.some((entry) => entry.out) &&
      el(
        'button',
        {
          type: 'button',
          class: 'filter-btn availability-filter',
          onclick: () => {
            state.hideOut = !state.hideOut;
            update();
          },
        },
        'Hide unavailable',
      );

    function setPressed(button, pressed) {
      button.classList.toggle('active', pressed);
      button.setAttribute('aria-pressed', String(pressed));
    }

    function update() {
      const words = normalize(input.value).split(/\s+/).filter(Boolean);
      let shown = 0;
      for (const entry of entries) {
        const visible =
          (state.type === 'all' || entry.types.includes(state.type)) &&
          words.every((word) => entry.text.includes(word)) &&
          !(state.hideOut && entry.out);
        entry.node.classList.toggle('hidden', !visible);
        if (visible) shown += 1;
      }
      buttons.forEach((button) => setPressed(button, button.dataset.type === state.type));
      if (hideOut) setPressed(hideOut, state.hideOut);
      empty.textContent = shown ? '' : 'Nothing on the menu matches that. Try another search or filter.';
      if (onChange) onChange();
    }

    root.append(
      el('div', { class: 'search-bar', role: 'search' }, input),
      el('div', { class: 'filter-controls' }, buttons, hideOut),
      empty,
    );
    update();
  }

  /* ---------- Details popup ---------- */

  // details: { id: () => [nodes] }. Links like classics.html#manhattan open directly.
  function createPopup(details) {
    const body = el('div', { class: 'modal-body' });
    const dialog = el(
      'dialog',
      { class: 'modal-content', 'aria-labelledby': 'modal-title' },
      el('button', { type: 'button', class: 'modal-close', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
      body,
    );
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      const inside =
        event.clientX >= box.left && event.clientX <= box.right &&
        event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) dialog.close();
    });
    dialog.addEventListener('close', () => {
      history.replaceState(null, '', location.pathname + location.search);
    });
    document.body.append(dialog);

    function open(id) {
      body.replaceChildren(...details[id]());
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      history.replaceState(null, '', `#${id}`);
    }

    function openFromHash() {
      const id = location.hash.slice(1);
      if (Object.hasOwn(details, id)) open(id);
    }
    window.addEventListener('hashchange', openFromHash);
    return { open, openFromHash };
  }

  /* ---------- Pages ---------- */

  async function renderCocktails(root, page, menu) {
    const all = await load('recipes');
    const recipes = Object.entries(all).filter(([, recipe]) => recipe.menu === menu);
    if (page.groupByType) {
      const order = page.filters.map(([type]) => type);
      recipes.sort(([, a], [, b]) => order.indexOf(a.type) - order.indexOf(b.type));
    }

    const popup = createPopup(
      Object.fromEntries(
        recipes.map(([id, recipe]) => [
          id,
          () => [
            el('h2', { id: 'modal-title' }, recipe.name, outBadge(recipe)),
            el('p', { class: 'recipe-description' }, recipe.description),
            el('h3', {}, 'Ingredients:'),
            bullets(recipe.ingredients),
            el('h3', {}, 'Instructions:'),
            steps(recipe.instructions),
          ],
        ]),
      ),
    );

    const entries = recipes.map(([id, recipe]) => ({
      types: recipe.type.split(' '),
      text: normalize([recipe.name, ...recipe.ingredients].join(' ')),
      out: isOut(recipe),
      node: el(
        'article',
        { class: `cocktail${outClass(recipe)}` },
        el('span', { class: 'icon', 'aria-hidden': 'true' }, recipe.icon),
        el('h2', {}, recipe.name, outBadge(recipe)),
        el('h3', {}, 'Ingredients:'),
        bullets(recipe.ingredients),
        el('p', {}, recipe.description),
        el(
          'button',
          {
            type: 'button', class: 'btn btn-small',
            'aria-label': `Full recipe: ${recipe.name}`, onclick: () => popup.open(id),
          },
          'Full Recipe',
        ),
      ),
    }));

    renderControls(root, page, entries);
    root.append(el('section', { class: 'cocktail-list' }, entries.map((entry) => entry.node)));
    popup.openFromHash();
  }

  async function renderList(root, page) {
    const data = await load(page.data);
    const entries = [];
    const groups = [];

    const sections = Object.values(data).map((section) => {
      const categories = section.categories.map((category) => {
        const types = category.type.split(' ');
        const add = (node, item, words) => {
          entries.push({
            node, types, out: isOut(item),
            text: normalize([section.title, category.name, ...words].join(' ')),
          });
          return node;
        };
        const items = (category.items || []).map((item) =>
          add(
            el(
              'li',
              { class: outClass(item).trim() || null },
              item.name, ' ',
              el('span', { class: 'beverage-notes' }, item.notes),
              outBadge(item),
            ),
            item,
            [item.name, item.notes],
          ),
        );
        const note =
          category.note &&
          add(
            el('p', {}, el('a', { href: category.note.href }, category.note.text)),
            {},
            [category.note.text],
          );
        const node = el(
          'div', { class: 'beverage-item' },
          el('h3', {}, category.name),
          items.length > 0 && el('ul', {}, items),
          note,
        );
        groups.push(node);
        return node;
      });
      const node = el('section', { class: 'spirits-category' }, el('h2', {}, section.title), categories);
      groups.push(node);
      return node;
    });

    // Hide headings that have nothing left under them.
    renderControls(root, page, entries, () => {
      for (const group of groups) {
        group.classList.toggle('hidden', !group.querySelector('li:not(.hidden), p:not(.hidden)'));
      }
    });
    root.append(...sections);
  }

  function brewStats(stats) {
    return el(
      'div', { class: 'brew-stats' },
      stats.map(([label, value]) =>
        el(
          'div', { class: 'brew-stat' },
          el('div', { class: 'value' }, value),
          el('div', { class: 'label' }, label),
        ),
      ),
    );
  }

  async function renderBrews(root) {
    const brews = Object.entries(await load('brews'));
    const popup = createPopup(
      Object.fromEntries(
        brews.map(([id, brew]) => [
          id,
          () => [
            el('h2', { id: 'modal-title' }, brew.name, outBadge(brew)),
            el('p', {}, brew.batch),
            brewStats([
              ['ABV', brew.stats.abv], ['IBU', brew.stats.ibu], ['OG', brew.stats.og], ['FG', brew.stats.fg],
            ]),
            el('p', { class: 'recipe-description' }, brew.description),
            el('h3', {}, 'Ingredients:'),
            bullets(brew.ingredients),
            el('h3', {}, 'Process:'),
            steps(brew.process),
          ],
        ]),
      ),
    );

    root.append(
      el(
        'div', { class: 'cocktail-list' },
        brews.map(([id, brew]) =>
          el(
            'article', { class: `cocktail${outClass(brew)}` },
            el('span', { class: 'icon', 'aria-hidden': 'true' }, '🍺'),
            el('h2', {}, `${brew.batch}: ${brew.name}`, outBadge(brew)),
            brewStats([
              ['ABV', brew.stats.abv],
              ['IBU', brew.stats.ibu],
              brew.main_hop ? ['Main Hop', brew.main_hop] : ['Main Grain', brew.main_grain],
              ['Style', brew.style],
            ]),
            el('p', {}, brew.description),
            el('div', { class: 'flavor-profile' }, brew.flavor_tags.map((tag) => el('span', { class: 'flavor-tag' }, tag))),
            el(
              'button',
              {
                type: 'button', class: 'btn btn-small',
                'aria-label': `View details: ${brew.name}`, onclick: () => popup.open(id),
              },
              'View Details',
            ),
          ),
        ),
      ),
    );
    popup.openFromHash();
  }

  async function renderHome() {
    const [recipes, spirits, brews] = await Promise.all([load('recipes'), load('spirits'), load('brews')]);
    // Bitters and syrups are on the spirits page but are not spirits.
    const bottles = Object.values(spirits)
      .flatMap((section) => section.categories)
      .filter((category) => !/\b(bitters|syrups)\b/.test(category.type))
      .flatMap((category) => category.items);
    const counts = {
      spirits: bottles.filter((item) => !isOut(item)).length,
      cocktails: Object.values(recipes).filter((item) => !isOut(item)).length,
      brews: Object.keys(brews).length,
    };
    for (const [name, count] of Object.entries(counts)) {
      document.querySelector(`[data-count="${name}"]`).textContent = count;
    }
  }

  /* ---------- Start ---------- */

  const name = document.body.dataset.page;
  const page = PAGES[name];
  const root = document.getElementById('menu');
  renderChrome(page.file);
  page.render(root, page, name).catch((error) => {
    console.error('Could not load the menu:', error);
    if (root) {
      root.replaceChildren(
        el('p', { class: 'empty-message', role: 'alert' }, 'The menu could not be loaded. Please refresh the page, or ask the bartender.'),
      );
    }
  });
})();
