const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { createStoreFromEnv } = require('../src/store');
const { initDb } = require('../src/store/initDb');

// STORE=mysql 이면 시험용 DB(기본 ground_cafe_test)를 매번 새로 만들어 같은 시험을 MySQL로도 돌린다.
const testEnv = { ...process.env, STORE: process.env.STORE === 'mysql' ? 'mysql' : 'memory', DB_NAME: process.env.DB_NAME_TEST || 'ground_cafe_test', DB_AUTO_INIT: 'no' };
// 시험은 시험용 DB를 지우고 다시 만든다. 실수로 실제(발표용) DB를 지우지 않도록 이름을 검사한다.
if (testEnv.STORE === 'mysql' && (!/^[A-Za-z0-9_]+_test$/i.test(testEnv.DB_NAME) || testEnv.DB_NAME.toLowerCase() === (process.env.DB_NAME || 'ground_cafe').toLowerCase())) {
  throw new Error('시험용 DB는 실제 DB와 다른 이름이고 _test 로 끝나야 합니다. DB_NAME_TEST 를 확인하세요.');
}

let server, base, store;

async function listen() {
  if (store && store.close) await store.close();
  store = null;
  if (testEnv.STORE === 'mysql') await initDb(testEnv, { reset: true });
  store = await createStoreFromEnv(testEnv);
  return new Promise(resolve => {
    const s = createApp({ store }).listen(0, '127.0.0.1', () => resolve(s));
  });
}

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

const latte = (over = {}) => ({ menuId: 2, qty: 1, temp: 'HOT', size: 'G', sugar: '기본', extras: [], ...over });
const order = (items, over = {}) => ({ mode: '매장', method: '카드', items, ...over });

beforeEach(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  server = await listen();
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { if (server) await new Promise(resolve => server.close(resolve)); if (store && store.close) await store.close(); });

test('메뉴와 카테고리를 조회한다', async () => {
  const menus = await call('GET', '/menus');
  assert.equal(menus.status, 200);
  assert.equal(menus.data.length, 13);
  const dessert = await call('GET', `/menus?category=${encodeURIComponent('디저트')}`);
  assert.ok(dessert.data.length > 0 && dessert.data.every(m => m.cat === '디저트'));
  assert.equal((await call('GET', '/categories')).data.length, 4);
});

test('주문 금액은 서버가 옵션까지 계산하고, 화면이 보낸 가격은 무시한다', async () => {
  const res = await call('POST', '/orders', order([
    latte({ qty: 2, size: 'V', extras: ['샷 추가', '휘핑 크림'], price: 1 }),
    { menuId: 9, qty: 1 },
  ], { total: 1 }));
  assert.equal(res.status, 201);
  assert.equal(res.data.id, 1001);
  assert.equal(res.data.items[0].price, 4500 + 500 + 1000);
  assert.equal(res.data.total, 6000 * 2 + 6000);
  assert.equal(res.data.status, '주문접수');
  assert.equal(res.data.payment.payment_amount, res.data.total);
  assert.deepEqual((await call('GET', '/orders/1001')).data, res.data);
});

test('잘못된 주문은 저장하지 않는다', async () => {
  const bad = [
    [order([]), 400],
    [order('x'), 400],
    [order([latte({ qty: 0 })]), 400],
    [order([latte({ qty: -5 })]), 400],
    [order([latte({ qty: 1.5 })]), 400],
    [order([latte({ qty: 31 })]), 400],
    [order([latte({ qty: '2' })]), 400],
    [order([latte({ menuId: 999 })]), 404],
    [order([latte({ size: 'XL' })]), 400],
    [order([latte({ extras: ['샷 추가', '샷 추가'] })]), 400],
    [order([latte({ extras: ['금가루'] })]), 400],
    [order([latte({ menuId: 5, temp: 'HOT' })]), 400],
    [order([latte()], { mode: '배달' }), 400],
    [order([latte()], { method: '현금' }), 400],
    [order([latte(), 'x']), 400],
    [[], 400],
  ];
  for (const [body, status] of bad) {
    const res = await call('POST', '/orders', body);
    assert.equal(res.status, status, JSON.stringify(body));
    assert.ok(res.data.error.code);
  }
  assert.equal((await call('POST', '/orders', '{broken')).status, 400);
  assert.equal((await call('GET', '/admin/orders')).data.length, 0);

  // MySQL 전용: 주문과 첫 항목을 넣은 뒤 두 번째 항목에서 DB CHECK(quantity > 0)를 일부러 어기게 한다.
  // 트랜잭션이 ROLLBACK 되어 네 테이블 어디에도 주문 일부가 남지 않아야 한다.
  if (store.kind === 'mysql') {
    const item = { menuId: 2, name: '카페라떼', qty: 1, price: 5000, drink: true, temp: 'ICE', size: 'G', sugar: '기본', extras: ['샷 추가'] };
    const stamp = '2026-11-29 10:00:00';
    await assert.rejects(store.insertOrder({ order_time: stamp, mode: '매장', total: 5000, status: '주문접수',
      items: [item, { ...item, qty: 0 }], payment: { payment_method: '카드', payment_amount: 5000, payment_time: stamp, payment_status: '모의결제완료' } }));
    for (const table of ['ORDERS', 'ORDER_ITEM', 'ORDER_ITEM_EXTRA', 'PAYMENT']) {
      const [[row]] = await store.pool.execute(`SELECT COUNT(*) AS n FROM ${table}`);
      assert.equal(Number(row.n), 0, table);
    }
  }
});

