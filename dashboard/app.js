// Token Radar's page (model radar-5): the ranked board, the filters, the
// live-token table and the detail dialog with each row's farm plan. All of
// it renders from window.RADAR, the data script the build writes beside
// this page; there is no fetch and no other data source, so the page a
// reader opens is exactly the board the model computed.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) return;

  // ---- Formatting helpers. Money is shown the way a farmer scans it:
  // billions to two decimals, millions and thousands to one.
  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtUsdExact(n) {
    if (n === null || n === undefined) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function pctClass(n) {
    if (n === null || n === undefined) return 'pct-flat';
    if (n >= 0.05) return 'pct-up';
    if (n <= -0.05) return 'pct-down';
    return 'pct-flat';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return '—';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function chainLabel(chains, max) {
    var shown = chains.slice(0, max).join(', ');
    if (chains.length > max) shown += ' +' + (chains.length - max);
    return shown;
  }

  // ---- Header stat cards and footer: the snapshot's own accounting, so
  // the first thing a reader sees is what the board covers (198 ranked of
  // 758 tracked: 40 watchlist, 138 early radar, 20 above the floor).
  document.getElementById('stat-asof').textContent = R.as_of;
  document.getElementById('stat-board').textContent = String(R.board_size);
  document.getElementById('stat-watchlist').textContent = String(R.watchlist_size);
  document.getElementById('stat-early').textContent = String(R.early_size);
  document.getElementById('stat-above').textContent = String(R.above_floor_size);
  document.getElementById('foot-source').textContent = R.source;
  document.getElementById('foot-asof').textContent = R.as_of;

  // ---- Top 10 farm-first list: rank, name, category, the week's move and
  // the implied value, each row a button into the same detail dialog the
  // board opens, so the shortlist and the board can never disagree.
  var top10 = document.getElementById('top10-list');
  R.rows.slice(0, 10).forEach(function (r) {
    var li = document.createElement('li');
    li.innerHTML =
      '<button class="top10-row" data-slug="' + esc(r.slug) + '">' +
      '<span class="top10-rank">#' + r.rank + '</span>' +
      '<span class="top10-name">' + esc(r.name) +
      (r.watchlist ? ' <span class="badge">watchlist</span>' : '') + '</span>' +
      '<span class="top10-cat">' + esc(r.category || '—') + '</span>' +
      '<span class="top10-change ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + ' 7d</span>' +
      '<span class="top10-value">' + fmtUsdExact(r.implied_value_usd) + '</span>' +
      '</button>';
    top10.appendChild(li);
  });

  // ---- Filter selects, built from the board itself so every option is a
  // category or chain at least one ranked protocol actually has.
  var cats = {}, chains = {};
  R.rows.forEach(function (r) {
    if (r.category) cats[r.category] = (cats[r.category] || 0) + 1;
    r.chains.forEach(function (ch) { chains[ch] = (chains[ch] || 0) + 1; });
  });
  var catSel = document.getElementById('category');
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c;
    o.textContent = c + ' (' + cats[c] + ')';
    catSel.appendChild(o);
  });
  var chainSel = document.getElementById('chain');
  Object.keys(chains).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c;
    o.textContent = c + ' (' + chains[c] + ')';
    chainSel.appendChild(o);
  });

  // ---- Board state, filtering and sorting. The default view is the
  // model's own order — rank ascending, no filter — and every control
  // only ever narrows or re-orders that same 198-row board; nothing is
  // fetched, and no row appears that the model did not rank.
  var state = {
    sort: 'rank',
    dir: 1,
    q: '',
    category: '',
    chain: '',
    watchlistOnly: false
  };
  var body = document.getElementById('board-body');
  var count = document.getElementById('count');
  var empty = document.getElementById('empty');

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (state.watchlistOnly && !r.watchlist) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q &&
          r.name.toLowerCase().indexOf(q) < 0 &&
          r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var av = a[key];
      var bv = b[key];
      // Missing values (an unreported 7d change, an unknown age) always
      // sink to the bottom, whichever direction the column is sorted.
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (Array.isArray(av)) return (av.length - bv.length) * state.dir;
      if (typeof av === 'string') return av.localeCompare(bv) * state.dir;
      return (av - bv) * state.dir;
    });
    return rows;
  }

  var topValue = R.rows.length > 0 ? R.rows[0].implied_value_usd : 1;
  function renderBoard() {
    var rows = visibleRows();
    body.innerHTML = '';
    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.dataset.slug = r.slug;
      tr.tabIndex = 0;
      tr.title = 'Open the farm plan for ' + r.name;
      var range = fmtUsd(r.implied_value_bear_usd) + ' – ' + fmtUsd(r.implied_value_bull_usd);
      var badges = (r.watchlist ? ' <span class="badge">watchlist</span>' : '') +
        (r.rank <= 20 ? ' <span class="badge badge-high">farm first</span>' : '');
      // The bar under the value is the row's share of the #1 value, so the
      // board's shape — a steep head, a long tail — reads at a glance.
      var share = Math.max(1, Math.round((r.implied_value_usd / topValue) * 100));
      tr.innerHTML =
        '<td class="rank">' + r.rank + '</td>' +
        '<td class="name"><span class="row-name">' + esc(r.name) + '</span>' +
        (badges ? '<span class="row-badges">' + badges + '</span>' : '') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(chainLabel(r.chains, 2)) + '</td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="value num">' + fmtUsd(r.implied_value_usd) +
        '<span class="value-bar"><span style="width:' + share + '%"></span></span></td>' +
        '<td class="range num">' + range + '</td>';
      body.appendChild(tr);
    });
    count.textContent = rows.length + ' of ' + R.rows.length + ' protocols' +
      (state.watchlistOnly ? ' · watchlist only' : '') +
      (state.category ? ' · ' + state.category : '') +
      (state.chain ? ' · ' + state.chain : '');
    empty.hidden = rows.length > 0;
  }

  // Clicking a column heading sorts by it; clicking again reverses.
  // Rank starts ascending (the model's order), every other column starts
  // descending, because for TVL, value and range the interesting end is
  // the top. The active heading is marked so the order is never a mystery.
  var sortHeads = document.querySelectorAll('#board-table th[data-sort]');
  function markSort() {
    sortHeads.forEach(function (th) {
      var active = th.dataset.sort === state.sort;
      th.classList.toggle('sorted', active);
      th.setAttribute('aria-sort', active ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
    });
  }
  sortHeads.forEach(function (th) {
    th.addEventListener('click', function () {
      var key = th.dataset.sort;
      if (state.sort === key) {
        state.dir = -state.dir;
      } else {
        state.sort = key;
        state.dir = key === 'rank' || key === 'name' ? 1 : -1;
      }
      markSort();
      renderBoard();
    });
  });
  markSort();
  document.getElementById('q').addEventListener('input', function (e) {
    state.q = e.target.value;
    renderBoard();
  });
  catSel.addEventListener('change', function (e) {
    state.category = e.target.value;
    renderBoard();
  });
  chainSel.addEventListener('change', function (e) {
    state.chain = e.target.value;
    renderBoard();
  });
  document.getElementById('watchlist-only').addEventListener('change', function (e) {
    state.watchlistOnly = e.target.checked;
    renderBoard();
  });

  // ---- Live token view: the market's own numbers for protocols that
  // already trade, rendered once. The mcap/TVL column is the multiple the
  // size curve generalises — reading down it shows why a flat multiple
  // would misprice both ends of the board.
  var liveBody = document.getElementById('live-body');
  R.live.forEach(function (p) {
    var tr = document.createElement('tr');
    tr.innerHTML =
      '<td class="name">' + esc(p.name) + '</td>' +
      '<td>' + esc(p.category || '—') + '</td>' +
      '<td>' + esc(chainLabel(p.chains, 3)) + '</td>' +
      '<td class="num">' + fmtUsd(p.tvl_usd) + '</td>' +
      '<td class="num ' + pctClass(p.change_7d) + '">' + fmtPct(p.change_7d) + '</td>' +
      '<td class="num">' + fmtUsd(p.mcap_usd) + '</td>' +
      '<td class="num">' + (p.mcap_tvl === null ? '—' : p.mcap_tvl.toFixed(3) + '×') + '</td>';
    liveBody.appendChild(tr);
  });

  // ---- Tabs: the pre-token board and the live-token table swap in place.
  // The filters belong to the board, so they hide with it rather than
  // pretending to filter the market's own table.
  var tabPre = document.getElementById('tab-pre');
  var tabLive = document.getElementById('tab-live');
  var boardSection = document.querySelector('.board');
  var liveSection = document.getElementById('live-section');
  var filters = document.querySelector('.filters');
  function showLive(on) {
    tabPre.classList.toggle('active', !on);
    tabLive.classList.toggle('active', on);
    tabPre.setAttribute('aria-selected', String(!on));
    tabLive.setAttribute('aria-selected', String(on));
    boardSection.hidden = on;
    liveSection.hidden = !on;
    filters.style.visibility = on ? 'hidden' : 'visible';
    count.style.visibility = on ? 'hidden' : 'visible';
  }
  tabPre.addEventListener('click', function () { showLive(false); });
  tabLive.addEventListener('click', function () { showLive(true); });

  // ---- Detail dialog.
  var dialog = document.getElementById('detail');
  var detailBody = document.getElementById('detail-body');
  function whyRank(r) {
    // Two plain sentences naming what prices this row, built only from the
    // row's own numbers. Every phrase is gated on the factor it describes,
    // so the text can never claim a factor is "near 1" when it is not:
    // the spike factor is called near-neutral only inside 0.90–1.10, a
    // discount only at 0.90 or below, a lift only at 1.10 or above, and
    // the exact factor is always printed beside the words.
    var spike = r.spike_discount;
    var spikeText;
    if (spike <= 0.9) {
      spikeText = 'its TVL spiked against its category this week, so the spike term discounts it to ×' +
        spike.toFixed(3);
    } else if (spike >= 1.1) {
      spikeText = 'it held its TVL while its category moved, so the spike term lifts it to ×' +
        spike.toFixed(3);
    } else {
      spikeText = 'its own seven-day move (' + fmtPct(r.growth_idio_pct) +
        ' against its category) leaves the spike factor near neutral at ×' + spike.toFixed(3);
    }
    var multipleText;
    if (r.multiple >= 0.2) {
      multipleText = 'a rich curve multiple of ' + r.multiple.toFixed(3) + '× at its size';
    } else if (r.multiple >= 0.08) {
      multipleText = 'a mid curve multiple of ' + r.multiple.toFixed(3) + '× at its size';
    } else if (r.multiple > 0.05) {
      multipleText = 'a modest curve multiple of ' + r.multiple.toFixed(3) + '× at its size';
    } else {
      multipleText = 'a thin curve multiple of ' + r.multiple.toFixed(3) +
        '× — the market pays little per TVL dollar at this scale, and the curve says so';
    }
    return 'Ranked #' + r.rank + ' on ' + fmtUsd(r.tvl_usd) + ' of TVL with ' + multipleText +
      '. This week ' + spikeText + ', and the base case then takes the 40% execution discount.';
  }
  function openDetail(slug) {
    var r = null;
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) { r = R.rows[i]; break; }
    if (!r) return;
    var rangePct = Math.round((r.implied_value_bull_usd - r.implied_value_bear_usd) / r.implied_value_usd * 100);
    var steps = r.farm_steps.map(function (s, i) {
      return '<li><span class="step-n">' + (i + 1) + '.</span> ' + esc(s) + '</li>';
    }).join('');
    var mcapNote = r.mcap_usd ? '<p class="detail-sub">Note: this protocol records a market cap of ' +
      fmtUsd(r.mcap_usd) + ' but no token id, so the watchlist still lists it — the value above is the model’s, not the market’s.</p>' : '';
    // The dialog is deliberately compact above the plan — verdict, why,
    // one grid of factors, one formula line — so the farm steps themselves
    // are on screen when the dialog opens, not below a scroll. The plan is
    // the point of the row; the factors only have to make its rank
    // checkable by hand.
    detailBody.innerHTML =
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="detail-sub">' + esc(r.category || 'No category') + ' · ' + esc(chainLabel(r.chains, 4)) +
      (r.watchlist ? ' · <span class="badge">on the watchlist</span>' : '') +
      (r.rank <= 20 ? ' · <span class="badge badge-high">farm first</span>' : '') + '</p>' +
      '<p class="detail-verdict">' + esc(r.farm_verdict) + '</p>' +
      '<p class="detail-why">' + esc(whyRank(r)) + '</p>' +
      '<dl class="factors">' +
      '<div><dt>TVL</dt><dd>' + fmtUsd(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7d change</dt><dd class="' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</dd></div>' +
      '<div><dt>Own move vs category</dt><dd>' + fmtPct(r.growth_idio_pct) + '</dd></div>' +
      '<div><dt>Age</dt><dd>' + fmtAge(r.age_days) + '</dd></div>' +
      '<div><dt>Curve multiple</dt><dd>' + r.multiple.toFixed(3) + '×</dd></div>' +
      '<div><dt>Curve value</dt><dd>' + fmtUsd(r.curve_value_usd) + '</dd></div>' +
      '<div><dt>Spike factor</dt><dd>×' + r.spike_discount.toFixed(3) + '</dd></div>' +
      '<div><dt>Implied value</dt><dd class="value">' + fmtUsdExact(r.implied_value_usd) + '</dd></div>' +
      '</dl>' +
      '<p class="detail-formula">curve(' + fmtUsd(r.tvl_usd) + ') = ' + fmtUsd(r.curve_value_usd) +
      ' × ' + r.spike_discount.toFixed(3) + ' × 0.60 = ' + fmtUsdExact(r.implied_value_usd) +
      ' · range ' + fmtUsd(r.implied_value_bear_usd) + ' – ' + fmtUsd(r.implied_value_bull_usd) +
      ' (bear ×0.50, bull ×0.70, ±' + rangePct + '%)</p>' + mcapNote +
      '<h3 class="farm-title">Farm plan — 7 steps, costed</h3><ol class="farm">' + steps + '</ol>';
    if (typeof dialog.showModal === 'function') dialog.showModal();
  }
  body.addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (tr && tr.dataset.slug) openDetail(tr.dataset.slug);
  });
  body.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var tr = e.target.closest('tr');
    if (tr && tr.dataset.slug) {
      e.preventDefault();
      openDetail(tr.dataset.slug);
    }
  });
  top10.addEventListener('click', function (e) {
    var b = e.target.closest('[data-slug]');
    if (b) openDetail(b.dataset.slug);
  });

  // First paint: the board in rank order, exactly as the model ranked it.
  renderBoard();
})();
