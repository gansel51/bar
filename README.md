# The Tipsy Griffin - Cocktail Menu

Welcome to **The Tipsy Griffin**, a curated collection of cocktail recipes, spirits, and bar menus. This repository contains the source code for a web-based cocktail menu, showcasing classic cocktails, seasonal creations, spirits lists, and homebrewing recipes.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Getting Started](#getting-started)
- [Updating the Menu](#updating-the-menu)
- [License](#license)

## Overview

The Tipsy Griffin is designed to provide a digital menu for visits to Griffin's Apartment.

## Features

- **Responsive Design**: Optimized for desktop and mobile devices.
- **Curated Content**: Includes detailed lists of spirits, cocktails, and brewing recipes.
- **Easy Navigation**: Intuitive links to different sections of the menu.


## Getting Started

The pages load their data with JavaScript, so view them through a local server rather than opening the files directly:

```bash
git clone https://github.com/gansel51/bar.git
cd bar
python3 -m http.server 8000 --directory docs
```

Then open http://localhost:8000. Merging to `main` publishes `docs/` to https://griffinansel.com/bar/.

## Updating the Menu

Edit the JSON in `docs/assets/`. The pages and home page counts update themselves.

| File | Pages |
| --- | --- |
| `recipes.json` | Classic and seasonal cocktails |
| `spirits.json` | Spirits list |
| `beverages.json` | Beer and wine |
| `brews.json` | Homebrewing |

**Add a cocktail** by copying an entry in `recipes.json`. Its key is also its link, such as `classics.html#paper-plane`.

- `menu`: the page it appears on (`classics` or `seasonal`)
- `type`: the heading it goes under on the classics page (see `COCKTAIL_TYPES` in `docs/app.js`)

**Mark anything as out** by adding `"available": false` to it. Guests see it dimmed and marked "(out)". On the classics and spirits pages they can also hide it. Remove the line when it is back in stock.

The shopping list (`shop.html`) is still edited by hand and is not linked from the menu.

## License
This project is licensed under the MIT License. Feel free to use, modify, and distribute the code as needed.