/* Replay: интерактив сайта.
   Каталог (категории, поиск, избранное), корзина, окно входа, анимации при прокрутке. */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = matchMedia('(min-width: 1100px)');

  // Избранное и корзина живут в памяти браузера. Пароль и почта не сохраняются нигде.
  const store = {
    get(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* приватный режим: просто без памяти */ }
    },
  };

  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ---------- Всплывающие подсказки ---------- */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3400);
  }

  /* ---------- Открыть и закрыть слой (вход, корзина) ---------- */
  function showLayer(el) {
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
  }
  function hideLayer(el) {
    el.classList.remove('open');
    const done = () => { if (!el.classList.contains('open')) el.hidden = true; };
    if (reduceMotion) done(); else setTimeout(done, 460);
  }

  /* ---------- Каталог ---------- */
  const cards = $$('.card');
  const empty = $('.empty');
  const statusEl = $('.cat-status');
  const catsBox = $('.cats');
  const catBtns = $$('.cats button');
  const search = $('#searchInput');
  const clearBtn = $('.search-clear');
  let currentCat = 'all';

  const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  const cardText = new Map(cards.map((c) => [c, norm([
    $('.card-title', c).textContent, $('.card-desc', c).textContent, $('img', c).alt,
  ].join(' '))]));

  function applyFilter(animate = true) {
    const q = norm(search.value);
    const words = q ? q.split(' ') : [];
    let shown = 0;
    cards.forEach((card) => {
      const inCat = currentCat === 'all' || card.dataset.cats.split(' ').includes(currentCat);
      const match = words.every((w) => cardText.get(card).includes(w));
      const visible = inCat && match;
      card.hidden = !visible;
      if (!visible) return;
      card.classList.add('in');
      if (animate && !reduceMotion) { card.style.setProperty('--k', shown); restart(card, 'enter'); }
      shown += 1;
    });

    empty.hidden = shown > 0;
    if (!shown) {
      $('.empty-title', empty).textContent = q ? `Ничего не нашли по «${search.value.trim()}»` : 'Здесь пока пусто';
      $('.empty-text', empty).textContent = q
        ? 'Проверьте, нет ли опечатки, или посмотрите весь каталог.'
        : 'Новые вещи приходят каждую неделю. Загляните позже или посмотрите весь каталог.';
    }
    statusEl.textContent = shown ? `Показано вещей: ${shown}` : 'Ничего не найдено';
    clearBtn.hidden = !search.value;
  }

  function selectCat(btn, animate = true) {
    currentCat = btn.dataset.cat;
    catBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    catsBox.style.setProperty('--i', catBtns.indexOf(btn));
    applyFilter(animate);
  }

  catBtns.forEach((btn) => btn.addEventListener('click', () => {
    selectCat(btn);
    if (!desktop.matches) btn.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }));

  let searchTimer;
  search.addEventListener('input', () => {
    clearBtn.hidden = !search.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applyFilter(), 140);
  });
  clearBtn.addEventListener('click', () => { search.value = ''; applyFilter(); search.focus(); });
  $('[data-reset]').addEventListener('click', () => { search.value = ''; selectCat(catBtns[0]); });

  $('#searchBtn').addEventListener('click', () => {
    closeNav();
    $('.search').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => search.focus({ preventScroll: true }), reduceMotion ? 0 : 500);
  });

  /* ---------- Избранное ---------- */
  let favs = store.get('replay-favs', null);
  if (!Array.isArray(favs)) favs = ['top-pink']; // как в макете: у розового топа звезда уже красная

  function paintFavs() {
    cards.forEach((card) => {
      const on = favs.includes(card.dataset.id);
      const star = $('.star', card);
      star.setAttribute('aria-pressed', String(on));
      star.setAttribute('aria-label', on ? 'Убрать из избранного' : 'Добавить в избранное');
    });
  }
  cards.forEach((card) => $('.star', card).addEventListener('click', (e) => {
    const id = card.dataset.id;
    const on = !favs.includes(id);
    favs = on ? [...favs, id] : favs.filter((x) => x !== id);
    store.set('replay-favs', favs);
    paintFavs();
    if (!reduceMotion) restart(e.currentTarget, 'pop');
  }));

  /* ---------- Корзина ---------- */
  const products = Object.fromEntries(cards.map((card) => [card.dataset.id, {
    title: $('.card-title', card).textContent.trim(),
    desc: $('.card-desc', card).textContent.trim(),
    price: Number(card.dataset.price),
    img: $('img', card).getAttribute('src'),
  }]));
  let cart = store.get('replay-cart', []);
  if (!Array.isArray(cart)) cart = [];
  cart = cart.filter((id) => products[id]);

  const money = (n) => `${n} тг`; // как в макете: «8000 тг»
  const fab = $('#fab');
  const bagBtn = $('#bagBtn');
  const drawer = $('#drawer');
  const drawerBg = $('#drawerBg');
  const drList = $('#drList');

  function cartItem(id) {
    const p = products[id];
    const li = document.createElement('li');
    li.className = 'dr-item';
    li.dataset.id = id;
    const img = document.createElement('img');
    img.src = p.img; img.alt = ''; img.width = 72; img.height = 88;
    const box = document.createElement('div');
    const h = document.createElement('h3'); h.textContent = p.title;
    const d = document.createElement('p'); d.textContent = p.desc;
    const pr = document.createElement('p'); pr.className = 'dr-price'; pr.textContent = money(p.price);
    box.append(h, d, pr);
    const rm = document.createElement('button');
    rm.type = 'button'; rm.className = 'dr-remove'; rm.textContent = '×';
    rm.setAttribute('aria-label', `Убрать из корзины: ${p.title}`);
    rm.addEventListener('click', () => removeFromCart(id, li));
    li.append(img, box, rm);
    return li;
  }

  function paintCart(bump = false) {
    $$('[data-cart-count]').forEach((badge) => {
      badge.textContent = cart.length;
      badge.hidden = !cart.length;
      if (bump && !reduceMotion) restart(badge, 'bump');
    });
    cards.forEach((card) => {
      const inCart = cart.includes(card.dataset.id);
      const btn = $('.to-cart', card);
      btn.classList.toggle('added', inCart);
      btn.textContent = inCart ? 'В КОРЗИНЕ' : 'В КОРЗИНУ';
      btn.setAttribute('aria-label', inCart
        ? `${products[card.dataset.id].title}: уже в корзине, открыть корзину`
        : `Добавить в корзину: ${products[card.dataset.id].title}`);
    });
    drList.replaceChildren(...cart.map(cartItem));
    $('#drTotal').textContent = money(cart.reduce((sum, id) => sum + products[id].price, 0));
    const isEmpty = !cart.length;
    $('#drEmpty').hidden = !isEmpty;
    $('#drFoot').hidden = isEmpty;
    drList.hidden = isEmpty;
    updateFab();
  }

  function flyToCart(img) {
    if (reduceMotion || !img) return;
    const from = img.getBoundingClientRect();
    const to = bagBtn.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const ghost = document.createElement('img');
    ghost.src = img.currentSrc || img.src;
    ghost.alt = '';
    ghost.className = 'ghost';
    Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.append(ghost);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const anim = ghost.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(.55)`, opacity: 0.95, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: 0.4 },
    ], { duration: 850, easing: 'cubic-bezier(.5, 0, .3, 1)' });
    anim.onfinish = () => {
      ghost.remove();
      bagBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    };
  }

  cards.forEach((card) => $('.to-cart', card).addEventListener('click', () => {
    const id = card.dataset.id;
    if (cart.includes(id)) { openDrawer(); return; }
    cart.push(id);
    store.set('replay-cart', cart);
    flyToCart($('img', card));
    paintCart(true);
    toast(`${products[id].title}: добавили в корзину`);
  }));

  function removeFromCart(id, li) {
    const finish = () => {
      cart = cart.filter((x) => x !== id);
      store.set('replay-cart', cart);
      paintCart(true);
    };
    if (reduceMotion || !li) { finish(); return; }
    li.classList.add('leaving');
    setTimeout(finish, 280);
  }

  let lastFocus = null;
  function openDrawer() {
    toastEl.classList.remove('show');
    closeLogin();
    closeNav();
    lastFocus = document.activeElement;
    showLayer(drawer);
    showLayer(drawerBg);
    document.body.classList.add('lock');
    setTimeout(() => $('.x-btn', drawer).focus(), 60);
  }
  function closeDrawer() {
    if (drawer.hidden) return;
    hideLayer(drawer);
    hideLayer(drawerBg);
    document.body.classList.remove('lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  fab.addEventListener('click', openDrawer);
  bagBtn.addEventListener('click', openDrawer);
  drawerBg.addEventListener('click', closeDrawer);
  $('[data-close-drawer]').addEventListener('click', closeDrawer);
  $('[data-go-catalog]').addEventListener('click', () => {
    closeDrawer();
    $('#catalog').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  $('#orderBtn').addEventListener('click', () => {
    const sum = cart.reduce((s, id) => s + products[id].price, 0);
    const count = cart.length;
    cart = [];
    store.set('replay-cart', cart);
    paintCart();
    closeDrawer();
    toast(`Заказ оформлен: ${count} шт. на ${money(sum)}. Это учебный проект, платить не нужно.`);
  });

  /* ---------- Вход, регистрация, восстановление ---------- */
  const login = $('#login');
  const userBtn = $('#userBtn');
  const form = $('#loginForm');
  const email = $('#lfEmail');
  const pass = $('#lfPass');
  const passLabel = $('.lf-pass-label');
  const err = $('.lf-error');
  const title = $('#loginTitle');
  const submit = $('.lf-submit');
  const regBtn = $('.lf-reg');
  const restBtn = $('.lf-rest');
  const userDot = $('.user-dot');
  let mode = 'login';
  let loggedIn = null; // только на время открытой вкладки

  const MODES = {
    login: { title: 'Авторизация', submit: 'Авторизация', link: ['register', 'Зарегистрироваться'], restore: true, fields: true, ac: 'current-password' },
    register: { title: 'Регистрация', submit: 'Создать аккаунт', link: ['login', 'Уже есть аккаунт? Войти'], restore: false, fields: true, ac: 'new-password' },
    restore: { title: 'Восстановление', submit: 'Отправить', link: ['login', 'Вернуться ко входу'], restore: false, fields: true, noPass: true },
    profile: { title: 'Личный кабинет', submit: 'Выйти', link: null, restore: false, fields: false },
  };

  function setMode(next) {
    mode = next;
    const m = MODES[next];
    title.textContent = m.title;
    submit.textContent = m.submit;
    regBtn.hidden = !m.link;
    if (m.link) { regBtn.dataset.mode = m.link[0]; regBtn.textContent = m.link[1]; }
    restBtn.hidden = !m.restore;
    $('.lf-label', form).hidden = email.hidden = !m.fields;
    passLabel.hidden = pass.hidden = !m.fields || Boolean(m.noPass);
    pass.autocomplete = m.ac || 'off';
    pass.value = '';
    email.classList.remove('bad');
    pass.classList.remove('bad');
    err.classList.toggle('lf-info', next === 'profile');
    err.textContent = next === 'profile' ? `Вы вошли как ${loggedIn}` : '';
  }

  function openLogin() {
    if (!login.hidden) return;
    closeDrawer();
    closeNav();
    setMode(loggedIn ? 'profile' : 'login');
    lastFocus = document.activeElement;
    showLayer(login);
    userBtn.setAttribute('aria-expanded', 'true');
    if (!desktop.matches) document.body.classList.add('lock');
    setTimeout(() => (loggedIn ? submit : email).focus({ preventScroll: true }), 80);
  }
  function closeLogin() {
    if (login.hidden) return;
    hideLayer(login);
    userBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('lock');
  }

  userBtn.addEventListener('click', () => (login.hidden ? openLogin() : closeLogin()));
  $('[data-close-login]').addEventListener('click', () => { closeLogin(); userBtn.focus({ preventScroll: true }); });
  regBtn.addEventListener('click', () => { setMode(regBtn.dataset.mode); email.focus(); });
  restBtn.addEventListener('click', () => { setMode('restore'); email.focus(); });
  document.addEventListener('pointerdown', (e) => {
    if (!login.hidden && !login.contains(e.target) && !userBtn.contains(e.target)) closeLogin();
  });

  function fail(field, text) {
    field.classList.add('bad');
    err.textContent = text;
    if (!reduceMotion) restart(login, 'shake');
    field.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (mode === 'profile') {
      loggedIn = null;
      userDot.hidden = true;
      closeLogin();
      toast('Вы вышли из аккаунта');
      return;
    }
    email.classList.remove('bad');
    pass.classList.remove('bad');
    const mail = email.value.trim();
    const pw = pass.value;
    if (!mail) return fail(email, 'Введите эл. почту');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return fail(email, 'В почте ошибка. Пример: name@mail.kz');
    if (mode !== 'restore' && !pw) return fail(pass, 'Введите пароль');
    if (mode !== 'restore' && pw.length < 6) return fail(pass, 'Пароль не короче 6 символов');

    pass.value = ''; // пароль никуда не уходит и сразу стирается
    err.textContent = '';
    submit.disabled = true;
    const label = submit.textContent;
    submit.textContent = 'Секунду...';
    setTimeout(() => {
      submit.disabled = false;
      submit.textContent = label;
      closeLogin();
      if (mode === 'restore') {
        toast(`Если почта ${mail} есть у нас, пришлём ссылку для нового пароля. Учебный проект: письмо не уйдёт.`);
        return;
      }
      loggedIn = mail;
      userDot.hidden = false;
      toast(mode === 'register'
        ? `Аккаунт ${mail} создан. Учебный проект: данные нигде не сохраняются.`
        : `Вы вошли как ${mail}. Учебный проект: данные нигде не сохраняются.`);
    }, 700);
  });

  /* ---------- Меню на телефоне ---------- */
  const burger = $('#burger');
  const nav = $('#nav');
  function closeNav() {
    nav.classList.remove('open');
    burger.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Открыть меню');
  }
  burger.addEventListener('click', () => {
    const open = !nav.classList.contains('open');
    if (!open) { closeNav(); return; }
    closeLogin();
    nav.classList.add('open');
    burger.classList.add('open');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Закрыть меню');
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) closeNav(); });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!drawer.hidden) closeDrawer();
    else if (!login.hidden) { closeLogin(); userBtn.focus({ preventScroll: true }); }
    else if (nav.classList.contains('open')) { closeNav(); burger.focus(); }
  });

  /* ---------- Прокрутка: шапка, кнопка корзины, активный пункт меню ---------- */
  const header = $('.header');
  const spyLinks = $$('.nav a[data-spy]');
  const spyTargets = ['catalog', 'reviews', 'about'].map((id) => document.getElementById(id));
  const root = document.documentElement;

  function updateFab() { fab.classList.toggle('show', scrollY > 420 || cart.length > 0); }

  function onScroll() {
    const y = scrollY;
    header.classList.toggle('scrolled', y > 8);
    updateFab();
    if (y < 1200) root.style.setProperty('--sy', String(Math.round(y)));
    const line = innerHeight * 0.35;
    let current = 'top';
    spyTargets.forEach((sec) => { if (sec.getBoundingClientRect().top <= line) current = sec.id; });
    if (innerHeight + y >= document.documentElement.scrollHeight - 4) current = 'about';
    spyLinks.forEach((a) => a.classList.toggle('active', a.dataset.spy === current));
  }
  let scrollQueued = false;
  addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; onScroll(); });
  }, { passive: true });
  addEventListener('resize', onScroll);

  /* ---------- Параллакс первого экрана ---------- */
  const hero = $('.hero');
  const visual = $('.hero-visual');
  if (!reduceMotion && matchMedia('(pointer: fine)').matches) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      visual.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
      visual.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
    });
    hero.addEventListener('pointerleave', () => {
      visual.style.setProperty('--mx', '0');
      visual.style.setProperty('--my', '0');
    });
  }

  /* ---------- Появление при прокрутке и счётчик ---------- */
  cards.forEach((card, i) => { card.classList.add('reveal'); card.style.setProperty('--d', i % 4); });
  $$('.rev').forEach((el, i) => el.style.setProperty('--d', i));

  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      io.unobserve(en.target);
    }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    $$('.reveal').forEach((el) => io.observe(el));
    io.observe($('.catalog'));

    const counters = $$('[data-count]');
    counters.forEach((el) => { el.textContent = `0${el.dataset.suffix || ''}`; });
    const cio = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      cio.unobserve(en.target);
      const el = en.target;
      const to = Number(el.dataset.count);
      const suffix = el.dataset.suffix || '';
      const start = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - start) / 1400);
        el.textContent = `${Math.round(to * (1 - (1 - p) ** 3))}${suffix}`;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }), { threshold: 0.6 });
    counters.forEach((el) => cio.observe(el));
  } else {
    $$('.reveal, .catalog').forEach((el) => el.classList.add('in'));
  }

  /* ---------- Старт ---------- */
  paintFavs();
  paintCart();
  applyFilter(false);
  onScroll();
})();
