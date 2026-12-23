/* Renders every menu page from the JSON files in assets/. See README.md. */
(function () {
  'use strict';

  const HOUSEPOUR_URL = 'https://oaklandlabs.app/housepour/';

  const NAV = [
    ['index.html', 'Home'],
    ['classics.html', 'Classics'],
    ['seasonal.html', 'Seasonal'],
    ['spirits.html', 'Spirits'],
    ['beer.html', 'Beer & Wine'],
    ['homebrew.html', 'Homebrew'],
  ];

  // Section headings on the classics page, in order: [type in recipes.json, heading].
  const COCKTAIL_TYPES = [
    ['whiskey', 'Whiskey'],
    ['gin', 'Gin'],
    ['rum', 'Rum'],
    ['tequila-mezcal', 'Tequila & Mezcal'],
    ['vodka', 'Vodka'],
    ['brandy', 'Brandy'],
    ['other', 'Other'],
  ];

  const PAGES = {
    home: { file: 'index.html', render: renderHome },
    classics: { file: 'classics.html', render: renderClassics },
    seasonal: { file: 'seasonal.html', render: renderSeasonal },
    spirits: { file: 'spirits.html', render: (root) => renderList(root, 'spirits', true) },
    beer: { file: 'beer.html', render: (root) => renderList(root, 'beverages', false) },
    homebrew: { file: 'homebrew.html', render: renderBrews },
  };

  /* ---------- Helpers ---------- */

  // Children are always inserted as text or nodes, never parsed as HTML.
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    node.append(...children.flat().filter((child) => child != null && child !== false));
    return node;
  }

  const isOut = (item) => item.available === false;
  const outLabel = (item) => isOut(item) && el('span', { class: 'out-label' }, ' (out)');
  const listItems = (items) => items.map((item) => el('li', {}, item));

  // Lowercase and drop accents, so "creme" finds "Crème".
  const normalize = (text) =>
    text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // "3/4 oz Fresh lemon juice" becomes "lemon juice". Garnishes are left out.
  function shortIngredients(ingredients) {
    return ingredients
      .filter((item) => !/garnish|twist|wedge|wheel|cherry|\brim|salt|optional/i.test(item))
      .map((item) =>
        item
          .replace(/\s*\([^)]*\)/g, '')
          .replace(/^[\d\s./-]*(oz|dash(es)?|barspoon)?\s+(?=\S)/i, '')
          .replace(/^fresh /i, ''),
      )
      .join(', ');
  }

  async function load(name) {
    const response = await fetch(`assets/${name}.json`);
    if (!response.ok) throw new Error(`${name}.json returned ${response.status}`);
    return response.json();
  }

  /* ---------- Header and footer ---------- */

  function renderChrome(file) {
    const home = file === 'index.html';
    document.body.prepend(
      el(
        'header',
        { class: home && 'no-logo' },
        // The home page shows the full logo instead.
        !home && el('img', { src: 'images/logo-seal-240.webp', alt: 'The Tipsy Griffin', class: 'seal-logo' }),
        el(
          'nav',
          { 'aria-label': 'Menus' },
          NAV.map(([href, label]) =>
            el('a', { href, class: href === file && 'active', 'aria-current': href === file && 'page' }, label),
          ),
        ),
      ),
    );
    document.body.append(
      el(
        'footer',
        {},
        el('p', {}, 'Please drink responsibly.'),
        el('p', {}, 'Stock your own bar with ', el('a', { href: HOUSEPOUR_URL }, 'Housepour'), ', an app I built.'),
        el('p', {}, `© ${new Date().getFullYear()} Griffin Ansel`),
      ),
    );
  }

  /* ---------- Search and filters ---------- */

  // sections: [{ title, node }]. entries: [{ node, section, text, out }].
  function renderControls(root, sections, entries) {
    let current = null;
    let hidingOut = false;
    const empty = el('p', { class: 'message', role: 'status' });
    const input = el('input', {
      type: 'search', class: 'search-input', placeholder: 'Search', 'aria-label': 'Search this menu', oninput: update,
    });
    const buttons = [null, ...sections].map((section) => ({
      section,
      node: el(
        'button',
        {
          type: 'button',
          class: 'filter-btn',
          onclick: () => {
            current = section;
            update();
          },
        },
        section ? section.title : 'All',
      ),
    }));
    const hideOut =
      entries.some((entry) => entry.out) &&
      el(
        'button',
        {
          type: 'button',
          class: 'filter-btn',
          onclick: () => {
            hidingOut = !hidingOut;
            update();
          },
        },
        'Hide what’s out',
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
          (!current || entry.section === current) &&
          words.every((word) => entry.text.includes(word)) &&
          !(hidingOut && entry.out);
        entry.node.classList.toggle('hidden', !visible);
        if (visible) shown += 1;
      }
      // Hide headings that have nothing left under them, inner groups first.
      for (const { node } of sections) {
        for (const group of [...node.querySelectorAll('.beverage-item'), node]) {
          group.classList.toggle('hidden', !group.querySelector('[data-entry]:not(.hidden)'));
        }
      }
      for (const { section, node } of buttons) setPressed(node, section === current);
      if (hideOut) setPressed(hideOut, hidingOut);
      empty.textContent = shown ? '' : 'Nothing here matches that.';
    }

    root.append(
      el('div', { class: 'controls' }, input, el('div', { class: 'filter-controls' }, buttons.map((b) => b.node), hideOut)),
      empty,
    );
    update();
  }

  /* ---------- Cocktails ---------- */

  // Each drink links to #its-id, which opens the recipe. The links can be shared.
  function drinkEntry(id, recipe) {
    return el(
      'li',
      { class: isOut(recipe) ? 'drink unavailable' : 'drink', 'data-entry': '' },
      el(
        'a',
        { href: `#${id}` },
        el('span', { class: 'drink-name' }, recipe.name, outLabel(recipe)),
        el('span', { class: 'drink-ingredients' }, shortIngredients(recipe.ingredients)),
      ),
    );
  }

  function setUpRecipes(recipes) {
    const body = el('div', {});
    const dialog = el(
      'dialog',
      { 'aria-labelledby': 'recipe-name' },
      body,
      el('button', { type: 'button', class: 'close', onclick: () => dialog.close() }, 'Close'),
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

    function openFromHash() {
      const recipe = recipes.find(([id]) => id === location.hash.slice(1))?.[1];
      if (!recipe) return;
      body.replaceChildren(
        el('h2', { id: 'recipe-name' }, recipe.name, outLabel(recipe)),
        el('p', {}, recipe.description),
        el('ul', { class: 'recipe-ingredients' }, listItems(recipe.ingredients)),
        el('ol', {}, listItems(recipe.instructions)),
      );
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
    window.addEventListener('hashchange', openFromHash);
    openFromHash();
  }

  const loadCocktails = async (menu) =>
    Object.entries(await load('recipes')).filter(([, recipe]) => recipe.menu === menu);

  async function renderClassics(root) {
    const recipes = await loadCocktails('classics');
    const entries = [];
    const sections = COCKTAIL_TYPES.map(([type, title]) => {
      const list = el('ul', { class: 'drinks' });
      const section = { title, node: el('section', {}, el('h2', {}, title), list) };
      for (const [id, recipe] of recipes.filter(([, r]) => r.type === type)) {
        const node = drinkEntry(id, recipe);
        list.append(node);
        entries.push({
          node, section, out: isOut(recipe), text: normalize([recipe.name, ...recipe.ingredients].join(' ')),
        });
      }
      return section;
    });
    renderControls(root, sections, entries);
    root.append(...sections.map((section) => section.node));
    setUpRecipes(recipes);
  }

  async function renderSeasonal(root) {
    const recipes = await loadCocktails('seasonal');
    root.append(el('ul', { class: 'drinks' }, recipes.map(([id, recipe]) => drinkEntry(id, recipe))));
    setUpRecipes(recipes);
  }

  /* ---------- Spirits, beer and wine ---------- */

  async function renderList(root, file, searchable) {
    const entries = [];
    const sections = Object.values(await load(file)).map(({ title, categories }) => {
      const section = { title };
      section.node = el(
        'section',
        { class: 'spirits-category' },
        el('h2', {}, title),
        categories.map((category) =>
          el(
            'div',
            { class: 'beverage-item' },
            el('h3', {}, category.name),
            el(
              'ul',
              {},
              (category.items || []).map((item) => {
                const node = el(
                  'li',
                  { class: isOut(item) && 'unavailable', 'data-entry': '' },
                  item.name, outLabel(item), ' ',
                  el('span', { class: 'beverage-notes' }, item.notes),
                );
                entries.push({
                  node, section, out: isOut(item),
                  text: normalize([title, category.name, item.name, item.notes].join(' ')),
                });
                return node;
              }),
              category.note && el('li', {}, el('a', { href: category.note.href }, category.note.text)),
            ),
          ),
        ),
      );
      return section;
    });
    if (searchable) renderControls(root, sections, entries);
    root.append(...sections.map((section) => section.node));
  }

  /* ---------- Homebrew ---------- */

  async function renderBrews(root) {
    root.append(
      ...Object.entries(await load('brews')).map(([id, brew]) =>
        el(
          'article',
          { id },
          el('h2', {}, brew.name, outLabel(brew)),
          el(
            'p',
            { class: 'brew-facts' },
            [brew.batch, brew.style, `${brew.stats.abv} ABV`, `${brew.stats.ibu} IBU`].join(', '),
          ),
          el('p', {}, brew.description),
          el(
            'details',
            {},
            el('summary', {}, 'How it was made'),
            el('p', {}, `Original gravity ${brew.stats.og}, final gravity ${brew.stats.fg}.`),
            el('ul', { class: 'recipe-ingredients' }, listItems(brew.ingredients)),
            el('ol', {}, listItems(brew.process)),
          ),
        ),
      ),
    );
  }

  /* ---------- Home ---------- */

  async function renderHome() {
    const [recipes, spirits, beverages, brews] = await Promise.all(
      ['recipes', 'spirits', 'beverages', 'brews'].map(load),
    );
    const inStock = (items) => items.filter((item) => !isOut(item)).length;
    const bottles = (data, skip) =>
      Object.values(data)
        .flatMap((section) => section.categories)
        .filter((category) => !skip || !skip.test(category.type))
        .flatMap((category) => category.items || []);
    const onMenu = (menu) => Object.values(recipes).filter((recipe) => recipe.menu === menu);
    const counts = {
      classics: inStock(onMenu('classics')),
      seasonal: inStock(onMenu('seasonal')),
      // Bitters and syrups are on the spirits page but are not spirits.
      spirits: inStock(bottles(spirits, /\b(bitters|syrups)\b/)),
      beer: inStock(bottles(beverages)),
      homebrew: inStock(Object.values(brews)),
    };
    for (const [name, count] of Object.entries(counts)) {
      document.querySelector(`[data-count="${name}"]`).textContent = count;
    }
  }

  /* ---------- Start ---------- */

  const page = PAGES[document.body.dataset.page];
  const root = document.getElementById('menu');
  renderChrome(page.file);
  page.render(root).catch((error) => {
    console.error('Could not load the menu:', error);
    if (root) {
      root.replaceChildren(
        el('p', { class: 'message', role: 'alert' }, 'The menu didn’t load. Refresh the page, or just ask me.'),
      );
    }
  });
})();
