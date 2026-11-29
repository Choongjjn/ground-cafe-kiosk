const c = require('../constants');
const { badRequest, conflict, notFound } = require('../errors');
const { isPlainObject, requireBody, parseId } = require('./validate');

const pad = n => String(n).padStart(2, '0');
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// 화면의 unitPrice와 같은 계산식. 금액은 화면이 보낸 값을 믿지 않고 항상 여기서 정한다.
function unitPrice(menu, options) {
  if (!menu.drink) return menu.price;
  return Math.max(0, menu.price + c.SIZE_PRICE[options.size] + options.extras.length * c.EXTRA_PRICE);
}

function drinkOptions(item, menu) {
  const extras = item.extras ?? [];
  if (!c.SIZES.includes(item.size)) throw badRequest(`${menu.name}: 사이즈가 올바르지 않습니다.`);
  if (!c.TEMPS.includes(item.temp)) throw badRequest(`${menu.name}: 온도 선택이 올바르지 않습니다.`);
  if (!c.SUGARS.includes(item.sugar)) throw badRequest(`${menu.name}: 당도 선택이 올바르지 않습니다.`);
  if (!Array.isArray(extras) || extras.some(x => !c.EXTRAS.includes(x)) || new Set(extras).size !== extras.length) {
    throw badRequest(`${menu.name}: 추가 옵션이 올바르지 않습니다.`);
  }
  if (menu.icedOnly && item.temp !== 'ICE') throw badRequest(`${menu.name}은(는) ICE로만 주문할 수 있습니다.`);
  return { temp: item.temp, size: item.size, sugar: item.sugar, extras: [...extras] };
}

// 진행 단계는 한 칸씩만 앞으로 가고, 취소는 주문접수 상태에서만 된다.
function allowedNext(status) {
  const next = c.STAGES[c.STAGES.indexOf(status) + 1];
  if (status === c.CANCELLED || !next) return [];
  return status === c.STAGES[0] ? [next, c.CANCELLED] : [next];
}

function createOrderService(store) {
  async function buildItem(item, categories) {
    if (!isPlainObject(item)) throw badRequest('주문 항목 형식이 올바르지 않습니다.');
    if (!Number.isSafeInteger(item.menuId)) throw badRequest('메뉴 ID가 올바르지 않습니다.');
    const menu = await store.getMenu(item.menuId);
    if (!menu) throw notFound(`메뉴(${item.menuId})를 찾을 수 없습니다.`, 'MENU_NOT_FOUND');
    if (!menu.available) throw conflict(`${menu.name}은(는) 현재 품절입니다.`, 'MENU_UNAVAILABLE');
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > c.MAX_QTY) {
      throw badRequest(`${menu.name}: 수량은 1~${c.MAX_QTY} 사이의 정수여야 합니다.`);
    }
    const options = menu.drink ? drinkOptions(item, menu) : { extras: [] };
    // 메뉴가 나중에 바뀌어도 주문 기록은 그대로 남도록 당시 이름과 가격을 저장한다.
    return {
      menuId: menu.id,
      name: menu.name,
      img: menu.img,
      drink: menu.drink,
      category: categories.find(x => x.id === menu.category_id)?.name ?? '기타',
      ...options,
      price: unitPrice(menu, options),
      qty: item.qty,
    };
  }

  async function requireOrder(rawId) {
    const order = await store.getOrder(parseId(rawId, '주문번호'));
    if (!order) throw notFound('주문을 찾을 수 없습니다.', 'ORDER_NOT_FOUND');
    return order;
  }

  async function changeStatus(order, next) {
    if (!allowedNext(order.status).includes(next)) {
      throw conflict(`'${order.status}' 상태에서 '${next}'(으)로 바꿀 수 없습니다.`, 'INVALID_STATUS_CHANGE');
    }
    const patch = { status: next };
    if (next === c.CANCELLED) patch.payment = { ...order.payment, payment_status: '모의취소' };
    return store.updateOrder(order.id, patch);
  }

  return {
    async createOrder(body) {
      const { items, mode, method, expectedTotal } = requireBody(body);
      if (!c.MODES.includes(mode)) throw badRequest('주문 방식이 올바르지 않습니다.');
      if (!c.METHODS.includes(method)) throw badRequest('결제 수단이 올바르지 않습니다.');
      if (!Array.isArray(items) || items.length === 0) throw badRequest('주문할 메뉴가 없습니다.');
      if (items.length > c.MAX_LINES) throw badRequest(`한 번에 ${c.MAX_LINES}개 항목까지 주문할 수 있습니다.`);

      const categories = await store.listCategories();
      const lines = [];
      for (const item of items) lines.push(await buildItem(item, categories));
      const total = lines.reduce((sum, x) => sum + x.price * x.qty, 0);

      // 화면에 보인 금액과 다르면(그 사이 관리자가 가격을 바꾼 경우) 저장하지 않고 다시 확인받는다.
      if (expectedTotal !== undefined && expectedTotal !== total) {
        throw conflict('메뉴 가격이 변경되었습니다. 금액을 다시 확인해 주세요.', 'PRICE_CHANGED');
      }
      const now = stamp(new Date());
      return store.insertOrder({
        order_time: now,
        mode,
        method,
        items: lines,
        total,
        status: c.STAGES[0],
        payment: { payment_method: method, payment_amount: total, payment_time: now, payment_status: '모의결제완료' },
      });
    },
    getOrder: rawId => requireOrder(rawId),
    listOrders: () => store.listOrders(),
    clearOrders: () => store.clearOrders(),
    async updateStatus(rawId, body) {
      const { status } = requireBody(body);
      if (![...c.STAGES, c.CANCELLED].includes(status)) throw badRequest('주문 상태가 올바르지 않습니다.');
      return changeStatus(await requireOrder(rawId), status);
    },
    async cancelOrder(rawId) {
      return changeStatus(await requireOrder(rawId), c.CANCELLED);
    },
  };
}

module.exports = { createOrderService };
