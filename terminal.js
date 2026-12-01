(() => {
  const body = document.body;
  const ROOT = body.dataset.root || './';
  const term = document.getElementById('term');
  const form = document.getElementById('prompt');
  const input = document.getElementById('cmd-input');
  const nav = document.querySelector('.tabs');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  document.querySelectorAll('.year').forEach((el) => { el.textContent = new Date().getFullYear(); });

  // ---------- prompt input: grows with its text; the real caret stays at the end, under the block cursor ----------
  const toEnd = () => { const n = input.value.length; input.setSelectionRange(n, n); };
  const fit = () => { input.style.width = input.value.length + 'ch'; toEnd(); };
  input.addEventListener('input', fit);
  ['focus', 'mousedown', 'mouseup', 'click', 'select', 'keyup', 'beforeinput'].forEach((ev) =>
    input.addEventListener(ev, () => { toEnd(); requestAnimationFrame(toEnd); }));
  form.addEventListener('click', () => input.focus({ preventScroll: true }));

  const PS1 = form.querySelector('.ps1').innerHTML;

  // CRT refresh band + flicker: decorative layers inside the screen (see .crt-roll in terminal.css
  // for why they aren't fixed to the window).
  const screenEl = document.querySelector('.screen');
  for (const cls of ['crt-roll', 'crt-flicker']) {
    const layer = document.createElement('div');
    layer.className = cls;
    layer.setAttribute('aria-hidden', 'true');
    screenEl.append(layer);
  }

  // Belt and braces for the "page never scrolls" rule in the CSS: anchor jumps or focus changes
  // could still nudge the page itself, which would slide the fixed top bar off the content. Undo any nudge.
  const unscrollPage = () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); };
  window.addEventListener('scroll', unscrollPage, { passive: true });

  // Note: in Safari 26, after closing a tab (which removes the tab bar row), Safari's toolbar blur can
  // stay sized for the old, taller toolbar and smear the top of the page until the mouse moves over
  // it. That's a Safari bug: it happens on other sites too (e.g. github.com) and can't be fixed from here.

  // The top bar is position: fixed (so Safari 26 treats it as a header). Keep the space reserved
  // for it equal to its real height, which changes when its tabs wrap on narrow screens.
  const topbar = document.querySelector('.topbar');
  const setTopbarHeight = () => document.documentElement.style.setProperty('--topbar-h', topbar.offsetHeight + 'px');
  setTopbarHeight();
  if ('ResizeObserver' in window) new ResizeObserver(setTopbarHeight).observe(topbar);

  // ---------- screens ----------
  // Every <section data-name> is one screen. Exactly one command's output shows at a time.
  const views = [...term.querySelectorAll('section.block[data-name]')];
  views.forEach((v) => { const t = v.querySelector('.typed'); t.dataset.text = t.textContent; });
  const defaultView = views[0];
  const navLinks = [...nav.querySelectorAll('a[data-run]')];

  // ---------- accessibility ----------
  // Name each screen for screen readers, and hide the decorative "guest@cfs:~$" prompts from them
  // (the command itself is still read).
  views.forEach((v) => v.setAttribute('aria-label', v.dataset.desc || v.dataset.cmd));
  term.querySelectorAll('.cmd .ps1').forEach((el) => el.setAttribute('aria-hidden', 'true'));

  // Announce each new screen politely, since content changes without a page load.
  const live = document.createElement('div');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  document.body.append(live);
  let announceTimer;
  function announce(block) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const cmd = block.querySelector('.typed')?.textContent || '';
      // Read the output without decorative bits (icons, prompts) that are hidden from screen readers.
      const copy = block.querySelector('.out')?.cloneNode(true);
      copy?.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
      // Join text pieces with spaces, so separate lines and columns don't run together.
      const parts = [];
      if (copy) {
        const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) parts.push(walker.currentNode.nodeValue);
      }
      const text = parts.join(' ').replace(/\s+/g, ' ').replace(/\s+([.,:;!?])/g, '$1').trim();
      live.textContent = `${cmd}: ${text}`.slice(0, 300);
    }, 450);
  }

  // Keyboard users who activate a command land in its output, so Tab continues through it.
  function focusOutput() {
    const block = term.querySelector('section.block.active, .dyn');
    if (!block) return;
    block.setAttribute('tabindex', '-1');
    block.focus({ preventScroll: true });
  }

  // "Skip to content" link (hidden until focused with the keyboard).
  const skipLink = document.createElement('a');
  skipLink.className = 'skip-link';
  skipLink.href = '#term';
  skipLink.textContent = 'Skip to content';
  skipLink.addEventListener('click', (e) => { e.preventDefault(); focusOutput(); });
  document.body.prepend(skipLink);

  function clearScreen() {
    views.forEach((v) => v.classList.remove('active', 'typing'));
    term.querySelectorAll('.dyn').forEach((d) => d.remove());
  }

  // Restart the "print" animation so new output draws down the screen.
  function reprint(block) {
    block.classList.remove('print');
    void block.offsetWidth;
    block.classList.add('print');
  }

  function markNav(cmd) {
    const c = (cmd || '').toLowerCase();
    navLinks.forEach((a) => {
      const on = a.dataset.run.toLowerCase() === c;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function showView(view, typed, { push = true, silent = false } = {}) {
    clearScreen();
    const t = view.querySelector('.typed');
    t.textContent = typed || t.dataset.text;
    view.classList.add('active');
    reprint(view);
    markNav(view.dataset.cmd);
    if (!silent) announce(view);
    if (push) history.pushState(null, '', view === defaultView ? location.pathname + location.search : '#' + view.id);
    term.scrollTop = 0;
    unscrollPage();
  }

  // A screen for commands that aren't one of the page's sections (help, errors, ls, ...).
  function printBlock(line) {
    clearScreen();
    const block = document.createElement('section');
    block.className = 'block dyn';
    const echo = document.createElement('p');
    echo.className = 'cmd';
    echo.innerHTML = '<span class="ps1" aria-hidden="true">' + PS1 + '</span> <span class="typed"></span>';
    echo.querySelector('.typed').textContent = line;
    block.append(echo);
    term.insertBefore(block, form);
    reprint(block);
    markNav(line);
    announce(block);
    term.scrollTop = 0;
    return block;
  }
  const out = (html) => {
    const div = document.createElement('div');
    div.className = 'out';
    div.innerHTML = html;
    return div;
  };
  const cmdLink = (c) => `<a href="#" data-run="${esc(c)}">${esc(c)}</a>`;

  function go(block, href) {
    block.append(out('<p class="dim">…</p>'));
    setTimeout(() => { location.href = href; }, reduceMotion ? 0 : 150);
  }

  // ---------- commands ----------
  const viewByCmd = (c) => views.find((v) => v.dataset.cmd.toLowerCase() === c);
  const viewByName = (n) => views.find((v) => v.dataset.name === n);
  const isExternal = (a) => !a.getAttribute('href').startsWith('#');
  const linkByCmd = (c) => navLinks.find((a) => a.dataset.run.toLowerCase() === c && isExternal(a));
  const linkByName = (n) => navLinks.find((a) => a.dataset.name === n && isExternal(a));
  const siteRoutes = { home: ROOT, apps: ROOT + '#apps', support: ROOT + '#support' };
  const aliases = {
    '?': 'help', man: 'help', vim: 'exit', emacs: 'exit', logout: 'exit',
    contact: 'support', email: 'support', readme: 'about', welcome: 'home', motd: 'home', '~': 'home',
  };

  function helpList() {
    const rows = new Map();
    views.forEach((v) => rows.set(v.dataset.cmd, v.dataset.desc));
    navLinks.forEach((a) => { if (a.dataset.desc && !rows.has(a.dataset.run)) rows.set(a.dataset.run, a.dataset.desc); });
    const firstApp = term.querySelector('.ls .name[data-run]');
    if (firstApp) rows.set(firstApp.dataset.run, 'open an app');
    else rows.set('cd ~', 'all apps');
    rows.set('ls', 'list files');
    rows.set('clear', 'clear the screen');
    return out('<dl class="menu">' + [...rows].map(([c, d]) => `<dt>${cmdLink(c)}</dt><dd>${esc(d)}</dd>`).join('') + '</dl>');
  }

  const builtins = {
    help: helpList,
    whoami: () => out('<p>guest</p>'),
    pwd: () => out(`<p>${esc(form.querySelector('.path').textContent.replace('~', '/home/guest'))}</p>`),
    date: () => out(`<p>${esc(new Date().toString())}</p>`),
    echo: (args) => out(`<p>${esc(args.join(' '))}</p>`),
    sudo: () => out('<p class="err">guest is not in the sudoers file. This incident will be reported.</p>'),
    exit: () => out(`<p>there is no escape. try ${cmdLink('help')}.</p>`),
  };

  function ls(line, arg) {
    if (arg && arg !== '.' && arg !== './') {
      const dir = arg.replace(/\/+$/, '');
      if (dir === 'apps' || dir === '~/apps') {
        const appsView = viewByName('apps');
        return appsView ? showView(appsView, line) : go(printBlock(line), siteRoutes.apps);
      }
      return printBlock(line).append(out(`<p class="err">ls: ${esc(arg)}: No such file or directory</p>`));
    }
    const files = new Map();
    [...views.map((v) => v.dataset.cmd), ...navLinks.map((a) => a.dataset.run)].forEach((c) => {
      const m = /^(?:cat|ls) (\S+)$/i.exec(c);
      if (m && !files.has(m[1])) files.set(m[1], c);
    });
    const list = [...files].map(([f, c]) => `<a href="#" data-run="${esc(c)}">${esc(f)}</a>`).join('');
    printBlock(line).append(out(`<p class="files">${list}</p>`));
  }

  async function cd(line, arg) {
    arg = (arg || '~').replace(/\/+$/, '').toLowerCase() || '/';
    const atRoot = ROOT === './';
    if (arg === '.') return;
    if (arg === '~' || arg === '/' || (arg === '..' && atRoot)) {
      return atRoot ? showView(defaultView, line) : go(printBlock(line), ROOT);
    }
    // App pages live in ~/apps/<app>, so ".." from an app (or its privacy page) is the app list.
    if (arg === '..') return go(printBlock(line), ROOT + '#apps');
    const slug = arg.replace(/^(~\/|\.\.\/)+/, '').replace(/^apps\//, '').replace(/[^a-z0-9-]/g, '');
    if (slug === 'apps') {
      const appsView = viewByName('apps');
      return appsView ? showView(appsView, line) : go(printBlock(line), ROOT + '#apps');
    }
    const block = printBlock(line);
    const sub = linkByName(slug);
    if (sub) return go(block, sub.getAttribute('href'));
    if (!slug) return block.append(out(`<p class="err">cd: no such directory: ${esc(arg)}</p>`));
    const href = ROOT + slug + '/';
    try {
      const res = await fetch(href, { method: 'HEAD' });
      if (!res.ok) return block.append(out(`<p class="err">cd: no such app: ${esc(slug)}</p>`));
    } catch { /* offline or file:// — just try it */ }
    go(block, href);
  }

  // ---------- easter egg: the site compiles itself from source ----------
  //   make / make all      a quick, scrolling fake build log
  //   make install         the build, then where to really get the apps
  //   make clean           delete the build
  //   ./configure [&& make ...]
  //   make <anything else> "No rule to make target", like the real thing
  const pick = (list, n) => [...list].sort(() => Math.random() - 0.5).slice(0, n);
  const WARNINGS = [
    "unused variable 'free_time' [-Wunused-variable]",
    "implicit declaration of function 'coffee' [-Wimplicit-function-declaration]",
    "'weekend' may be used uninitialized [-Wmaybe-uninitialized]",
    "comparison is always true: 'sleep < needed' [-Wtautological-compare]",
    "'meetings' is deprecated [-Wdeprecated-declarations]",
    "control reaches end of non-void function 'side_project' [-Wreturn-type]",
  ];

  // Apps to "build": the ls listing on the home page, or this app on its own pages.
  function appEntries() {
    const rows = [...term.querySelectorAll('section.block[data-name] .ls li')].map((li) => ({
      name: li.querySelector('.name').textContent.replace(/\/$/, ''),
      href: li.querySelector('.name').getAttribute('href'),
      store: li.querySelector('.link')?.getAttribute('href'),
    }));
    if (rows.length) return rows;
    const slug = form.querySelector('.path').textContent.replace(/^~\/?/, '').replace(/^apps\//, '');
    if (!slug) return [];
    const store = [...term.querySelectorAll('section.block[data-name] a')].find((a) => /app store/i.test(a.textContent));
    return [{ name: slug, href: ROOT + slug + '/', store: store?.getAttribute('href') }];
  }

  // Print lines one at a time, like a real build scrolling past.
  async function printLines(block, lines) {
    const box = out('');
    box.classList.add('build');
    block.append(box);
    for (const [cls, html, delay] of lines) {
      if (!block.isConnected) return false; // another command replaced the screen
      const p = document.createElement('p');
      if (cls) p.className = cls;
      p.innerHTML = html;
      box.append(p);
      if (term.scrollHeight > term.clientHeight) term.scrollTop = term.scrollHeight;
      if (!reduceMotion) await sleep(delay ?? 40 + Math.random() * 90);
    }
    return true;
  }

  function buildLines() {
    const apps = appEntries();
    const lines = [
      ['dim', 'mkdir -p build', 20],
      ['', '  CC     welcome.o'],
      ...apps.map((a) => ['', `  CC     apps/${esc(a.name)}.o`]),
      ['', '  CC     terminal.o'],
      ['', '  CC     crt_glow.o'],
    ];
    const warnings = pick(WARNINGS, 2);
    lines.splice(3, 0, ['warn', `warning: ${esc(warnings[0])}`, 160]);
    lines.push(['warn', `warning: ${esc(warnings[1])}`, 160]);
    lines.push(['', '  LD     compiled-from-source', 260]);
    return { lines, apps, warnings: warnings.length };
  }

  async function make(line, target, configure) {
    const block = printBlock(line);
    const started = performance.now();

    if (configure) {
      const ok = await printLines(block, [
        ['', 'checking for a terminal... yes'],
        ['', 'checking for coffee... yes'],
        ['', 'checking for free time... <span class="warn">no</span>'],
        ['', 'checking whether the developer is awake... mostly'],
        ['', 'configure: creating Makefile', 200],
      ]);
      if (!ok) return;
      if (target === null) {
        block.append(out(`<p>now run ${cmdLink('make')}.</p>`));
        return;
      }
    }

    if (target === 'clean') {
      await printLines(block, [
        ['', '  RM     build/*.o'],
        ['', '  RM     compiled-from-source'],
        ['dim', `nothing left. run ${cmdLink('make')} to build it again.`],
      ]);
      return;
    }
    if (target !== 'all' && target !== 'install') {
      block.append(out(`<p class="err">make: *** No rule to make target '${esc(target)}'.  Stop.</p>`));
      return;
    }

    const { lines, apps, warnings } = buildLines();
    if (!(await printLines(block, lines))) return;
    const secs = ((performance.now() - started) / 1000).toFixed(2);
    if (!(await printLines(block, [
      ['ok-line', `✔ compiled from source in ${secs}s — 0 errors, ${warnings} warnings, 0 middlemen`, 0],
    ]))) return;

    if (target === 'install') {
      const store = apps.map((a) =>
        `<p>  ${esc(a.name)}  <a href="${esc(a.store || a.href)}">${a.store ? '[app store]' : '[details]'}</a></p>`).join('');
      await printLines(block, [
        ['', '  INSTALL  /Applications', 300],
        ['err', 'install: permission denied (this is a website).', 300],
      ]);
      if (block.isConnected) block.append(out(`<p>get the real thing instead:</p>${store}`));
    } else {
      block.append(out(`<p class="dim">try ${cmdLink('make install')}</p>`));
    }
  }

  // ---------- easter egg: view the actual source this site was compiled from ----------
  //   source / view-source / cat index.html   this page's real HTML
  //   cat terminal.js / cat terminal.css       the script and styles
  const SOURCE_FILES = {
    'index.html': () => location.pathname,
    'terminal.js': () => ROOT + 'terminal.js',
    'terminal.css': () => ROOT + 'terminal.css',
  };

  // Light syntax coloring on already-escaped text. Only touches the file's own (escaped) characters,
  // never the <span> markup it adds, because the file's < and " are escaped to &lt; and &quot;.
  function highlight(escaped, name) {
    let s = escaped;
    if (name.endsWith('.html')) {
      s = s.replace(/=&quot;(.*?)&quot;/g, '=<span class="a">&quot;$1&quot;</span>');
      s = s.replace(/(&lt;\/?)([a-zA-Z][\w-]*)/g, '$1<span class="t">$2</span>');
      s = s.replace(/&lt;!--[\s\S]*?--&gt;/g, (m) => `<span class="c">${m}</span>`);
    } else {
      s = s.replace(/\/\*[\s\S]*?\*\//g, (m) => `<span class="c">${m}</span>`);
      s = s.replace(/(^|\n)(\s*)(\/\/[^\n]*)/g, '$1$2<span class="c">$3</span>');
    }
    return s;
  }

  async function viewSource(line, name) {
    const block = printBlock(line);
    let text;
    try {
      const res = await fetch(SOURCE_FILES[name](), { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      text = await res.text();
    } catch {
      if (block.isConnected) block.append(out(`<p class="err">${esc(name)}: can't read the source right now</p>`));
      return;
    }
    if (!block.isConnected) return; // another command replaced the screen meanwhile
    const count = text.replace(/\s+$/, '').split('\n').length;
    block.append(out(
      `<p class="dim">// ${esc(name)}: ${count} lines. the actual source this page was compiled from.</p>` +
      `<pre class="source"><code>${highlight(esc(text.replace(/\s+$/, '')), name)}</code></pre>` +
      (name === 'index.html' ? `<p class="dim">also: ${cmdLink('cat terminal.js')}  ${cmdLink('cat terminal.css')}</p>` : '')
    ));
  }

  const hist = [];
  let histIdx = 0;

  function run(raw) {
    const line = raw.trim();
    if (!line) return;
    hist.push(line);
    histIdx = hist.length;
    const lower = line.toLowerCase().replace(/\s+/g, ' ');
    const [first, ...args] = lower.split(' ');

    // 1. A screen on this page, by its command: "ls apps/", "cat readme.md", ...
    let view = viewByCmd(lower) || viewByCmd(lower + '/');
    if (view) return showView(view, line);
    // 2. A screen on another page, by its command: "cat privacy.md" from an app page.
    const link = linkByCmd(lower);
    if (link) return go(printBlock(line), link.getAttribute('href'));

    if (first === 'clear' || first === 'cls') { clearScreen(); markNav(null); return; }
    if (first === 'cd' || first === 'open') return cd(line, args[0]);
    if (first === 'ls') return ls(line, args[0]);
    if (first === 'make') return make(line, args[0] || 'all', false);
    if (first === './configure' || first === 'configure') {
      // "./configure", "./configure && make", "./configure && make install"
      const m = /&&\s*make(?:\s+(\S+))?/.exec(lower);
      return make(line, m ? (m[1] || 'all') : null, true);
    }
    if (first === 'source' || first === 'view-source' || first === 'view-source:' || lower === 'view source') {
      return viewSource(line, 'index.html');
    }
    if (first === 'cat' && SOURCE_FILES[args[0]]) return viewSource(line, args[0]);
    if (first === 'cat') {
      return printBlock(line).append(out(`<p class="err">cat: ${esc(args[0] || '')}: No such file or directory</p><p class="dim">try ${cmdLink('ls')}</p>`));
    }

    // 3. Plain names: "apps", "support", "privacy", "home", ...
    const name = aliases[first] || first;
    view = viewByName(name);
    if (view) return showView(view, line);
    const byName = linkByName(name);
    if (byName) return go(printBlock(line), byName.getAttribute('href'));
    if (siteRoutes[name]) return go(printBlock(line), siteRoutes[name]);

    const block = printBlock(line);
    if (builtins[name]) block.append(builtins[name](args));
    else block.append(out(`<p class="err">command not found: ${esc(first)}</p><p class="dim">try ${cmdLink('help')}</p>`));
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value;
    input.value = '';
    fit();
    run(v);
  });

  const completions = () => [
    ...views.map((v) => v.dataset.cmd),
    ...navLinks.map((a) => a.dataset.run),
    ...views.map((v) => v.dataset.name),
    ...Object.keys(builtins), 'cd', 'ls', 'clear',
  ];

  input.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
    } else if (e.key === 'ArrowUp' && hist.length) {
      e.preventDefault();
      histIdx = Math.max(0, histIdx - 1);
      input.value = hist[histIdx];
      fit();
    } else if (e.key === 'ArrowDown' && hist.length) {
      e.preventDefault();
      histIdx = Math.min(hist.length, histIdx + 1);
      input.value = hist[histIdx] || '';
      fit();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const v = input.value.toLowerCase();
      if (!v) return;
      const match = [...new Set(completions())].filter((c) => c.toLowerCase().startsWith(v)).sort((a, b) => a.length - b.length);
      if (match.length) { input.value = match[0]; fit(); }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      clearScreen();
      markNav(null);
    }
  });

  // ---------- mouse: clicking a command types it into the prompt, then runs it ----------
  let busy = false;
  async function typeAndRun(cmd) {
    if (busy) return;
    busy = true;
    skip = true;
    input.value = '';
    if (!reduceMotion) {
      for (const ch of cmd) { input.value += ch; fit(); await sleep(16 + Math.random() * 16); }
      await sleep(120);
    }
    input.value = '';
    fit();
    busy = false;
    run(cmd);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-run]');
    // Let cmd/ctrl/shift-click open real links in a new tab as usual.
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const fromKeyboard = e.detail === 0; // Enter on a focused link, not a mouse click
    if (finePointer && !fromKeyboard) input.focus({ preventScroll: true });
    typeAndRun(a.dataset.run).then(() => { if (fromKeyboard) focusOutput(); });
  });

  // Clicking empty space in the terminal focuses the prompt (desktop only).
  term.addEventListener('click', (e) => {
    if (!finePointer || e.target.closest('a, button, input') || getSelection().toString()) return;
    input.focus({ preventScroll: true });
  });

  // Back / forward buttons move between screens.
  const hashView = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    return (id && views.find((v) => v.id === id)) || null;
  };
  window.addEventListener('popstate', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && !hashView()) return; // an in-page anchor (like #term), not a screen
    skip = true;
    showView(hashView() || defaultView, null, { push: false });
  });

  // When the browser restores this page from its back/forward cache, it comes back exactly as it
  // was left, often mid-way through a "cd app-one" that was leaving the page. Redraw the screen
  // that matches the URL instead.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    skip = true;
    busy = false;
    input.value = '';
    fit();
    showView(hashView() || defaultView, null, { push: false });
    form.classList.add('shown');
  });

  // ---------- intro: show one screen; type its command on the first visit ----------
  let skip = false;
  async function intro() {
    const target = hashView();
    const view = target || defaultView;
    showView(view, null, { push: false, silent: true });

    let typedBefore = false;
    try { typedBefore = sessionStorage.getItem('cfs-typed') === '1'; sessionStorage.setItem('cfs-typed', '1'); } catch {}
    // Skip the typing in a background tab: timers there are throttled, which would leave the
    // screen half-typed and its output hidden until the tab is looked at.
    if (!target && !typedBefore && !reduceMotion && !document.hidden && !body.hasAttribute('data-static')) {
      const stop = () => { skip = true; };
      window.addEventListener('keydown', stop, { once: true });
      term.addEventListener('pointerdown', stop, { once: true });
      document.addEventListener('visibilitychange', stop, { once: true });
      const t = view.querySelector('.typed');
      view.classList.add('typing');
      t.textContent = '';
      // Let the CRT power-on finish before typing starts.
      await sleep(document.documentElement.classList.contains('power-on') ? 800 : 250);
      for (const ch of t.dataset.text) {
        if (skip) break;
        t.textContent += ch;
        await sleep(40 + Math.random() * 50);
      }
      t.textContent = t.dataset.text;
      if (!skip) await sleep(200);
      view.classList.remove('typing');
      // Only replay the print effect if this screen is still the one showing; the visitor may
      // have clicked elsewhere or pressed back while it was typing.
      if (view.classList.contains('active')) reprint(view);
      window.removeEventListener('keydown', stop);
    }
    form.classList.add('shown');
    if (finePointer) input.focus({ preventScroll: true });
  }
  intro();
})();
