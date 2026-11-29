// Data layer (메모리 버전). DB 없이 실행할 때 쓰고, mysqlStore.js 와 같은 함수 이름·같은 반환 모양을 가진다.
// 서버를 끄면 데이터는 사라진다. (STORE=mysql 이면 MySQL 버전을 쓴다)
const seed = require('./seed');
const { CANCELLED, STAGES } = require('../constants');

// 정렬 기준은 MySQL 버전의 ORDER BY 와 똑같이 맞춘다. (같은 값이면 이름의 코드 순서, utf8mb4_bin 과 동일)
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const add = (map, key, value) => map.set(key, (map.get(key) || 0) + value);
const entries = (map, keyName, valueName) => [...map].map(([k, v]) => ({ [keyName]: k, [valueName]: v }));

function createMemoryStore() {
  const categories = seed.CATEGORIES.map((name, i) => ({ id: i + 1, name }));
  const menus = seed.MENUS.map(({ cat, ...m }) => ({
    icedOnly: false,
    available: true,
    ...m,
    category_id: categories.find(c => c.name === cat).id,
  }));
  let orders = [];
  let nextCategoryId = categories.length + 1;
  let nextMenuId = Math.max(...menus.map(m => m.id)) + 1;
  let nextOrderId = 1001;
  const copy = value => structuredClone(value);

  return {
    kind: 'memory',
    async listCategories() { return copy(categories); },
    async listCategoriesWithCounts() {
      return categories.map(c => ({ ...c, menuCount: menus.filter(m => m.category_id === c.id).length }));
    },
    async getCategory(id) { const c = categories.find(x => x.id === id); return c ? copy(c) : null; },
    async findCategoryByName(name) { const c = categories.find(x => x.name === name); return c ? copy(c) : null; },
    async insertCategory(name) {
      const row = { id: nextCategoryId++, name };
      categories.push(row);
      return copy(row);
    },
    async updateCategory(id, name) {
      const row = categories.find(x => x.id === id);
      row.name = name;
      return copy(row);
    },
    async deleteCategory(id) { categories.splice(categories.findIndex(x => x.id === id), 1); },
    async countMenusInCategory(id) { return menus.filter(m => m.category_id === id).length; },

    async listMenus(categoryName) {
      const nameOf = m => categories.find(c => c.id === m.category_id)?.name ?? '기타';
      return copy(menus.map(m => ({ ...m, cat: nameOf(m) })).filter(m => !categoryName || m.cat === categoryName));
    },
    async getMenu(id) { const m = menus.find(x => x.id === id); return m ? copy(m) : null; },
    async insertMenu(data) {
      const row = { ...data, id: nextMenuId++ };
      menus.push(row);
      return copy(row);
    },
    async updateMenu(id, data) {
      const row = menus.find(x => x.id === id);
      Object.assign(row, data);
      return copy(row);
    },
    async deleteMenu(id) { menus.splice(menus.findIndex(x => x.id === id), 1); },

    async listOrders() { return copy(orders); },
    async getOrder(id) { const o = orders.find(x => x.id === id); return o ? copy(o) : null; },
    // MySQL 버전에서는 여기서 트랜잭션을 연다: ORDERS, ORDER_ITEM, PAYMENT INSERT 후 COMMIT, 오류 시 ROLLBACK.
    async insertOrder(data) {
      const row = { ...data, id: nextOrderId++ };
      orders.unshift(row);
      return copy(row);
    },
    async updateOrder(id, data) {
      const row = orders.find(x => x.id === id);
      Object.assign(row, data);
      return copy(row);
    },
    async clearOrders() { orders = []; },

    // 메모리 버전의 집계 (DB가 없을 때만 쓴다). MySQL 버전은 같은 결과를 SQL 로 계산한다.
    async aggregateStats({ from = '', to = '' } = {}) {
      const list = orders.filter(o => {
        const date = o.order_time.slice(0, 10);
        return o.status !== CANCELLED && (!from || date >= from) && (!to || date <= to);
      });
      const daily = new Map(), cats = new Map(), hours = new Map(), methods = new Map(), menuRows = new Map();
      let amount = 0, quantity = 0;
      for (const order of list) {
        amount += order.total;
        add(daily, order.order_time.slice(0, 10), order.total);
        add(hours, order.order_time.slice(11, 13), 1);
        add(methods, order.method, order.payment.payment_amount);
        for (const item of order.items) {
          const line = item.qty * item.price;
          quantity += item.qty;
          add(cats, item.category, line);
          const key = `${item.menuId}:${item.name}`;
          const row = menuRows.get(key) || { menuId: item.menuId, name: item.name, quantity: 0, amount: 0 };
          row.quantity += item.qty;
          row.amount += line;
          menuRows.set(key, row);
        }
      }
      return {
        summary: { orderCount: list.length, amount, quantity, average: list.length ? Math.round(amount / list.length) : 0 },
        daily: entries(daily, 'date', 'amount').sort((a, b) => byCode(a.date, b.date)),
        menus: [...menuRows.values()].sort((a, b) => b.quantity - a.quantity || b.amount - a.amount || byCode(a.name, b.name)),
        categories: entries(cats, 'category', 'amount').sort((a, b) => b.amount - a.amount || byCode(a.category, b.category)),
        hours: entries(hours, 'hour', 'count').sort((a, b) => byCode(a.hour, b.hour)),
        methods: entries(methods, 'method', 'amount').sort((a, b) => b.amount - a.amount || byCode(a.method, b.method)),
      };
    },
    async dashboardCounts() {
      return {
        orderCount: orders.length,
        revenue: orders.filter(o => o.status !== CANCELLED).reduce((t, o) => t + o.total, 0),
        delivered: orders.filter(o => o.status === STAGES[STAGES.length - 1]).length,
      };
    },
  };
}

module.exports = { createMemoryStore };