test('품절 메뉴와 바뀐 가격은 409로 막는다', async () => {
  await call('PATCH', '/admin/menus/2', { available: false });
  const soldOut = await call('POST', '/orders', order([latte()]));
  assert.equal(soldOut.status, 409);
  assert.equal(soldOut.data.error.code, 'MENU_UNAVAILABLE');

  await call('PATCH', '/admin/menus/2', { available: true, price: 4900 });
  const changed = await call('POST', '/orders', order([latte()], { expectedTotal: 4500 }));
  assert.equal(changed.status, 409);
  assert.equal(changed.data.error.code, 'PRICE_CHANGED');
  assert.equal((await call('POST', '/orders', order([latte()], { expectedTotal: 4900 }))).status, 201);
});

test('저가 음료의 S 사이즈도 금액이 음수가 되지 않는다', async () => {
  const menu = await call('POST', '/admin/menus', { name: '물', price: 100, category_id: 1, img: 'americano', drink: true });
  const res = await call('POST', '/orders', order([latte({ menuId: menu.data.id, size: 'T' })]));
  assert.equal(res.data.total, 0);
});

test('주문 상태는 순서대로만 바뀐다', async () => {
  const { data: { id } } = await call('POST', '/orders', order([latte()]));
  const patch = status => call('PATCH', `/admin/orders/${id}/status`, { status });
  assert.equal((await patch('조리완료')).status, 409);
  assert.equal((await patch('없는상태')).status, 400);
  for (const status of ['조리중', '조리완료', '전달완료']) assert.equal((await patch(status)).data.status, status);
  assert.equal((await patch('주문취소')).status, 409);
  assert.equal((await call('POST', `/orders/${id}/cancel`)).status, 409);
});

test('접수 상태 주문만 취소되고 매출에서 빠진다', async () => {
  await call('POST', '/orders', order([latte()]));
  const second = await call('POST', '/orders', order([latte({ qty: 2 })]));
  const cancelled = await call('POST', `/orders/${second.data.id}/cancel`);
  assert.equal(cancelled.data.status, '주문취소');
  assert.equal(cancelled.data.payment.payment_status, '모의취소');
  const stats = await call('GET', '/admin/stats');
  assert.equal(stats.data.summary.orderCount, 1);
  assert.equal(stats.data.summary.amount, 4500);
  assert.equal(stats.data.summary.quantity, 1);
});

test('통계는 일별, 메뉴별, 카테고리별로 집계하고 기간을 검사한다', async () => {
  await call('POST', '/orders', order([latte({ qty: 3 }), { menuId: 9, qty: 1 }], { method: '포인트' }));
  await call('POST', '/orders', order([{ menuId: 9, qty: 2 }]));
  const { data } = await call('GET', '/admin/stats');
  assert.equal(data.summary.amount, 4500 * 3 + 6000 * 3);
  assert.equal(data.menus[0].quantity, 3);
  assert.equal(data.daily.length, 1);
  assert.deepEqual(data.categories.map(x => x.category).sort(), ['디저트', '커피'].sort());
  assert.deepEqual(data.methods.find(x => x.method === '포인트').amount, 4500 * 3 + 6000);
  // 다섯 가지 통계의 합계가 서로 맞는지
  assert.equal(data.daily[0].amount, data.summary.amount);
  assert.equal(data.summary.quantity, 6);
  assert.equal(data.summary.orderCount, 2);
  assert.equal(data.summary.average, 15750);
  assert.equal(data.hours.reduce((sum, x) => sum + x.count, 0), 2);
  assert.equal(data.categories.reduce((sum, x) => sum + x.amount, 0), data.summary.amount);
  assert.equal(data.methods.reduce((sum, x) => sum + x.amount, 0), data.summary.amount);
  // 시작일 = 종료일이면 그날 하루 전체가 포함된다
  const sameDay = await call('GET', `/admin/stats?from=${data.daily[0].date}&to=${data.daily[0].date}`);
  assert.deepEqual(sameDay.data, data);

  const empty = (await call('GET', '/admin/stats?from=2000-01-01&to=2000-01-02')).data;
  assert.deepEqual(empty, { summary: { orderCount: 0, amount: 0, quantity: 0, average: 0 }, daily: [], menus: [], categories: [], hours: [], methods: [], source: testEnv.STORE });
  for (const q of ['from=2026-13-45', 'from=2026-02-31', 'from=abc', 'from=2026-02-02&to=2026-02-01', 'from=a&from=b']) {
    assert.equal((await call('GET', `/admin/stats?${q}`)).status, 400, q);
  }
});

