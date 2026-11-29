// Data layer (MySQL 버전). memoryStore.js 와 같은 함수 이름·같은 반환 모양이라 services 코드는 그대로 쓴다.
// 모든 SQL은 prepared statement(?)로 값을 전달한다. 사용자 입력을 문자열에 이어 붙이지 않는다 (SQL injection 방지).
const mysql = require('mysql2/promise');
const { conflict, notFound } = require('../errors');
const { CANCELLED, STAGES } = require('../constants');

const DELETED_CATEGORY = '삭제된 메뉴'; // 메뉴가 삭제돼 category 를 알 수 없는 주문 항목의 통계용 이름

function poolConfig(env = process.env) {
  const cfg = {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD ?? '',
    database: env.DB_NAME || 'ground_cafe',
    waitForConnections: true,
    connectionLimit: Number(env.DB_POOL) || 5,
    charset: 'utf8mb4',
    dateStrings: true, // DATETIME 을 'YYYY-MM-DD HH:MM:SS' 문자열 그대로 받는다 (메모리 버전과 같은 모양)
    decimalNumbers: true,
  };
  if (/^(1|true|yes)$/i.test(env.DB_SSL || '')) cfg.ssl = { rejectUnauthorized: true }; // 외부 호스팅 DB(클라우드)용
  return cfg;
}

const bool = v => v === 1 || v === true;
const n = v => (v === undefined ? null : v);

const toCategory = r => ({ id: r.category_id, name: r.category_name });
const toMenu = r => ({
  id: r.menu_id,
  name: r.menu_name,
  en: r.menu_name_en ?? '',
  category_id: r.category_id,
  price: r.price,
  img: r.image,
  desc: r.description ?? '',
  featured: bool(r.featured),
  drink: bool(r.is_drink),
  icedOnly: bool(r.iced_only),
  available: bool(r.available),
});

const ORDER_SQL = `
  SELECT o.order_id, o.order_time, o.order_mode, o.total_price, o.order_status,
         p.payment_method, p.payment_amount, p.payment_time, p.payment_status
  FROM ORDERS o JOIN PAYMENT p ON p.order_id = o.order_id`;
const ITEM_SQL = `
  SELECT i.order_item_id, i.order_id, i.menu_id, i.menu_name, i.quantity, i.unit_price, i.temp, i.size, i.sugar,
         m.image, COALESCE(c.category_name, ?) AS category_name
  FROM ORDER_ITEM i
  LEFT JOIN MENU m     ON m.menu_id = i.menu_id
  LEFT JOIN CATEGORY c ON c.category_id = m.category_id`;

// 주문 행 + 항목 행 + 추가 옵션 행을 서비스가 쓰는 주문 객체로 조립한다.
function assembleOrders(orderRows, itemRows, extraRows) {
  const extrasByItem = new Map();
  for (const e of extraRows) {
    if (!extrasByItem.has(e.order_item_id)) extrasByItem.set(e.order_item_id, []);
    extrasByItem.get(e.order_item_id).push(e.extra_name);
  }
  const itemsByOrder = new Map();
  for (const i of itemRows) {
    const drink = i.temp !== null;
    const item = {
      menuId: i.menu_id,
      name: i.menu_name,
      img: i.image,
      drink,
      category: i.category_name,
      extras: extrasByItem.get(i.order_item_id) ?? [],
      price: i.unit_price,
      qty: i.quantity,
    };
    if (drink) Object.assign(item, { temp: i.temp, size: i.size, sugar: i.sugar });
    if (!itemsByOrder.has(i.order_id)) itemsByOrder.set(i.order_id, []);
    itemsByOrder.get(i.order_id).push(item);
  }
  return orderRows.map(o => ({
    id: o.order_id,
    order_time: o.order_time,
    mode: o.order_mode,
    method: o.payment_method,
    items: itemsByOrder.get(o.order_id) ?? [],
    total: o.total_price,
    status: o.order_status,
    payment: {
      payment_method: o.payment_method,
      payment_amount: o.payment_amount,
      payment_time: o.payment_time,
      payment_status: o.payment_status,
    },
  }));
}

