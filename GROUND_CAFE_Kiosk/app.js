/*
 * GROUND CAFE COFFEE inspired — Client layer of the 3-tier kiosk.
 * Menus, orders and statistics come from the Application server (/api); this file
 * only keeps a local copy for rendering. Payment and membership remain mock.
 * No personal member phone number is saved.
 */
(() => {
  'use strict';
  const DEMO_PHONE = '01012345678';
  const STAGES = ['주문접수', '조리중', '조리완료', '전달완료'];
  const CANCELLED = '주문취소';
  const IMG_KEYS = ['americano','cafelatte','vanilla','caramel','mocha','espresso','strawberry','matcha','chocolate','bakery','cheesecake','sandwich','matchacake'];
  const METHODS = [
    { id: '카드', icon: 'credit', name: '신용·체크카드', desc: '일반 카드 결제 시연' },
    { id: '카페 선불카드', icon: 'card', name: '카페 선불카드', desc: '충전 카드 시연' },
    { id: '모바일쿠폰', icon: 'receipt', name: '모바일 쿠폰', desc: '바코드 시연' },
    { id: '간편결제', icon: 'chat', name: '간편결제', desc: '간편결제 시연' },
    { id: '포인트', icon: 'leaf', name: '포인트 결제', desc: '포인트 시연' },
    { id: '기타결제', icon: 'store', name: '기타 결제수단', desc: '시연용 결제' },
  ];
  const fmt = amount => `${Number(amount || 0).toLocaleString('ko-KR')}원`;
  const pad = n => String(n).padStart(2, '0');
  const dayStamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const stamp = d => `${dayStamp(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  // Maintain compatibility with orders saved by earlier versions of this demo.
  const orderTime = order => order.order_time || order.created || '기록 없음';
  const asset = name => `assets/${IMG_KEYS.includes(name) ? name : 'americano'}.jpg`;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const API_BASE = '/api';
  class ApiError extends Error {
    constructor(message, code) { super(message); this.code = code; }
  }
  async function api(path, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(API_BASE + path, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch (_e) { throw new ApiError('서버에 연결할 수 없습니다. 서버가 켜져 있는지 확인해 주세요.', 'NETWORK'); }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(data?.error?.message || '요청을 처리하지 못했습니다.', data?.error?.code);
    return data;
  }
  const db = { orders: [], availability: {} };
  const EMPTY_STATS = { summary: { orderCount: 0, amount: 0, quantity: 0, average: 0 }, daily: [], menus: [], categories: [], hours: [], methods: [] };
  let MENU = [];
  let CATEGORY_ROWS = [];
  let CATEGORIES = ['전체'];
  const refreshCatalog = async () => {
    const [categories, menus] = await Promise.all([api('/categories'), api('/menus')]);
    CATEGORY_ROWS = categories;
    CATEGORIES = ['전체', ...categories.map(c => c.name)];
    MENU = menus;
    db.availability = Object.fromEntries(menus.map(m => [m.id, m.available]));
  };
  const refreshOrders = async () => { db.orders = await api('/admin/orders'); };
  const refreshStats = async () => { state.stats = await api('/admin/stats' + statsQuery()); };
  // 상단 카드 숫자(누적 주문 · 매출 · 전달 완료)도 서버가 DB에서 집계한 값을 받는다. (브라우저에서 더하지 않음)
  const refreshDashboard = async () => { state.dashboard = await api('/admin/dashboard'); state.storeKind = state.dashboard.source || state.storeKind; };
  const refreshAdminData = () => Promise.all([refreshOrders(), refreshDashboard(), state.adminTab === 'stats' ? refreshStats() : refreshCatalog()]);
  const refreshStoreKind = async () => { try { state.storeKind = (await api('/info')).store; } catch (_e) { /* 표시만 못 할 뿐 동작에는 영향 없음 */ } };
  const isMysql = () => state.storeKind === 'mysql';
  const storeLabel = () => isMysql() ? 'MySQL 연동' : state.storeKind === 'memory' ? '메모리 모드 · DB 미연결' : '서버 연결';
  const upsertOrder = order => {
    const i = db.orders.findIndex(o => o.id === order.id);
    if (i >= 0) db.orders[i] = order; else db.orders.unshift(order);
    return order;
  };
  // Runs one server call at a time, so a double tap can't place an order twice.
  async function run(task) {
    if (state.busy) return;
    state.busy = true;
    try { await task(); }
    catch (e) {
      if (state.screen === 'admin') alert(e.message);
      else { notify(e.message); render(); }
    } finally { state.busy = false; }
  }
  const state = {
    screen: 'home', mode: '매장', category: '전체', selectedId: 1, detailOpen:false,
    options: { temp: 'HOT', size: 'G', sugar: '기본', extras:[] }, selectionQty: 1,
    cart: [], memberInput: '', member: false, memberMessage: '',
    method: '카드', lastOrder: null, receiptOpen: false,
    adminTab: 'orders', adminFilter: '전체', adminEditing: null,
    adminOrderSearch: '', adminMenuSearch: '', statsRange:'all', statsFrom:'', statsTo:'',
    lookupId: null, toast: '', busy: false, stats: null, dashboard: null, storeKind: ''
  };
  const icon = (name, size = 22) => {
    const paths = {
      home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-8h6v8"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      back: '<path d="M19 12H5m6 6-6-6 6-6"/>',
      close: '<path d="M18 6 6 18M6 6l12 12"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      minus: '<path d="M5 12h14"/>',
      check: '<path d="M4 12l5 5L20 6"/>',
      trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6M10 10v7m4-7v7"/>',
      cart: '<circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/><path d="M2 3h2l3 13h13l2-10H5"/>',
      coffee: '<path d="M5 8h13v6a6 6 0 0 1-12 0V8zM18 9h2a3 3 0 0 1 0 6h-2M4 21h16"/><path d="M9 2c-3 2 3 3 0 5M14 2c-3 2 3 3 0 5"/>',
      takeout: '<path d="M6 7h12l-1.5 14h-9zM4 7h16M9 7V4h6v3"/>',
      card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
      credit: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
      naver: '<path d="M5 20V4h4l6 9V4h4v16h-4l-6-9v9z"/>',
      chat: '<path d="M21 11c0 5-4 8-9 8a11 11 0 0 1-4-.7L3 21l1.5-5A7.5 7.5 0 0 1 3 11c0-5 4-8 9-8s9 3 9 8z"/>',
      store: '<path d="M3 10h18l-2-7H5zM4 10v11h16V10M9 21v-8h6v8"/>',
      leaf: '<path d="M20 4C11 4 4 9 4 17a3 3 0 0 0 3 3c8 0 13-7 13-16zM5 19c3-5 7-7 12-10"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>',
      clipboard: '<rect x="5" y="4" width="14" height="18" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
      chart: '<path d="M4 20V10m5 10V4m5 16v-7m5 7V8"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      redo: '<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7"/>',
      receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5"/>',
      info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>',
    };
    return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.info}</svg>`;
  };
  const brand = (small = false) => `<div class="brand ${small ? 'brand-small' : ''}" aria-label="그라운드 카페"><div class="brand-type"><span>GROUND CAFE</span></div></div>`;
  const product = () => MENU.find(m => m.id === state.selectedId) || MENU[0];
  const available = id => db.availability[id] !== false;
  const unitPrice = (p, opts) => p.drink ? Math.max(0, p.price + (opts.size === 'T' ? -500 : opts.size === 'V' ? 500 : 0) + ((opts.extras||[]).length*500)) : p.price;
  const countItems = () => state.cart.reduce((t, x) => t + x.qty, 0);
  const cartTotal = () => state.cart.reduce((t, x) => t + x.qty * x.price, 0);
  const cartSpec = x => x.drink ? `${x.temp} / ${x.size === 'T' ? 'S' : x.size === 'V' ? 'L' : 'M'} / 당도 ${x.sugar}${x.extras?.length ? ' / '+x.extras.join(', '):''}` : '기본';
  const matching = p => state.category === '전체' ? true : p.cat === state.category;
  const syncSelected = () => {
    const current = product();
    if (!current || !matching(current) || !available(current.id)) {
      const next = MENU.find(x => matching(x) && available(x.id)) || MENU.find(x => matching(x)) || MENU[0];
      if (next) selectProduct(next.id);
    }
  };
  function selectProduct(id) {
    state.selectedId = id;
    const p = product();
    state.options = { temp: p?.icedOnly ? 'ICE' : 'HOT', size: 'G', sugar: '기본', extras: [] };
    state.selectionQty = 1;
  }
  function addItem() {
    const p = product();
    if (!p || !available(p.id)) return notify('현재 주문할 수 없는 메뉴입니다.');
    const o = { ...state.options, extras:[...(state.options.extras||[])] };
    if (p.icedOnly) o.temp = 'ICE';
    const key = `${p.id}-${p.drink ? `${o.temp}-${o.size}-${o.sugar}-${(o.extras||[]).join('_')}` : 'plain'}`;
    const found = state.cart.find(x => x.key === key);
    if (found) found.qty += state.selectionQty;
    else state.cart.push({ key, menuId: p.id, name: p.name, img: p.img, drink: p.drink,
      temp: o.temp, size: o.size, sugar: o.sugar, extras:[...(o.extras||[])], price: unitPrice(p, o), qty: state.selectionQty });
    state.selectionQty = 1; state.detailOpen = false;
    notify(`${p.name} ${state.cart.find(x => x.key === key).qty}개 장바구니에 담겼어요.`);
    render();
  }
  const subHead = (title, desc, n) => `<div class="sub-heading"><div class="sub-kicker">${String(n).padStart(2, '0')} / GROUND CAFE KIOSK</div><h1>${title}</h1><p>${desc}</p></div>`;
  const steps = active => `<div class="steps">${['메뉴 선택', '멤버십', '주문 확인', '결제'].map((s, i) => `<span class="step ${active === i ? 'active' : ''} ${active > i ? 'passed' : ''}"><i>${active > i ? icon('check', 12) : i + 1}</i>${s}</span>`).join('')}</div>`;
  const demoBadge = () => `<span class="demo-label">${storeLabel()}</span>`;
  const header = () => `<header class="topbar">
    ${brand(true)}
    <div class="top-right"><span class="demo-label">${storeLabel()}</span><button class="small-admin" data-action="history">${icon('receipt',15)} 주문 조회</button><button class="small-admin" data-action="open-admin">${icon('chart',15)} 관리자</button><button class="small-admin" data-action="go-home">${icon('home',16)} 처음으로</button></div>
  </header>`;
  function renderHome() {
    return `<div class="ground-home">
      <div class="ground-hero-copy"><span class="ground-overline">WELCOME TO GROUND CAFE</span>
      <h1>주문 방식을<br/>선택해주세요</h1>
      <p>매장에서 드시거나, 포장 주문을 선택할 수 있어요.</p></div>
      <div class="ground-home-choices">
        <button class="ground-choice" data-action="start" data-mode="매장"><span class="ground-choice-icon">${icon('coffee',35)}</span><strong>For Here</strong><small>매장에서 먹기</small></button>
        <button class="ground-choice" data-action="start" data-mode="포장"><span class="ground-choice-icon">${icon('takeout',35)}</span><strong>Take Out</strong><small>포장해서 가져가기</small></button>
      </div>
      <div class="ground-home-bottom"><button class="ground-history" data-action="history">${icon('receipt',16)} 이전 주문 조회 ${icon('arrow',15)}</button><span>FRESH COFFEE, SLOW MOMENTS.</span></div>
    </div>`;
  }
  function renderMenu() {
    syncSelected();
    const p = product(), shown = MENU.filter(matching), added=countItems();
    const modal = state.detailOpen && p ? `<div class="ground-overlay" data-action="close-detail"><section class="ground-modal" role="dialog" aria-modal="true" aria-label="${esc(p.name)} 옵션 선택">
      <button class="ground-modal-close" data-action="close-detail" aria-label="닫기">${icon('close',21)}</button>
      <div class="ground-modal-intro"><div class="ground-modal-photo"><img src="${asset(p.img)}" alt="${esc(p.name)}"/></div><div class="ground-modal-copy"><h2>${esc(p.name)}</h2><strong>${fmt(p.price)}</strong><p>${esc(p.desc)}</p></div></div>
      ${p.drink ? `<div class="ground-modal-group"><h3>사이즈 선택</h3><div class="ground-modal-grid">${[['T','S','355ml'],['G','M','473ml'],['V','L','592ml']].map(([v,label,volume])=>`<button class="ground-opt ${state.options.size===v?'selected':''}" data-action="option" data-field="size" data-value="${v}"><b>${label}</b><small>${volume}</small></button>`).join('')}</div></div>
      <div class="ground-modal-group"><h3>HOT / ICE</h3><div class="ground-modal-grid double">${['HOT','ICE'].map(v=>`<button class="ground-opt ${state.options.temp===v?'selected':''}" data-action="option" data-field="temp" data-value="${v}" ${p.icedOnly&&v==='HOT'?'disabled title="아이스 전용 메뉴"':''}>${icon(v==='ICE'?'info':'coffee',17)}<b>${v}</b></button>`).join('')}</div></div>
      <div class="ground-modal-group"><h3>당도 선택</h3><div class="ground-modal-grid">${['기본','적게','없음'].map(v=>`<button class="ground-opt ${state.options.sugar===v?'selected':''}" data-action="option" data-field="sugar" data-value="${v}">${v}</button>`).join('')}</div></div>
      <div class="ground-modal-group"><h3>추가 옵션 <small>각 +500원</small></h3><div class="ground-extras">${['샷 추가','바닐라 시럽','휘핑 크림'].map(v=>`<button class="ground-extra ${(state.options.extras||[]).includes(v)?'checked':''}" data-action="toggle-extra" data-extra="${v}"><span>${(state.options.extras||[]).includes(v)?'✓':''}</span>${v}<em>+500원</em></button>`).join('')}</div></div>` : `<div class="ground-modal-group"><p class="non-drink-note">디저트/푸드는 별도의 음료 옵션 없이 주문할 수 있어요.</p></div>`}
      <div class="ground-modal-footer"><div class="quantity-control"><button data-action="select-qty" data-delta="-1" aria-label="수량 감소">${icon('minus',16)}</button><strong>${state.selectionQty}</strong><button data-action="select-qty" data-delta="1" aria-label="수량 증가">${icon('plus',16)}</button></div><button class="btn btn-brown" data-action="add" ${available(p.id)?'':'disabled'}>${available(p.id)?`${fmt(unitPrice(p,state.options)*state.selectionQty)} · 장바구니 담기`:'품절된 메뉴'}</button></div>
    </section></div>` : '';
    return `<div class="ground-menu-page"><div class="ground-menu-header"><div><span>HANDCRAFTED DAILY</span><h1>오늘의 메뉴</h1><p>좋아하는 커피와 달콤한 디저트를 골라보세요.</p></div><button class="ground-cart-shortcut" data-action="open-cart">${icon('cart',19)} 장바구니 <b>${added}</b></button></div>
      <div class="ground-categories" role="tablist" aria-label="메뉴 카테고리">${CATEGORIES.map(cat=>`<button role="tab" aria-selected="${cat===state.category}" class="${cat===state.category?'on':''}" data-action="category" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>
      <div class="ground-menu-grid">${shown.length ? shown.map(x=>`<button class="ground-product ${available(x.id)?'':'soldout'}" data-action="select" data-id="${x.id}" aria-label="${esc(x.name)}, ${fmt(x.price)}"><span class="ground-product-img"><img src="${asset(x.img)}" alt="${esc(x.name)}"/></span><span class="ground-product-name">${esc(x.name)}</span><span class="ground-product-price">${fmt(x.price)}</span><span class="ground-product-status ${available(x.id)?'':'is-soldout'}">${available(x.id)?(x.featured?'추천 메뉴':'판매 중'):'품절'}</span></button>`).join(''):`<div class="empty-menu-notice">등록된 메뉴가 없어요. 관리자에서 메뉴를 추가해 주세요.</div>`}</div>
      <div class="ground-menu-dock"><button class="ground-back" data-action="go-home">${icon('back',17)} 시작 화면</button><div>장바구니 <b>${added}개</b><strong>${fmt(cartTotal())}</strong></div><button class="btn btn-brown" data-action="open-cart" ${added?'':'disabled'}>장바구니 보기 ${icon('arrow',18)}</button></div>
      ${modal}
    </div>`;
  }
  function renderCart() {
    return `<div class="ground-cart-page"><div class="ground-cart-title"><span>YOUR SELECTION</span><h1>장바구니</h1><p>담은 메뉴와 수량을 확인해주세요.</p></div>
    <div class="ground-cart-list">${state.cart.length?state.cart.map(x=>`<article class="ground-cart-row"><img src="${asset(x.img)}" alt="${esc(x.name)}"/><div><strong>${esc(x.name)}</strong><small>${esc(cartSpec(x))}</small><b>${fmt(x.price*x.qty)}</b></div><div class="ground-cart-tools"><button data-action="cart-remove" data-key="${x.key}" aria-label="메뉴 삭제">${icon('trash',16)}</button><div class="quantity-control"><button data-action="cart-qty" data-key="${x.key}" data-delta="-1">${icon('minus',15)}</button><strong>${x.qty}</strong><button data-action="cart-qty" data-key="${x.key}" data-delta="1">${icon('plus',15)}</button></div></div></article>`).join(''):'<div class="ground-cart-empty">장바구니가 비어 있어요. 메뉴를 선택해 주세요.</div>'}</div>
    <div class="ground-cart-footer"><div><span>총 주문 금액</span><strong>${fmt(cartTotal())}</strong></div><button class="btn btn-brown full" data-action="to-member" ${state.cart.length?'':'disabled'}>주문하기 ${icon('arrow',17)}</button><button class="btn btn-light full" data-action="back-menu">${icon('back',16)} 메뉴로 돌아가기</button></div></div>`;
  }
  function renderMember() {
    const dots = state.memberInput;
    return `<div class="page page-narrow">${steps(1)}
      <div class="centered-member">${subHead('멤버십 조회', '멤버십이 없어도 비회원으로 편하게 주문할 수 있어요.', 2)}
        <div class="membership-card"><div class="member-icon">${icon('user', 28)}</div><h2>멤버십을 이용하시나요?</h2>
        <p>휴대폰 번호를 입력해 주세요.<br/>가입 여부를 확인하는 시연용 화면입니다.</p>
        <div class="phone-display">${dots ? dots.replace(/(\d{3})(\d{0,4})(\d{0,4})/, (_m,a,b,c) => [a,b,c].filter(Boolean).join('-')) : '<span>휴대폰 번호 입력</span>'}</div>
        <div class="num-pad">${['1','2','3','4','5','6','7','8','9','데모번호','0','←'].map(v => `<button class="num-key ${v === '데모번호' ? 'num-demo' : ''}" data-action="key" data-key="${v}">${v === '←' ? icon('back', 19) : v}</button>`).join('')}</div>
        <div class="member-msg" aria-live="polite">${state.memberMessage || '테스트 번호: 010-1234-5678 (실제 조회 아님)'}</div>
        <button class="btn btn-brown full" data-action="verify-member">시연용 멤버십 조회 ${icon('arrow', 17)}</button>
        <button class="btn btn-subtle full" data-action="skip-member">멤버십 없이 주문 계속하기</button>
      </div></div>
    </div>`;
  }
  function renderConfirm() {
    const rows = state.cart.map(x => `<div class="cart-row" data-key="${x.key}"><img src="${asset(x.img)}" alt="${esc(x.name)}"/><div class="cart-info"><h3>${esc(x.name)}</h3><p>${cartSpec(x)}</p><strong>${fmt(x.price * x.qty)}</strong></div><div class="cart-actions"><button class="remove" data-action="cart-remove" data-key="${x.key}" aria-label="${esc(x.name)} 삭제">${icon('close', 16)}</button><div class="quantity-control"><button data-action="cart-qty" data-key="${x.key}" data-delta="-1" aria-label="${esc(x.name)} 수량 감소">${icon('minus', 15)}</button><strong>${x.qty}</strong><button data-action="cart-qty" data-key="${x.key}" data-delta="1" aria-label="${esc(x.name)} 수량 증가">${icon('plus', 15)}</button></div></div></div>`).join('');
    return `<div class="page page-checkout">${steps(2)}${subHead('주문하시는 내용이 맞나요?', '주문 메뉴와 수량을 마지막으로 확인해 주세요.', 3)}
      <div class="checkout-layout"><section class="cart-list"><div class="section-line"><h2>주문 메뉴 <span>${countItems()}</span></h2><button class="text-btn" data-action="back-menu">${icon('plus', 15)} 메뉴 더 담기</button></div>
        ${state.cart.length ? rows : '<div class="empty-cart">장바구니에 메뉴가 없어요.<br/>먼저 메뉴를 선택해 주세요.</div>'}
      </section>
      <aside class="checkout-summary"><h2>주문 정보</h2><p class="summary-caption">ORDER SUMMARY</p>
        <label class="summary-label">이용 방법</label><div class="mode-switch"><button data-action="switch-mode" data-mode="매장" class="${state.mode === '매장' ? 'on' : ''}">${icon('coffee',20)} 매장 주문</button><button data-action="switch-mode" data-mode="포장" class="${state.mode === '포장' ? 'on' : ''}">${icon('takeout',20)} 포장 주문</button></div>
        <div class="cost-line"><span>주문 수량</span><strong>${countItems()}개</strong></div><div class="cost-line"><span>주문 금액</span><strong>${fmt(cartTotal())}</strong></div><div class="cost-line"><span>추가 금액</span><strong>0원</strong></div>
        <div class="grand-total"><span>총 결제 금액</span><strong>${fmt(cartTotal())}</strong></div>
        ${state.member ? '<div class="member-verified">✓ 멤버십 시연 확인 완료</div>' : ''}
        <button class="btn btn-brown full" data-action="to-payment" ${state.cart.length ? '' : 'disabled'}>결제 방법 선택 ${icon('arrow',18)}</button>
        <button class="btn btn-subtle full" data-action="back-menu">메뉴 선택으로 돌아가기</button>
      </aside></div>
    </div>`;
  }
  function renderPayment() {
    return `<div class="page page-payment">${steps(3)}${subHead('결제 방법을 선택해 주세요', '선택한 결제 수단은 시연용이며 실제 결제는 진행되지 않습니다.', 4)}
      <div class="payment-layout"><section><div class="section-line"><h2>결제 수단</h2><span class="muted-note">원하는 방식을 선택해 주세요</span></div>
        <div class="payment-grid">${METHODS.map(m => `<button class="pay-method ${state.method === m.id ? 'on' : ''}" data-action="method" data-method="${m.id}">
          <span class="method-icon ${m.icon}">${m.icon === 'naver' ? '<b>N</b>' : m.icon === 'payco' ? '<b>PAYCO</b>' : icon(m.icon, 30)}</span><strong>${m.name}</strong><span>${m.desc}</span>${state.method === m.id ? `<i class="method-check">${icon('check', 13)}</i>` : ''}</button>`).join('')}</div>
        <div class="payment-info">${icon('info',18)} 실제 PG사 연동이나 카드 단말기 통신은 없습니다. 버튼을 누르면 모의 주문만 저장됩니다.</div>
      </section><aside class="payment-side"><div class="receipt-title">YOUR ORDER <span>No. DEMO</span></div><div class="side-brand">${brand(true)}</div>
      <div class="receipt-paper"><div class="receipt-rule"></div>${state.cart.map(x => `<div class="receipt-line"><span>${esc(x.name)} × ${x.qty}</span><b>${fmt(x.price * x.qty)}</b></div>`).join('')}<div class="receipt-rule"></div><div class="receipt-line"><span>${state.mode} 주문</span><span>${countItems()}개</span></div><div class="receipt-total"><span>TOTAL</span><strong>${fmt(cartTotal())}</strong></div></div>
      <button class="btn btn-brown full" data-action="pay">${fmt(cartTotal())} · 모의 결제 완료 ${icon('arrow', 18)}</button><button class="btn btn-subtle full" data-action="back-confirm">이전 단계로</button>
      </aside></div>
    </div>`;
  }
  function renderDone() {
    const order = state.lastOrder;
    if (!order) return renderHome();
    return `<div class="page page-done"><div class="success-illustration"><span class="tiny-leaf tiny-leaf-a">✦</span><span class="tiny-leaf tiny-leaf-b">❋</span><span class="tiny-leaf tiny-leaf-c">✳</span><div class="success-circle">${icon('check', 47)}</div></div>
      <div class="success-kicker">THANK YOU, SEE YOU AGAIN</div><h1>주문이 완료되었습니다!</h1><p>맛있는 음료와 함께<br/>행복한 시간을 보내세요.</p>
      <div class="ticket"><div class="ticket-top">${brand(true)}<span>ORDER RECEIPT</span></div>
        <div class="ticket-number"><span>주문번호</span><strong>${order.id}</strong></div>
        <div class="ticket-row ticket-order-time"><span>주문 일시</span><b>${orderTime(order)}</b></div>
        <div class="ticket-row"><span>주문 상태</span><b>${esc(order.status)}</b></div><div class="ticket-row"><span>주문 방식</span><b>${order.mode}</b></div><div class="ticket-row"><span>결제 수단</span><b>${order.method} (데모)</b></div><div class="ticket-total"><span>총 주문 금액</span><b>${fmt(order.total)}</b></div>
        ${state.receiptOpen ? `<div class="receipt-items">${order.items.map(x => `<div><span>${esc(x.name)} × ${x.qty}</span><strong>${fmt(x.price * x.qty)}</strong></div>`).join('')}</div>` : ''}
      </div><div class="done-actions"><button class="btn btn-light" data-action="receipt">${icon('receipt',19)} ${state.receiptOpen ? '영수증 접기' : '영수증 자세히'}</button><button class="btn btn-light" data-action="print-receipt" data-id="${order.id}">영수증 인쇄</button><button class="btn btn-brown" data-action="new-order">새 주문 시작 ${icon('arrow', 19)}</button></div>
      <div class="done-bottom-note">※ 실제 결제 없이 서버에 저장되는 시연 주문입니다.</div>
    </div>`;
  }
  function totalOrders() { return db.orders.length; }
  const adminOrders = () => db.orders.filter(o => (state.adminFilter === '전체' || o.status === state.adminFilter) && (!state.adminOrderSearch || String(o.id).includes(state.adminOrderSearch) || o.items.some(i => i.name.includes(state.adminOrderSearch))));
  const moneyOrder = o => o.status !== CANCELLED;
  function orderDetails(o) {
    return `<div class="order-detail"><div class="order-detail-head"><b>#${o.id}</b><span>${esc(orderTime(o))} · ${esc(o.mode)} · ${esc(o.method)}</span></div>
      ${o.items.map(x => `<div class="order-detail-line"><span>${esc(x.name)} <small>${esc(x.drink ? cartSpec(x) : '기본')} × ${x.qty}</small></span><strong>${fmt(x.price*x.qty)}</strong></div>`).join('')}
      <div class="order-detail-total"><span>${esc(o.status)}</span><b>${fmt(o.total)}</b></div></div>`;
  }
  function renderHistory() {
    const o = db.orders.find(x => x.id === state.lookupId);
    return `<div class="page page-history">${subHead('이전 주문 조회','주문번호를 입력하면 주문 메뉴·주문시간·진행 상태를 확인할 수 있어요.',5)}
      <div class="history-card"><div class="history-top"><span class="history-icon">${icon('receipt',27)}</span><div><h2>주문번호 조회</h2><p>서버에 접수된 시연용 주문을 조회합니다.</p></div></div>
      <form id="history-form" data-form="history-lookup" class="history-form"><label for="order-id-input">주문번호</label><div class="history-form-row"><input id="order-id-input" name="orderId" type="text" pattern="[0-9]+" inputmode="numeric" autocomplete="off" placeholder="예: 1001" required maxlength="10" value="${state.lookupId || ''}"/><button type="submit" class="btn btn-brown">주문 검색 ${icon('arrow',17)}</button></div></form>
      ${state.lookupId !== null ? (o ? `<div class="history-result"><div class="history-result-head"><strong>주문번호 #${o.id}</strong><span class="status-pill ${o.status === CANCELLED ? 'status-cancelled' : 'status-'+STAGES.indexOf(o.status)}">${esc(o.status)}</span></div>${orderDetails(o)}
      <div class="history-actions"><button class="small-outline" data-action="print-receipt" data-id="${o.id}">${icon('receipt',15)} 영수증 인쇄</button>${o.status === '주문접수' ? `<button class="small-outline danger-text" data-action="cancel-order" data-id="${o.id}" data-origin="customer">주문 취소 (시연)</button>` : ''}</div></div>` : '<div class="history-empty">해당 주문번호를 찾지 못했어요. 입력한 번호를 확인해 주세요.</div>') : '<div class="history-guide">주문이 완료되면 발급되는 4자리 이상 주문번호를 입력해 주세요.</div>'}
      <div class="history-actions"><button class="btn btn-light" data-action="go-home">${icon('back',17)} 시작 화면으로</button><button class="btn btn-light" data-action="new-order">새 주문하기 ${icon('arrow',17)}</button></div>
      </div></div>`;
  }
  function statsQuery() {
    const today = dayStamp(new Date());
    let from = '', to = '';
    if (state.statsRange === 'today') from = today;
    if (state.statsRange === '7' || state.statsRange === '30') { const d = new Date(); d.setDate(d.getDate()-(Number(state.statsRange)-1)); from = dayStamp(d); }
    if (state.statsRange === 'custom') { from = state.statsFrom; to = state.statsTo; }
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return q.size ? '?' + q : '';
  }
  const bars = (arr, money=false, empty='이 기간에 집계할 주문이 없습니다.') => arr.length ? `<div class="bar-chart">${arr.map(([name,val]) => `<div class="bar-row"><span title="${esc(name)}">${esc(name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(0,Math.min(100,100*val/Math.max(1,...arr.map(x=>x[1]))))}%"></div></div><b>${money?fmt(val):val+'개'}</b></div>`).join('')}</div>` : `<div class="empty-stat">${empty}</div>`;
  function renderMenuEditor() {
    const m=MENU.find(m=>m.id===state.adminEditing);
    return `<div class="admin-panel editor-panel"><div class="panel-title"><h2>${m ? '메뉴 수정' : '신규 메뉴 등록'}</h2><button class="small-outline" data-action="menu-editor-close">닫기 ✕</button></div>
      <form data-form="menu-editor" class="menu-edit-form"><label>메뉴 이름<input name="name" required maxlength="40" value="${esc(m?.name||'')}" placeholder="예: 아이스 라떼"/></label>
      <label>영문 메뉴명<input name="en" maxlength="60" value="${esc(m?.en||'')}" placeholder="예: Iced Latte"/></label>
      <label>카테고리<select name="cat" required>${CATEGORIES.filter(x=>x!=='전체').map(cat=>`<option value="${esc(cat)}" ${cat===m?.cat?'selected':''}>${esc(cat)}</option>`).join('')}</select></label>
      <label>가격 (원)<input name="price" type="number" min="0" max="1000000" step="100" required value="${m?.price??5000}"/></label>
      <label>사진 선택<select name="img">${IMG_KEYS.map(key=>`<option value="${key}" ${key===(m?.img||'americano')?'selected':''}>${{americano:'아메리카노',cafelatte:'라떼',vanilla:'바닐라',caramel:'카라멜',mocha:'모카',espresso:'콜드브루',strawberry:'딸기',matcha:'말차',chocolate:'초코',bakery:'베이커리',cheesecake:'바스크 치즈케이크',sandwich:'크로와상 샌드위치',matchacake:'말차 케이크'}[key]}</option>`).join('')}</select></label>
      <label class="wide-field">메뉴 설명<textarea name="desc" rows="2" maxlength="200" placeholder="메뉴를 설명해 주세요.">${esc(m?.desc||'')}</textarea></label>
      <div class="form-checks"><label><input type="checkbox" name="featured" ${m?.featured?'checked':''}/> 추천 메뉴 노출</label><label><input type="checkbox" name="drink" ${m?.drink!==false?'checked':''}/> 음료 (사이즈/온도 옵션)</label><label><input type="checkbox" name="icedOnly" ${m?.icedOnly?'checked':''}/> ICE 전용</label><label><input type="checkbox" name="available" ${m ? (available(m.id)?'checked':''):'checked'}/> 판매 가능</label></div>
      <div class="form-actions"><button class="btn btn-brown" type="submit">${m?'변경사항 저장':'메뉴 추가'} ${icon('check',16)}</button></div></form></div>`;
  }
  function renderAdminMenus() {
    const filtered=MENU.filter(m=>!state.adminMenuSearch || (m.name+' '+m.cat+' '+m.en).toLowerCase().includes(state.adminMenuSearch.toLowerCase()));
    return `<div class="admin-panel"><div class="panel-title"><h2>메뉴 관리 <span class="soft-count">${MENU.length}개</span></h2><button class="btn btn-brown compact-btn" data-action="menu-new">${icon('plus',16)} 새 메뉴 등록</button></div>
      <div class="admin-toolbar"><input data-bind="adminMenuSearch" type="search" placeholder="메뉴 이름이나 카테고리 검색" value="${esc(state.adminMenuSearch)}" aria-label="메뉴 검색"/></div>
      <div class="admin-menu-grid">${filtered.map(m=>`<div class="admin-menu-item"><img src="${asset(m.img)}" alt=""/><div class="admin-menu-label"><b>${esc(m.name)}</b><span>${esc(m.cat)} · ${fmt(m.price)}</span></div><button class="small-outline" data-action="menu-edit" data-id="${m.id}">수정</button><button class="small-outline danger-text" data-action="menu-delete" data-id="${m.id}">삭제</button><button class="switch ${available(m.id)?'is-on':''}" data-action="toggle-available" data-id="${m.id}" aria-label="${esc(m.name)} 판매 상태 변경" aria-pressed="${available(m.id)}"><i></i></button></div>`).join('') || '<p class="empty-stat">검색 결과가 없어요.</p>'}</div></div>
      ${state.adminEditing !== null ? renderMenuEditor() : ''}
      <div class="admin-panel"><div class="panel-title"><h2>카테고리 관리</h2><span class="muted-note">카테고리를 추가하거나 비어 있는 카테고리를 삭제할 수 있어요</span></div>
      <form class="category-add" data-form="category-add"><label>새 카테고리<input name="category" maxlength="20" placeholder="예: 시즌 메뉴" required/></label><button class="btn btn-brown compact-btn" type="submit">추가</button></form>
      <div class="category-chips">${CATEGORIES.filter(c=>c!=='전체').map(c=>`<span class="cat-chip">${esc(c)} <small>${CATEGORY_ROWS.find(x=>x.name===c)?.menuCount ?? 0}개</small><button title="카테고리 삭제" data-action="category-delete" data-cat="${esc(c)}" aria-label="${esc(c)} 카테고리 삭제">×</button></span>`).join('')}</div></div>`;
  }
  function renderAdminStats() {
    const a=state.stats||EMPTY_STATS, s=a.summary;
    const fmtRows=a.menus.map(m=>[m.name,m.quantity]);
    return `<div class="admin-panel"><div class="panel-title"><h2>매출 분석 · 주문 통계</h2><button class="small-outline" data-action="export-stats">${icon('receipt',16)} CSV 다운로드</button></div>
      <div class="period-control">${[['all','전체'],['today','오늘'],['7','최근 7일'],['30','최근 30일'],['custom','직접 선택']].map(([id,text])=>`<button data-action="stat-range" data-range="${id}" class="${state.statsRange===id?'selected':''}">${text}</button>`).join('')}</div>
      ${state.statsRange==='custom'?`<div class="period-dates"><label>시작일 <input id="date-from" data-bind="statsFrom" type="date" value="${esc(state.statsFrom)}"/></label><label>종료일 <input id="date-to" data-bind="statsTo" type="date" value="${esc(state.statsTo)}"/></label></div>`:''}
      <div class="period-metrics"><div><span>주문 건수</span><b>${s.orderCount}건</b></div><div><span>매출 합계</span><b>${fmt(s.amount)}</b></div><div><span>판매 수량</span><b>${s.quantity}개</b></div><div><span>평균 주문 금액</span><b>${fmt(s.average)}</b></div></div>
      <p class="stats-info">취소된 주문은 매출에서 제외합니다. ${isMysql() ? '이 통계는 MySQL이 SUM · COUNT · GROUP BY 로 집계한 결과입니다. (db/09_admin_stats_queries.sql)' : '이 통계는 서버 메모리에서 집계한 결과입니다. (MySQL 미연결)'}</p></div>
      <div class="stats-grid"><div class="admin-panel"><div class="panel-title"><h2>① 일별 매출</h2></div>${bars(a.daily.map(x=>[x.date,x.amount]),true)}</div>
      <div class="admin-panel"><div class="panel-title"><h2>② 메뉴별 판매량</h2></div>${bars(fmtRows.slice(0,12))}</div>
      <div class="admin-panel"><div class="panel-title"><h2>③ 카테고리별 매출</h2></div>${bars(a.categories.map(x=>[x.category,x.amount]),true)}</div>
      <div class="admin-panel"><div class="panel-title"><h2>④ 시간대별 주문 건수</h2></div>${bars(a.hours.map(x=>[x.hour+'시',x.count]))}</div>
      <div class="admin-panel"><div class="panel-title"><h2>⑤ 결제수단별 매출 (모의)</h2></div>${bars(a.methods.map(x=>[x.method,x.amount]),true)}</div>
      <div class="admin-panel"><div class="panel-title"><h2>인기 메뉴 TOP 5</h2></div>${a.menus.length ? `<div class="top-list">${a.menus.slice(0,5).map((m,i)=>`<div><strong>${i+1}</strong><span>${esc(m.name)}</span><b>${m.quantity}개</b></div>`).join('')}</div>` : '<div class="empty-stat">집계할 주문이 없어요.</div>'}</div></div>
`;
  }
  function renderAdmin() {
    const dash=state.dashboard||{orderCount:0,revenue:0,delivered:0};
    return `<div class="admin-page"><div class="admin-side"><div class="admin-side-brand">${brand(true)}<span>MANAGEMENT</span></div><div class="side-nav"><span>WORKSPACE</span>
      ${[['orders','clipboard','주문 관리'],['menus','coffee','메뉴 관리'],['stats','chart','매출 통계']].map(([tab,ico,name])=>`<button class="${state.adminTab===tab?'active':''}" data-action="admin-tab" data-tab="${tab}">${icon(ico,20)}${name}</button>`).join('')}</div>
      <div class="admin-side-footer"><span class="side-demo">● ${storeLabel()}</span><button data-action="go-home">${icon('back',17)} 키오스크로 돌아가기</button></div></div>
      <div class="admin-main"><div class="admin-top"><div><span>STORE DASHBOARD</span><h1>${state.adminTab==='orders'?'주문 관리':state.adminTab==='menus'?'메뉴 관리':'매출 통계'}</h1></div><span class="admin-date">${dayStamp(new Date())} · 서버 연동</span></div>
      <div class="metric-grid"><div class="metric"><span>누적 주문 건수</span><strong>${dash.orderCount}<small>건</small></strong><em>취소 포함 / 서버 기준</em></div><div class="metric"><span>누적 시연 매출</span><strong>${Number(dash.revenue).toLocaleString()}<small>원</small></strong><em>취소 주문 제외 · 모의 결제</em></div><div class="metric"><span>전달 완료 주문</span><strong>${dash.delivered}<small>건</small></strong><em>관리자 상태 변경 기준</em></div></div>
      ${state.adminTab==='orders' ? `<div class="admin-panel"><div class="panel-title"><h2>주문 현황</h2><div class="filter-row">${['전체',...STAGES,CANCELLED].map(x=>`<button data-action="admin-filter" data-filter="${x}" class="${state.adminFilter===x?'active':''}">${x}</button>`).join('')}</div></div>
        <div class="admin-toolbar"><input data-bind="adminOrderSearch" type="search" placeholder="주문번호 · 메뉴명 검색" value="${esc(state.adminOrderSearch)}" aria-label="주문 검색"/><button class="small-outline" data-action="admin-refresh">새로고침</button><button class="small-outline" data-action="export-orders">주문 CSV 내려받기</button><button class="small-outline danger-text" data-action="clear-orders">시연 주문 초기화</button></div>
        <div class="table-scroll"><table><thead><tr><th>주문번호</th><th>주문 일시</th><th>주문 메뉴</th><th>유형</th><th>금액</th><th>상태</th><th>관리</th></tr></thead><tbody>
        ${adminOrders().map(o=>`<tr><td><b>#${o.id}</b><button class="row-link" data-action="order-detail" data-id="${o.id}">상세</button></td><td><time class="admin-order-time">${esc(orderTime(o))}</time></td><td>${o.items.map(i=>esc(i.name)+' '+i.qty).join(', ')}</td><td>${esc(o.mode)}</td><td>${fmt(o.total)}</td><td><span class="status-pill ${o.status===CANCELLED?'status-cancelled':'status-'+STAGES.indexOf(o.status)}">${esc(o.status)}</span></td>
        <td class="table-actions"><button class="small-outline" data-action="next-status" data-id="${o.id}" ${!STAGES.slice(0,3).includes(o.status)?'disabled':''}>다음 상태 →</button>${o.status==='주문접수'?`<button class="small-outline danger-text" data-action="cancel-order" data-id="${o.id}" data-origin="admin">취소</button>`:''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty-table">주문이 없습니다. 키오스크에서 주문을 만들어 보세요.</td></tr>'}</tbody></table></div></div>
        ${state.lookupId && db.orders.find(o=>o.id===state.lookupId)?`<div class="admin-panel"><div class="panel-title"><h2>주문 상세</h2><button data-action="close-order-detail" class="small-outline">닫기 ✕</button></div>${orderDetails(db.orders.find(o=>o.id===state.lookupId))}<button class="small-outline" data-action="print-receipt" data-id="${state.lookupId}">영수증 인쇄</button></div>`:''}
      `:''}
      ${state.adminTab==='menus'?renderAdminMenus():''}
      ${state.adminTab==='stats'?renderAdminStats():''}
      <div class="admin-note">${icon('info',16)} ${isMysql() ? '주문 · 메뉴 데이터는 MySQL에 저장되어 서버를 다시 켜도 유지됩니다. 관리자 로그인과 실제 결제는 없습니다.' : '데이터는 서버 메모리에 보관되며 서버를 끄면 초기화됩니다. (MySQL 미연결) 관리자 로그인과 실제 결제는 없습니다.'}</div>
      </div></div>`;
  }
  function render() {
    const app = document.getElementById('app');
    app.classList.toggle('admin-kiosk', state.screen === 'admin'); app.classList.toggle('home-kiosk', state.screen === 'home'); app.classList.toggle('ground-product-kiosk', state.screen === 'menu');
    app.innerHTML = state.screen === 'admin' ? renderAdmin() : `${header()}<div class="main-content">${({home:renderHome,menu:renderMenu,cart:renderCart,member:renderMember,confirm:renderConfirm,payment:renderPayment,done:renderDone,history:renderHistory})[state.screen]?.() || renderHome()}</div>${state.toast ? `<div class="toast" role="status">${icon('check',18)} ${esc(state.toast)}</div>` : ''}`;
    app.scrollTop = 0;
  }
  let toastTimer = null;
  function notify(s) {
    state.toast = s;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { state.toast = ''; render(); }, 2200);
  }
  function scrollTop() { document.querySelector('.main-content')?.scrollTo({top:0,behavior:'instant'}); }
  function go(screen) { clearTimeout(toastTimer); state.screen = screen; state.toast = ''; render(); scrollTop(); }
  function act(name, d) {
    switch (name) {
      case 'go-home': state.cart = []; state.member = false; state.memberInput = ''; go('home'); break;
      case 'history': state.lookupId=null; go('history'); break;
      case 'open-admin': run(async () => { await refreshAdminData(); go('admin'); }); break;
      case 'admin-refresh': run(async () => { await refreshAdminData(); render(); }); break;
      case 'reload': location.reload(); break;
      case 'start': run(async () => { await refreshCatalog(); state.detailOpen=false; state.mode = d.mode; state.cart = []; state.member = false; state.memberInput = ''; state.category = '전체'; selectProduct(MENU.find(m=>m.id===1)?.id||MENU[0]?.id); go('menu'); }); break;
      case 'category': state.detailOpen=false; state.category = d.cat; syncSelected(); render(); break;
      case 'select': if (!available(Number(d.id))) return notify('이 메뉴는 현재 품절입니다.'); selectProduct(Number(d.id)); state.detailOpen=true; render(); break;
      case 'option': state.options[d.field] = d.value; render(); break;
      case 'toggle-extra': { const list=state.options.extras||[];state.options.extras=list.includes(d.extra)?list.filter(v=>v!==d.extra):[...list,d.extra].sort();render();break; }
      case 'close-detail': state.detailOpen=false;render();break;
      case 'open-cart': state.detailOpen=false;go('cart');break;
      case 'select-qty': state.selectionQty = Math.max(1,Math.min(30,state.selectionQty + Number(d.delta))); render(); break;
      case 'add': addItem(); break;
      case 'to-member': if (state.cart.length) go('member'); break;
      case 'key': {
        if (d.key === '데모번호') state.memberInput = DEMO_PHONE;
        else if (d.key === '←') state.memberInput = state.memberInput.slice(0,-1);
        else if (state.memberInput.length < 11) state.memberInput += d.key;
        state.memberMessage = ''; render(); break;
      }
      case 'verify-member':
        if (state.memberInput === DEMO_PHONE) { state.member = true; state.memberMessage = '✓ 데모 회원 확인 완료!'; notify('테스트 멤버십이 확인되었어요.'); setTimeout(() => go('confirm'), 700); }
        else { state.memberMessage = '등록된 데모 번호가 아닙니다. 테스트 번호를 이용하거나 비회원으로 진행하세요.'; render(); }
        break;
      case 'skip-member': state.member = false; go('confirm'); break;
      case 'back-menu': state.detailOpen=false; go('menu'); break;
      case 'cart-remove': state.cart = state.cart.filter(x => x.key !== d.key); render(); break;
      case 'cart-qty': {
        const x = state.cart.find(x => x.key === d.key);
        if (x) { x.qty = Math.max(0, Math.min(30, x.qty + Number(d.delta))); if (!x.qty) state.cart = state.cart.filter(y => y !== x); }
        render(); break;
      }
      case 'switch-mode': state.mode = d.mode; render(); break;
      case 'to-payment': if (state.cart.length) go('payment'); break;
      case 'method': state.method = d.method; render(); break;
      case 'back-confirm': go('confirm'); break;
      case 'pay': {
        if (!state.cart.length) return go('menu');
        run(async () => {
          try {
            const order = await api('/orders', { method: 'POST', body: {
              mode: state.mode, method: state.method, expectedTotal: cartTotal(),
              items: state.cart.map(x => ({ menuId: x.menuId, qty: x.qty, temp: x.temp, size: x.size, sugar: x.sugar, extras: x.extras })),
            }});
            state.lastOrder = upsertOrder(order); state.receiptOpen = false; go('done');
          } catch (e) {
            if (!['PRICE_CHANGED','MENU_UNAVAILABLE','MENU_NOT_FOUND'].includes(e.code)) throw e;
            // The menu changed after it was added to the cart: show the current cart before ordering again.
            await refreshCatalog();
            state.cart = state.cart.filter(x => MENU.some(m => m.id === x.menuId) && available(x.menuId));
            for (const x of state.cart) x.price = unitPrice(MENU.find(m => m.id === x.menuId), x);
            notify(e.message);
            if (state.cart.length) render(); else { state.screen = 'menu'; render(); }
          }
        });
        break;
      }
      case 'receipt': state.receiptOpen = !state.receiptOpen; render(); break;
      case 'new-order': state.cart = []; state.member = false; state.memberInput = ''; go('home'); break;
      case 'admin-tab': state.adminTab = d.tab; state.adminEditing=null; state.lookupId=null; render(); run(async () => { await refreshAdminData(); render(); }); break;
      case 'order-detail': state.lookupId=Number(d.id); render(); break;
      case 'close-order-detail': state.lookupId=null; render(); break;
      case 'stat-range': state.statsRange=d.range; render(); run(async () => { await refreshStats(); render(); }); break;
      case 'menu-new': state.adminEditing=0; render(); break;
      case 'menu-edit': state.adminEditing=Number(d.id); render(); break;
      case 'menu-editor-close': state.adminEditing=null; render(); break;
      case 'menu-delete': {
        const m=MENU.find(x=>x.id===Number(d.id)); if(!m)return;
        if(!confirm(`'${m.name}' 메뉴를 삭제할까요? 과거 주문 기록은 그대로 남습니다.`))return;
        run(async () => { await api('/admin/menus/'+m.id, { method:'DELETE' }); if(state.adminEditing===m.id)state.adminEditing=null; await refreshCatalog(); render(); });
        break;
      }
      case 'category-delete': {
        if(MENU.some(m=>m.cat===d.cat)) return alert('이 카테고리에 메뉴가 있습니다. 메뉴를 먼저 이동하거나 삭제해 주세요.');
        if(!confirm(`'${d.cat}' 카테고리를 삭제할까요?`))return;
        run(async () => { await api('/admin/categories/'+CATEGORY_ROWS.find(c=>c.name===d.cat).id, { method:'DELETE' }); if(state.category===d.cat)state.category='전체'; await refreshCatalog(); render(); });
        break;
      }
      case 'cancel-order': {
        const o=db.orders.find(x=>x.id===Number(d.id));if(!o||o.status!=='주문접수')return;
        if(!confirm('주문을 취소할까요? 모의 결제 금액도 통계에서 제외됩니다.'))return;
        run(async () => { upsertOrder(await api('/orders/'+o.id+'/cancel', { method:'POST' })); if(state.screen==='admin') await refreshDashboard(); render(); });
        break;
      }
      case 'print-receipt': printReceipt(Number(d.id));break;
      case 'clear-orders': {
        if(!confirm('서버의 모든 시연 주문을 삭제할까요? 삭제 후 복원할 수 없습니다. 메뉴 설정은 유지됩니다.'))return;
        run(async () => { await api('/admin/orders', { method:'DELETE' }); db.orders=[];state.lastOrder=null;state.lookupId=null;await refreshDashboard();if(state.adminTab==='stats')await refreshStats();render(); });
        break;
      }
      case 'export-stats': exportStats();break;
      case 'export-orders': exportOrders();break;
      case 'admin-filter': state.adminFilter = d.filter; render(); break;
      case 'next-status': {
        const o = db.orders.find(x => x.id === Number(d.id));
        const next = o && STAGES[STAGES.indexOf(o.status) + 1];
        if (next) run(async () => { upsertOrder(await api('/admin/orders/'+o.id+'/status', { method:'PATCH', body:{ status:next } })); await refreshDashboard(); render(); });
        break;
      }
      case 'toggle-available': {
        const id = Number(d.id);
        run(async () => { await api('/admin/menus/'+id, { method:'PATCH', body:{ available:!available(id) } }); await refreshCatalog(); render(); });
        break;
      }
    }
  }
  function downloadText(filename, content, type='text/csv;charset=utf-8') {
    const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type}));
    const link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),500);
  }
  const csvCell=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
  const csvRows=rows=>rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
  function exportOrders() {
    const rows=[['주문번호','주문일시','주문상태','주문형태','메뉴명','수량','단가','금액','주문합계','결제수단']];
    for(const o of db.orders)for(const item of o.items)rows.push([o.id,orderTime(o),o.status,o.mode,item.name,item.qty,item.price,item.qty*item.price,o.total,o.method]);
    downloadText('주문목록-'+dayStamp(new Date())+'.csv',csvRows(rows));
  }
  function exportStats() {
    const a=state.stats||EMPTY_STATS,rows=[['집계구분','항목','값']];
    for(const [name,data] of [['일별매출',a.daily.map(x=>[x.date,x.amount])],['메뉴별판매량',a.menus.map(x=>[x.name,x.quantity])],['카테고리별매출',a.categories.map(x=>[x.category,x.amount])],['시간대별주문',a.hours.map(x=>[x.hour,x.count])],['결제수단별매출',a.methods.map(x=>[x.method,x.amount])]])
      for(const [k,v] of data)rows.push([name,k,v]);
    downloadText('매출통계-'+dayStamp(new Date())+'.csv',csvRows(rows));
  }
  function printReceipt(id) {
    const o=db.orders.find(x=>x.id===id);if(!o)return;
    document.getElementById('print-receipt')?.remove();
    const el=document.createElement('div');el.id='print-receipt';
    el.innerHTML='<h2>GROUND CAFE COFFEE — 시연 영수증</h2><p>주문번호 #'+o.id+'</p><p>주문일시 '+esc(orderTime(o))+'</p><p>주문상태 '+esc(o.status)+'</p><p>주문방식 '+esc(o.mode)+'</p><hr />'+o.items.map(x=>'<p>'+esc(x.name)+' ('+esc(cartSpec(x))+') × '+x.qty+' <b>'+fmt(x.price*x.qty)+'</b></p>').join('')+'<hr/><h3>총 주문 금액 '+fmt(o.total)+'</h3><p>결제수단 '+esc(o.method)+' (모의 결제)</p><p>학교 과제용 데모 · 실제 결제 증빙이 아닙니다.</p>';
    document.body.appendChild(el);window.print();
  }
  document.addEventListener('submit',e=>{
    const form=e.target;if(!form.matches('[data-form]'))return;e.preventDefault();
    const data=new FormData(form);const kind=form.dataset.form;
    if(kind==='history-lookup') {
      const id=String(data.get('orderId')||'').trim();
      state.lookupId=/^[1-9]\d{0,9}$/.test(id)?Number(id):-1;
      if(state.lookupId<0){render();return;}
      const lookupId=state.lookupId;
      run(async () => {
        try { upsertOrder(await api('/orders/'+lookupId)); }
        catch (e) { if(e.code!=='ORDER_NOT_FOUND') throw e; db.orders=db.orders.filter(o=>o.id!==lookupId); }
        render();
      });
      return;
    }
    if(kind==='category-add') {const c=String(data.get('category')||'').trim();
      if(!c||c.length>20||CATEGORIES.includes(c))return alert('올바르고 중복되지 않는 카테고리 이름을 입력하세요.');
      run(async () => { await api('/admin/categories', { method:'POST', body:{ name:c } }); await refreshCatalog(); render(); });return;
    }
    if(kind==='menu-editor') {
      const id=state.adminEditing;const existing=MENU.find(m=>m.id===id);
      const name=String(data.get('name')||'').trim(), price=Number(data.get('price'));
      const cat=String(data.get('cat')||''),img=String(data.get('img')||'');
      if(!name||name.length>40||!Number.isInteger(price)||price<0||price>1000000||!CATEGORIES.includes(cat)||cat==='전체'||!IMG_KEYS.includes(img))return alert('메뉴 이름, 가격, 카테고리, 이미지를 확인하세요.');
      const body={name,en:String(data.get('en')||'').trim().slice(0,60),category_id:CATEGORY_ROWS.find(c=>c.name===cat)?.id,price,img,desc:String(data.get('desc')||'').trim().slice(0,200),featured:data.has('featured'),drink:data.has('drink'),icedOnly:data.has('icedOnly')&&data.has('drink'),available:data.has('available')};
      run(async () => {
        await api(existing?'/admin/menus/'+existing.id:'/admin/menus', { method:existing?'PATCH':'POST', body });
        await refreshCatalog();state.adminEditing=null;render();
      });
      return;
    }
  });
  document.addEventListener('change',e=>{
    const key=e.target.dataset.bind;
    if(key==='statsFrom'||key==='statsTo') {state[key]=e.target.value;render();run(async () => { await refreshStats(); render(); });}
  });
  document.addEventListener('input',e=>{
    const key=e.target.dataset.bind;
    if(key==='adminOrderSearch'||key==='adminMenuSearch'){
      state[key]=e.target.value;
      // Keep the text cursor stable while updating the visible list.
      const input=e.target,pos=input.selectionStart;render();const target=document.querySelector('[data-bind="'+key+'"]');target?.focus();try{target?.setSelectionRange(pos,pos)}catch(_){}
    }
  });
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-action]');
    if (!target || target.disabled) return;
    if (target.classList.contains('ground-overlay') && e.target.closest('.ground-modal')) return;
    act(target.dataset.action, target.dataset);
  });
  document.addEventListener('keydown', e => {
    if (state.screen === 'member') {
      if (/^[0-9]$/.test(e.key)) act('key',{key:e.key});
      if (e.key === 'Backspace') act('key',{key:'←'});
    }
    if (e.key === 'Escape' && state.screen !== 'home') go('home');
  });
  Promise.all([refreshCatalog(), refreshStoreKind()]).then(render).catch(e => {
    document.getElementById('app').innerHTML = `<div class="page page-done"><h1>서버에 연결할 수 없어요</h1><p>${esc(e.message)}<br/>서버실행.bat으로 서버를 켠 뒤 http://localhost:3000 으로 접속해 주세요.</p><div class="done-actions"><button class="btn btn-brown" data-action="reload">다시 시도</button></div></div>`;
  });
})();