test('메뉴를 수정하거나 지워도 지난 주문 기록은 그대로다', async () => {
  const { data: placed } = await call('POST', '/orders', order([latte()]));
  await call('PATCH', '/admin/menus/2', { name: '새 이름', price: 9000 });
  assert.equal((await call('DELETE', '/admin/menus/2')).status, 204);
  const { data } = await call('GET', `/orders/${placed.id}`);
  assert.equal(data.items[0].name, '카페라떼');
  assert.equal(data.total, 4500);
  assert.equal((await call('POST', '/orders', order([latte()]))).status, 404);
  // 통계도 주문 당시 이름·단가로 남고, MySQL 에서는 카테고리를 알 수 없어 '삭제된 메뉴'로 묶인다
  const stats = (await call('GET', '/admin/stats')).data;
  assert.equal(stats.menus[0].name, '카페라떼');
  assert.equal(stats.menus[0].amount, 4500);
  if (store.kind === 'mysql') assert.equal(stats.categories[0].category, '삭제된 메뉴');
});

test('메뉴와 카테고리 입력을 검사한다', async () => {
  const valid = { name: '신메뉴', price: 1000, category_id: 1, img: 'americano' };
  assert.equal((await call('POST', '/admin/menus', valid)).status, 201);
  for (const over of [{ name: ' ' }, { price: -1 }, { price: 1.5 }, { price: '1000' }, { category_id: 99 }, { img: '../x' }, { drink: 'yes' }]) {
    assert.equal((await call('POST', '/admin/menus', { ...valid, ...over })).status, 400, JSON.stringify(over));
  }
  assert.equal((await call('PATCH', '/admin/menus/999', { price: 1 })).status, 404);
  assert.equal((await call('PATCH', '/admin/menus/abc', { price: 1 })).status, 400);

  const created = await call('POST', '/admin/categories', { name: '시즌' });
  assert.equal(created.status, 201);
  assert.equal((await call('POST', '/admin/categories', { name: '시즌' })).status, 409);
  assert.equal((await call('POST', '/admin/categories', { name: '전체' })).status, 400);
  assert.equal((await call('DELETE', '/admin/categories/1')).status, 409);
  assert.equal((await call('PATCH', '/admin/categories/1', { name: '시즌' })).status, 409);
  assert.equal((await call('PATCH', '/admin/categories/1', { name: '원두커피' })).status, 200);
  assert.equal((await call('GET', '/menus')).data.find(m => m.id === 1).cat, '원두커피');
  assert.equal((await call('DELETE', `/admin/categories/${created.data.id}`)).status, 204);
});

test('없는 주소와 주문번호는 404, 잘못된 번호는 400이다', async () => {
  assert.equal((await call('GET', '/orders/9999')).status, 404);
  assert.equal((await call('GET', '/orders/abc')).status, 400);
  assert.equal((await call('GET', '/nope')).status, 404);
});

test('주문 초기화 후에도 주문번호를 재사용하지 않는다', async () => {
  await call('POST', '/orders', order([latte()]));
  assert.equal((await call('DELETE', '/admin/orders')).status, 204);
  assert.equal((await call('GET', '/admin/orders')).data.length, 0);
  assert.equal((await call('POST', '/orders', order([latte()]))).data.id, 1002);
});

