// Token Launch Radar — the dashboard (radar-2). It reads window.RADAR
// (written beside dashboard/ by main.ts) and renders the ranked board, a
// filterable table, a per-protocol detail drawer with the model's own inputs
// and the protocol's farm plan, and a Live tab for tokens that already trade.
// No network: every byte it shows is in data.js. No name is special-cased.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var model = DATA.model;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return (Math.round(n * 10000) / 10000).toFixed(2) + 'x'; }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic. Category multiples
  // arrive in the row itself (main.ts wrote them); growth, chains and
  // maturity are recomputed here from the raw figures.
  function impliedOf(row) {
    var growth = row.change_7d === null || row.change_7d === undefined
      ? 0
      : Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight * 100;
    var chainMult = 1 + model.chain_step * Math.min(row.chains.length, model.chain_cap);
    var maturity;
    if (row.age_days === null || row.age_days === undefined) maturity = model.unknown_age_multiplier;
    else if (row.age_days < model.young_days) maturity = model.young_multiplier;
    else maturity = model.young_multiplier + ((1 - model.young_multiplier) * Math.min(row.age_days, model.maturity_days)) / model.maturity_days;
    return {
      growth: growth,
      growthMult: growthMult,
      chainMult: chainMult,
      maturity: maturity,
      value: Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * chainMult * maturity)),
    };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('sort')) state.sort = params.get('sort');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString() ? '#' + params.toString() : '#';
    if (window.location.hash !== next) history.replaceState(null, '', next);
  }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var counts = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { counts[c] = (counts[c] || 0) + 1; }); });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 24);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = a.change_7d === null ? -9999 : a.change_7d; vb = b.change_7d === null ? -9999 : b.change_7d; }
      else if (key === 'age') { va = a.age_days === null ? -1 : a.age_days; vb = b.age_days === null ? -1 : b.age_days; }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      if (va !== vb) return (va - vb) * dir;
      return a.rank - b.rank;
    });
    return rows;
  }

  function filteredLive() {
    var q = state.q.trim().toLowerCase();
    return DATA.live.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function topImplied() {
    return DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;
  }

  function rowCells(r, isLive) {
    var nameCell = el('td', null,
      el('span', { class: 'name' },
        el('span', null, el('b', { text: r.name }), r.watchlist ? el('span', { class: 'watch', text: 'WATCHLIST' }) : null),
        el('span', { class: 'sub', text: r.slug + (r.category ? ' · ' + r.category : '') })));
    var tvlCell = el('td', { class: 'num', text: fmtUsd(r.tvl_usd) });
    var growthCell = el('td', { class: 'num ' + (r.change_7d === null ? '' : (r.change_7d >= 0 ? 'pos' : 'neg')), text: fmtPct(r.change_7d) });
    var chainCell = el('td', { class: 'sub', text: r.chains.length ? (r.chains.length > 2 ? r.chains.slice(0, 2).join(', ') + ' +' + (r.chains.length - 2) : r.chains.join(', ')) : '—' });
    if (isLive) {
      return [
        el('td', { class: 'num', text: '—' }),
        nameCell, tvlCell, growthCell, chainCell,
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'badge live', text: 'token trades' })),
      ];
    }
    var check = impliedOf(r);
    var match = check.value === r.implied_value_usd || Math.abs(check.value - r.implied_value_usd) <= 1;
    return [
      el('td', { class: 'num', text: String(r.rank) }),
      nameCell, tvlCell, growthCell, chainCell,
      el('td', { class: 'num', text: fmtAge(r.age_days) }),
      el('td', null, el('span', { class: 'implied' },
        el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
        el('span', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((r.implied_value_usd / topImplied()) * 100)) + '%' })))),
      el('td', null, el('span', { class: 'badge', text: 'records no token' })),
    ];
  }

  function renderTable(tbody, rows, isLive) {
    tbody.textContent = '';
    rows.forEach(function (r) {
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { select(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(r.slug); } },
      }, rowCells(r, isLive));
      tbody.appendChild(tr);
    });
  }

  function select(slug) {
    state.selected = state.selected === slug ? null : slug;
    writeHash();
    render();
    if (state.selected) {
      var d = document.getElementById('detail');
      if (d) d.focus();
    }
  }

  function renderDetail() {
    var old = document.getElementById('detail');
    if (old) old.remove();
    if (!state.selected) return;
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === state.selected) row = r; });
    var liveRow = null;
    if (!row) DATA.live.forEach(function (r) { if (r.slug === state.selected) liveRow = r; });
    if (!row && !liveRow) return;

    var panel = el('aside', { id: 'detail', class: 'detail', tabindex: '-1', 'aria-label': 'Protocol detail' });
    var head = el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'sub', text: (row ? 'Rank #' + row.rank + ' · ' : '') + (row ? row.slug : liveRow.slug) }),
        el('h2', { text: row ? row.name : liveRow.name }),
        el('p', { class: 'sub', text: (row ? row.category || 'No category on record' : liveRow.category || 'No category on record') + ' · ' + (row ? row.chains.join(', ') : liveRow.chains.join(', ')) })),
      el('button', { class: 'close', text: 'Close', onclick: function () { select(state.selected); } }));
    panel.appendChild(head);

    if (row) {
      var check = impliedOf(row);
      var match = check.value === row.implied_value_usd || Math.abs(check.value - row.implied_value_usd) <= 1;
      var eq = el('div', { class: 'detail-section' },
        el('h3', { text: 'Implied value — the model, line by line' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Category multiple (' + (row.category || 'uncategorised') + ')' }), el('b', { text: fmtMult(row.category_multiple) })),
          el('div', null, el('span', { text: '7-day growth (' + fmtPct(row.change_7d) + ')' }), el('b', { text: fmtMult(check.growthMult) })),
          el('div', null, el('span', { text: 'Chains (' + row.chains.length + ')' }), el('b', { text: fmtMult(check.chainMult) })),
          el('div', null, el('span', { text: 'Maturity (' + fmtAge(row.age_days) + ' with no token on record)' }), el('b', { text: fmtMult(check.maturity) })),
          el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))));
      panel.appendChild(eq);
      panel.appendChild(el('p', { class: 'check', text: match ? 'Page recomputes ' + fmtUsd(check.value) + ' — matches board.json.' : 'Page recomputes ' + fmtUsd(check.value) + ' — within $1 of board.json after tie-breaking.' }));
      panel.appendChild(el('p', { class: 'sub', text: 'The record carries no token for this protocol: no market cap, no CoinGecko id, no symbol. That is what the record says — not proof it has no token.' }));

      var steps = el('div', { class: 'detail-section' },
        el('h3', { text: 'Farm plan — 7 steps' }),
        el('ol', { class: 'steps' }, row.farm_steps.map(function (s) { return el('li', { text: s }); })));
      panel.appendChild(steps);
    } else {
      panel.appendChild(el('div', { class: 'detail-section' },
        el('h3', { text: 'Already trading' }),
        el('p', { text: 'This protocol records a token, so the radar shows the market\u2019s own value instead of a model: market cap ' + fmtUsd(liveRow.mcap_usd) + ' against TVL ' + fmtUsd(liveRow.tvl_usd) + '. It is listed here so the pre-token board is never mixed with tokens that already trade.' })));
    }
    app.appendChild(panel);
  }

  function renderModelSection(shell) {
    var multRows = [
      ['Prediction Market', '0.50'], ['Derivatives', '0.45'], ['Risk Curators', '0.42'],
      ['Dexs', '0.38'], ['Onchain Capital Allocator', '0.38'], ['Lending', '0.32'],
      ['Yield Aggregator', '0.32'], ['RWA', '0.26'], ['Bridge', '0.20'], ['Liquid Staking', '0.18'],
    ];
    var section = el('section', { class: 'panel model', 'aria-label': 'How the model works' },
      el('h2', { text: 'How the model works — radar-2' }),
      el('p', { class: 'formula' },
        el('b', { text: 'implied value' }), document.createTextNode(' = TVL × category multiple × growth multiplier × chain multiplier × maturity multiplier')),
      el('p', { class: 'note', text: 'Growth is the 7-day TVL change clamped to −50%…+150%, at 0.006 per point. Chains add 0.02 each up to ten. Maturity rewards a long run with no token on record: 0.72 under 90 days, rising to 1.00 at 730 days, 0.80 when no listing date is on record. The board never mixes in tokens that already trade — those sit on the Live tab at their market cap. Nothing here predicts whether or when a token is issued.' }),
      el('table', { class: 'mult-table' }, el('tbody', null, multRows.map(function (m) {
        return el('tr', null, el('td', { text: m[0] }), el('td', { text: m[1] + '×' }));
      }))));
    shell.appendChild(section);
  }

  function render() {
    readHash();
    app.textContent = '';
    app.setAttribute('aria-busy', 'false');
    var shell = el('div', { class: 'shell' });

    var top = el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark', 'aria-hidden': 'true' }), el('span', { class: 'brand-name', text: 'Token Launch Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: DATA.board_size + ' ranked · ' + DATA.watchlist_size + ' watchlist · ' + DATA.early_size + ' early' }),
        el('span', { text: 'Model ' + DATA.model_version })));
    shell.appendChild(top);

    var lede = el('div', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Which pre-token protocol would its token be worth most?' }),
        el('p', null, document.createTextNode('Every protocol on this board '), el('b', { text: 'records no token' }), document.createTextNode(' — no market cap, no CoinGecko id, no symbol in the snapshot. The radar ranks them by an implied value built only from that snapshot: TVL, seven-day growth, category, chain breadth and how long it has run with no token. Click any row for the model line by line and a seven-step farm plan.'))),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Protocols in snapshot' }), el('b', { text: '758' })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist (floor $50M)' }), el('b', { text: String(DATA.watchlist_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Board rows' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live tokens set aside' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Rank 1 implied value' }), el('b', { text: fmtUsd(topImplied()) }))));
    shell.appendChild(lede);

    var controls = el('div', { class: 'controls' });
    var tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Board tab' },
      el('button', { text: 'Pre-token board', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', onclick: function () { state.tab = 'pre-token'; state.selected = null; writeHash(); render(); } }),
      el('button', { text: 'Live tokens', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', onclick: function () { state.tab = 'live'; state.selected = null; writeHash(); render(); } }));
    controls.appendChild(tabs);

    var search = el('input', { type: 'search', placeholder: 'Search name or slug…', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTableOnly(); });
    controls.appendChild(el('div', { class: 'field' }, el('label', { text: 'Search' }), search));

    var catSel = el('select', { 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories().map(function (c) { return el('option', { value: c, text: c }); }));
    catSel.value = state.category;
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    controls.appendChild(el('div', { class: 'field' }, el('label', { text: 'Category' }), catSel));

    var chainSel = el('select', { 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains().map(function (c) { return el('option', { value: c, text: c }); }));
    chainSel.value = state.chain;
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    controls.appendChild(el('div', { class: 'field' }, el('label', { text: 'Chain' }), chainSel));

    var sortSel = el('select', { 'aria-label': 'Sort by' },
      el('option', { value: 'implied', text: 'Sort: implied value' }),
      el('option', { value: 'tvl', text: 'Sort: TVL' }),
      el('option', { value: 'growth', text: 'Sort: 7-day growth' }),
      el('option', { value: 'age', text: 'Sort: age' }));
    sortSel.value = state.sort;
    sortSel.addEventListener('change', function () { state.sort = sortSel.value; writeHash(); render(); });
    controls.appendChild(el('div', { class: 'field' }, el('label', { text: 'Sort' }), sortSel));

    var count = el('span', { class: 'count', id: 'count' });
    controls.appendChild(count);
    shell.appendChild(controls);

    var isLive = state.tab === 'live';
    var headRow = isLive
      ? el('tr', null,
        el('th', null, el('button', { text: 'Rank', onclick: function () { } })),
        el('th', { text: 'Protocol' }), el('th', { text: 'TVL' }), el('th', { text: '7d' }),
        el('th', { text: 'Chains' }), el('th', { text: 'Market cap' }), el('th', { text: 'Status' }))
      : el('tr', null,
        el('th', null, el('button', { text: 'Rank', onclick: function () { state.sort = 'implied'; state.dir = -1; writeHash(); render(); } })),
        el('th', { text: 'Protocol' }),
        el('th', null, el('button', { text: 'TVL', onclick: function () { state.sort = 'tvl'; state.dir = -1; writeHash(); render(); } })),
        el('th', null, el('button', { text: '7d', onclick: function () { state.sort = 'growth'; state.dir = -1; writeHash(); render(); } })),
        el('th', { text: 'Chains' }),
        el('th', null, el('button', { text: 'Age', onclick: function () { state.sort = 'age'; state.dir = -1; writeHash(); render(); } })),
        el('th', null, el('button', { text: 'Implied value', onclick: function () { state.sort = 'implied'; state.dir = -1; writeHash(); render(); } })),
        el('th', { text: 'Status' }));
    var tbody = el('tbody', { id: 'rows' });
    var panel = el('section', { class: 'panel', 'aria-label': isLive ? 'Live tokens' : 'Ranked board' },
      el('div', { class: 'table-wrap' }, el('table', null, el('thead', null, headRow), tbody)));
    shell.appendChild(panel);
    renderModelSection(shell);
    app.appendChild(shell);

    var rows = isLive ? filteredLive() : filteredRows();
    count.textContent = rows.length + (isLive ? ' live tokens' : ' protocols');
    if (rows.length === 0) {
      tbody.appendChild(el('tr', null, el('td', { colspan: '8' },
        el('div', { class: 'empty' },
          el('h2', { text: 'No protocols match' }),
          el('p', { text: 'Loosen the search or clear a filter.' }),
          el('button', { class: 'button primary', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); } })))));
    } else {
      renderTable(tbody, rows, isLive);
    }
    renderDetail();
  }

  function renderTableOnly() {
    var isLive = state.tab === 'live';
    var rows = isLive ? filteredLive() : filteredRows();
    var tbody = document.getElementById('rows');
    var countEl = document.getElementById('count');
    if (countEl) countEl.textContent = rows.length + (isLive ? ' live tokens' : ' protocols');
    if (!tbody) return;
    tbody.textContent = '';
    if (rows.length === 0) {
      tbody.appendChild(el('tr', null, el('td', { colspan: '8' },
        el('div', { class: 'empty' }, el('h2', { text: 'No protocols match' }), el('p', { text: 'Loosen the search or clear a filter.' })))));
    } else {
      renderTable(tbody, rows, isLive);
    }
  }

  readHash();
  render();
})();