// ── 관리자 통계: MySQL 이 SUM · COUNT · AVG · GROUP BY 로 집계한 결과를 그대로 돌려준다 ──
// db/09_admin_stats_queries.sql 에 같은 쿼리가 있어 Workbench 에서 화면 숫자와 직접 비교할 수 있다.
// 조건(WHERE)은 취소 주문 제외 + 선택한 기간. 값은 모두 ? 로 전달한다.
function statsWhere({ from, to }) {
  const cond = ['o.order_status <> ?'];
  const params = [CANCELLED];
  if (from) { cond.push('o.order_time >= ?'); params.push(from); }
  if (to) { cond.push('o.order_time < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(to); }
  return { where: 'WHERE ' + cond.join(' AND '), params };
}
const STATS_SQL = {
  // 요약: 주문 건수 · 매출 합계 · 평균 주문 금액
  summary: w => `SELECT COUNT(*) AS orderCount, COALESCE(SUM(o.total_price), 0) AS amount,
                        COALESCE(ROUND(AVG(o.total_price)), 0) AS average
                 FROM ORDERS o ${w}`,
  // 판매 수량
  quantity: w => `SELECT COALESCE(SUM(i.quantity), 0) AS quantity
                  FROM ORDER_ITEM i JOIN ORDERS o ON o.order_id = i.order_id ${w}`,
  // ① 일별 매출
  daily: w => `SELECT DATE_FORMAT(o.order_time, '%Y-%m-%d') AS sales_date, SUM(o.total_price) AS amount
               FROM ORDERS o ${w}
               GROUP BY sales_date ORDER BY sales_date`,
  // ② 메뉴별 판매량 (메뉴가 삭제돼도 주문 당시 이름으로 집계)
  menus: w => `SELECT i.menu_id, i.menu_name, SUM(i.quantity) AS quantity, SUM(i.quantity * i.unit_price) AS amount
               FROM ORDER_ITEM i JOIN ORDERS o ON o.order_id = i.order_id ${w}
               GROUP BY i.menu_id, i.menu_name
               ORDER BY quantity DESC, amount DESC, i.menu_name COLLATE utf8mb4_bin`,
  // ③ 카테고리별 매출 (삭제된 메뉴도 빠지지 않게 LEFT JOIN)
  categories: w => `SELECT category, amount FROM (
                      SELECT COALESCE(c.category_name, '${DELETED_CATEGORY}') AS category, SUM(i.quantity * i.unit_price) AS amount
                      FROM ORDER_ITEM i
                      JOIN ORDERS o        ON o.order_id = i.order_id
                      LEFT JOIN MENU m     ON m.menu_id = i.menu_id
                      LEFT JOIN CATEGORY c ON c.category_id = m.category_id
                      ${w}
                      GROUP BY category) t
                    ORDER BY amount DESC, category COLLATE utf8mb4_bin`,
  // ④ 시간대별 주문 건수
  hours: w => `SELECT DATE_FORMAT(o.order_time, '%H') AS hour, COUNT(*) AS count
               FROM ORDERS o ${w}
               GROUP BY hour ORDER BY hour`,
  // ⑤ 결제수단별 매출
  methods: w => `SELECT p.payment_method AS method, SUM(p.payment_amount) AS amount
                 FROM ORDERS o JOIN PAYMENT p ON p.order_id = o.order_id ${w}
                 GROUP BY p.payment_method
                 ORDER BY amount DESC, p.payment_method COLLATE utf8mb4_bin`,
};
// 관리자 화면 상단 카드: 누적 주문 건수(취소 포함) · 누적 매출(취소 제외) · 전달 완료 건수
const DASHBOARD_SQL = `SELECT COUNT(*) AS orderCount,
         COALESCE(SUM(CASE WHEN order_status <> ? THEN total_price ELSE 0 END), 0) AS revenue,
         COALESCE(SUM(order_status = ?), 0) AS delivered
  FROM ORDERS`;

async function createMysqlStore(env = process.env) {
  const pool = mysql.createPool(poolConfig(env));
  const logSql = /^(1|true|yes)$/i.test(env.LOG_SQL || ''); // LOG_SQL=1 이면 통계 SQL 을 서버 콘솔에 출력 (시연용)
  // 시작할 때 한 번 연결해 보고, 안 되면 이유를 바로 알린다.
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    await pool.end().catch(() => {});
    throw new Error(`MySQL에 연결할 수 없습니다 (${err.code || err.message}). DB_HOST / DB_USER / DB_PASSWORD / DB_NAME 설정과 MySQL 실행 여부를 확인해 주세요.`);
  }

  const one = async (sql, params = []) => (await pool.execute(sql, params))[0][0] ?? null;
  const all = async (sql, params = []) => (await pool.execute(sql, params))[0];
  const dup = (err, message, code) => { if (err.errno === 1062) throw conflict(message, code); throw err; };

  async function withTransaction(fn) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback(); // 하나라도 실패하면 ORDERS · ORDER_ITEM · PAYMENT 전부 취소
      throw err;
    } finally {
      conn.release();
    }
  }

  async function readOrders(where = '', params = []) {
    const orderRows = await all(`${ORDER_SQL} ${where} ORDER BY o.order_id DESC`, params);
    if (!orderRows.length) return [];
    const itemWhere = where ? `WHERE i.order_id ${where.replace(/^WHERE o\.order_id/, '')}` : '';
    const itemRows = await all(`${ITEM_SQL} ${itemWhere} ORDER BY i.order_item_id`, [DELETED_CATEGORY, ...params]);
    const ids = itemRows.map(i => i.order_item_id);
    const extraRows = !ids.length ? [] : await all(
      `SELECT e.order_item_id, e.extra_name FROM ORDER_ITEM_EXTRA e
       ${where ? `WHERE e.order_item_id IN (${ids.map(() => '?').join(',')})` : ''} ORDER BY e.order_item_id, e.extra_name`,
      where ? ids : []);
    return assembleOrders(orderRows, itemRows, extraRows);
  }
  const readMenu = async id => { const r = await one('SELECT * FROM MENU WHERE menu_id = ?', [id]); return r ? toMenu(r) : null; };

  return {
    kind: 'mysql',
    pool,
    async close() { await pool.end(); },

    async listCategories() { return (await all('SELECT * FROM CATEGORY ORDER BY category_id')).map(toCategory); },
    // 카테고리별 메뉴 수 (관리자 메뉴 관리 화면) : LEFT JOIN + COUNT + GROUP BY
    async listCategoriesWithCounts() {
      const rows = await all(
        `SELECT c.category_id, c.category_name, COUNT(m.menu_id) AS menu_count
         FROM CATEGORY c LEFT JOIN MENU m ON m.category_id = c.category_id
         GROUP BY c.category_id, c.category_name ORDER BY c.category_id`);
      return rows.map(r => ({ ...toCategory(r), menuCount: r.menu_count }));
    },
    async getCategory(id) { const r = await one('SELECT * FROM CATEGORY WHERE category_id = ?', [id]); return r ? toCategory(r) : null; },
    async findCategoryByName(name) { const r = await one('SELECT * FROM CATEGORY WHERE category_name = ?', [name]); return r ? toCategory(r) : null; },
    async insertCategory(name) {
      try {
        const [res] = await pool.execute('INSERT INTO CATEGORY (category_name) VALUES (?)', [name]);
        return { id: res.insertId, name };
      } catch (err) { return dup(err, '이미 있는 카테고리입니다.', 'CATEGORY_EXISTS'); }
    },
    async updateCategory(id, name) {
      try { await pool.execute('UPDATE CATEGORY SET category_name = ? WHERE category_id = ?', [name, id]); }
      catch (err) { dup(err, '이미 있는 카테고리입니다.', 'CATEGORY_EXISTS'); }
      return { id, name };
    },
    async deleteCategory(id) { await pool.execute('DELETE FROM CATEGORY WHERE category_id = ?', [id]); },
    async countMenusInCategory(id) { return (await one('SELECT COUNT(*) AS n FROM MENU WHERE category_id = ?', [id])).n; },

    // 카테고리 이름은 JOIN 으로, 카테고리 필터는 WHERE 로 DB가 처리한다.
    async listMenus(categoryName = '') {
      const rows = await all(
        `SELECT m.*, c.category_name FROM MENU m JOIN CATEGORY c ON c.category_id = m.category_id
         ${categoryName ? 'WHERE c.category_name = ?' : ''} ORDER BY m.menu_id`, categoryName ? [categoryName] : []);
      return rows.map(r => ({ ...toMenu(r), cat: r.category_name }));
    },
    getMenu: readMenu,
    async insertMenu(d) {
      try {
        const [res] = await pool.execute(
          `INSERT INTO MENU (category_id, menu_name, menu_name_en, price, description, image, available, is_drink, iced_only, featured)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [d.category_id, d.name, n(d.en), d.price, n(d.desc), d.img, +!!d.available, +!!d.drink, +!!d.icedOnly, +!!d.featured]);
        return readMenu(res.insertId);
      } catch (err) { return dup(err, '이미 있는 메뉴 이름입니다.', 'MENU_EXISTS'); }
    },
    async updateMenu(id, d) {
      try {
        await pool.execute(
          `UPDATE MENU SET category_id = ?, menu_name = ?, menu_name_en = ?, price = ?, description = ?, image = ?,
                           available = ?, is_drink = ?, iced_only = ?, featured = ? WHERE menu_id = ?`,
          [d.category_id, d.name, n(d.en), d.price, n(d.desc), d.img, +!!d.available, +!!d.drink, +!!d.icedOnly, +!!d.featured, id]);
      } catch (err) { dup(err, '이미 있는 메뉴 이름입니다.', 'MENU_EXISTS'); }
      return readMenu(id);
    },
    // 주문 기록이 있어도 삭제할 수 있다: ORDER_ITEM.menu_id 만 NULL 이 되고 이름·가격은 그대로 남는다 (ON DELETE SET NULL).
    async deleteMenu(id) { await pool.execute('DELETE FROM MENU WHERE menu_id = ?', [id]); },

    async listOrders() { return readOrders(); },
    async getOrder(id) { return (await readOrders('WHERE o.order_id = ?', [id]))[0] ?? null; },

    // ORDERS · ORDER_ITEM · ORDER_ITEM_EXTRA · PAYMENT 를 하나의 트랜잭션으로 저장한다 (COMMIT / 오류 시 ROLLBACK).
    async insertOrder(d) {
      let orderId;
      try {
        orderId = await withTransaction(async conn => {
          const [o] = await conn.execute(
            'INSERT INTO ORDERS (order_time, order_mode, total_price, order_status) VALUES (?, ?, ?, ?)',
            [d.order_time, d.mode, d.total, d.status]);
          const id = o.insertId; // 주문번호를 변수에 저장해 이후 모든 INSERT 에 사용
          for (const it of d.items) {
            const [r] = await conn.execute(
              `INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price, temp, size, sugar)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [id, it.menuId, it.name, it.qty, it.price, it.drink ? it.temp : null, it.drink ? it.size : null, it.drink ? it.sugar : null]);
            for (const extra of it.extras ?? []) {
              await conn.execute('INSERT INTO ORDER_ITEM_EXTRA (order_item_id, extra_name) VALUES (?, ?)', [r.insertId, extra]);
            }
          }
          await conn.execute(
            'INSERT INTO PAYMENT (order_id, payment_method, payment_amount, payment_time, payment_status) VALUES (?, ?, ?, ?, ?)',
            [id, d.payment.payment_method, d.payment.payment_amount, d.payment.payment_time, d.payment.payment_status]);
          return id;
        });
      } catch (err) {
        // 주문을 만드는 사이에 메뉴가 삭제된 경우
        if (err.errno === 1452) throw conflict('주문하는 사이에 메뉴가 바뀌었습니다. 다시 확인해 주세요.', 'MENU_CHANGED');
        throw err;
      }
      return this.getOrder(orderId);
    },
    async updateOrder(id, patch) {
      await withTransaction(async conn => {
        if (patch.status !== undefined) await conn.execute('UPDATE ORDERS SET order_status = ? WHERE order_id = ?', [patch.status, id]);
        if (patch.payment?.payment_status !== undefined) {
          await conn.execute('UPDATE PAYMENT SET payment_status = ? WHERE order_id = ?', [patch.payment.payment_status, id]);
        }
      });
      const order = await this.getOrder(id);
      if (!order) throw notFound('주문을 찾을 수 없습니다.', 'ORDER_NOT_FOUND');
      return order;
    },
    // DELETE 는 AUTO_INCREMENT 를 되돌리지 않으므로 주문번호를 재사용하지 않는다. ORDER_ITEM · PAYMENT 는 ON DELETE CASCADE 로 함께 삭제된다.
    async clearOrders() { await pool.execute('DELETE FROM ORDERS'); },

    // 여러 집계 쿼리를 하나의 읽기 전용 트랜잭션에서 실행해, 중간에 주문이 들어와도 같은 시점의 숫자를 보여 준다.
    async aggregateStats(range = {}) {
      const { where, params } = statsWhere(range);
      const conn = await pool.getConnection();
      try {
        await conn.query('START TRANSACTION READ ONLY');
        const run = async name => {
          const sql = STATS_SQL[name](where);
          if (logSql) console.log(`[SQL ${name}] ${sql.replace(/\s+/g, ' ').trim()}  -- ${JSON.stringify(params)}`);
          return (await conn.execute(sql, params))[0];
        };
        const [summary] = await run('summary');
        const [qty] = await run('quantity');
        const result = {
          summary: { orderCount: summary.orderCount, amount: summary.amount, quantity: qty.quantity, average: summary.average },
          daily: (await run('daily')).map(r => ({ date: r.sales_date, amount: r.amount })),
          menus: (await run('menus')).map(r => ({ menuId: r.menu_id, name: r.menu_name, quantity: r.quantity, amount: r.amount })),
          categories: (await run('categories')).map(r => ({ category: r.category, amount: r.amount })),
          hours: (await run('hours')).map(r => ({ hour: r.hour, count: r.count })),
          methods: (await run('methods')).map(r => ({ method: r.method, amount: r.amount })),
        };
        await conn.query('COMMIT');
        return result;
      } catch (err) {
        await conn.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        conn.release();
      }
    },
    async dashboardCounts() {
      return one(DASHBOARD_SQL, [CANCELLED, STAGES[STAGES.length - 1]]);
    },
  };
}

module.exports = { createMysqlStore, poolConfig };