test('BASIC_AUTH를 켜면 로그인 없이는 화면과 API가 막히고, 상태 확인만 열려 있다', async () => {
  const guarded = await new Promise(resolve => {
    const s = createApp({ auth: 'demo:secret' }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const root = `http://127.0.0.1:${guarded.address().port}`;
  try {
    assert.equal((await fetch(root + '/api/menus')).status, 401);
    assert.equal((await fetch(root + '/api/admin/orders', { method: 'DELETE' })).status, 401);
    assert.equal((await fetch(root + '/')).status, 401);
    const bad = 'Basic ' + Buffer.from('demo:wrong').toString('base64');
    assert.equal((await fetch(root + '/api/menus', { headers: { Authorization: bad } })).status, 401);
    const ok = 'Basic ' + Buffer.from('demo:secret').toString('base64');
    assert.equal((await fetch(root + '/api/menus', { headers: { Authorization: ok } })).status, 200);
    assert.equal((await fetch(root + '/healthz')).status, 200);
  } finally {
    await new Promise(resolve => guarded.close(resolve));
  }
});

// ── 통계는 저장소(MySQL이면 SUM · GROUP BY 쿼리)가 집계한다 ──
async function placeStatsOrders() {
  await call('POST', '/orders', order([latte({ qty: 3 }), { menuId: 9, qty: 1 }], { method: '포인트' })); // 13500 + 6000
  await call('POST', '/orders', order([{ menuId: 9, qty: 2 }]));                                         // 12000 (카드)
  const cancelled = await call('POST', '/orders', order([latte({ qty: 5 })]));                          // 취소 → 제외
  await call('POST', `/orders/${cancelled.data.id}/cancel`);
}

test('통계 API는 주문 목록을 받아 Express에서 더하지 않고, 저장소의 집계 결과를 그대로 쓴다', async () => {
  await placeStatsOrders();
  store.listOrders = async () => { throw new Error('통계 계산에 주문 목록(listOrders)을 쓰면 안 됩니다.'); };
  const { status, data } = await call('GET', '/admin/stats');
  assert.equal(status, 200);
  assert.equal(data.source, process.env.STORE === 'mysql' ? 'mysql' : 'memory');
  assert.deepEqual(data.summary, { orderCount: 2, amount: 31500, quantity: 6, average: 15750 });
  assert.equal(data.daily.length, 1);
  assert.equal(data.daily[0].amount, 31500);
  // 판매 수량이 같으면(3개) 매출이 큰 메뉴가 먼저
  assert.deepEqual(data.menus.map(m => [m.name, m.quantity, m.amount]), [['바스크 치즈케이크', 3, 18000], ['카페라떼', 3, 13500]]);
  assert.deepEqual(data.categories, [{ category: '디저트', amount: 18000 }, { category: '커피', amount: 13500 }]);
  assert.deepEqual(data.methods, [{ method: '포인트', amount: 19500 }, { method: '카드', amount: 12000 }]);
  assert.equal(data.hours.reduce((t, h) => t + h.count, 0), 2);
});

test('관리자 상단 카드 숫자도 저장소가 집계한다 (취소 포함 건수 · 취소 제외 매출 · 전달 완료)', async () => {
  await placeStatsOrders();
  for (const s of ['조리중', '조리완료', '전달완료']) await call('PATCH', '/admin/orders/1001/status', { status: s });
  store.listOrders = async () => { throw new Error('카드 숫자에 주문 목록을 쓰면 안 됩니다.'); };
  const { data } = await call('GET', '/admin/dashboard');
  assert.deepEqual({ ...data, source: undefined }, { orderCount: 3, revenue: 31500, delivered: 1, source: undefined });
  assert.equal((await call('GET', '/info')).data.store, process.env.STORE === 'mysql' ? 'mysql' : 'memory');
});

test('카테고리 필터는 저장소가 처리하고, 없는 카테고리면 빈 목록이다', async () => {
  const coffee = await call('GET', `/menus?category=${encodeURIComponent('커피')}`);
  assert.ok(coffee.data.length > 0 && coffee.data.every(m => m.cat === '커피'));
  assert.deepEqual((await call('GET', `/menus?category=${encodeURIComponent('없는카테고리')}`)).data, []);
  assert.deepEqual((await call('GET', '/menus?category=a&category=b')).data, []);
  const cats = (await call('GET', '/categories')).data;
  assert.equal(cats.find(c => c.name === '커피').menuCount, coffee.data.length);
  assert.equal(cats.reduce((t, c) => t + c.menuCount, 0), 13);
});

test('MySQL: 화면에 나가는 통계 숫자가 Workbench에서 직접 실행한 SQL 결과와 같다', { skip: process.env.STORE !== 'mysql' }, async () => {
  await placeStatsOrders();
  const mysql = require('mysql2/promise');
  const { poolConfig } = require('../src/store/mysqlStore');
  const { waitForConnections, connectionLimit, ...cfg } = poolConfig(testEnv);
  const conn = await mysql.createConnection(cfg);
  try {
    const [rows] = await conn.query(
      `SELECT i.menu_name, SUM(i.quantity) AS sold_qty, SUM(i.quantity * i.unit_price) AS sales
       FROM ORDER_ITEM i JOIN ORDERS o ON o.order_id = i.order_id
       WHERE o.order_status <> '주문취소'
       GROUP BY i.menu_id, i.menu_name ORDER BY sold_qty DESC, sales DESC`);
    const { data } = await call('GET', '/admin/stats');
    assert.deepEqual(data.menus.map(m => [m.name, m.quantity, m.amount]), rows.map(r => [r.menu_name, Number(r.sold_qty), Number(r.sales)]));
  } finally { await conn.end(); }
});
