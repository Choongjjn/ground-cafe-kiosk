const { IMG_KEYS, MAX_PRICE } = require('../constants');
const { badRequest, conflict, notFound } = require('../errors');
const { requireBody, parseId } = require('./validate');

function createMenuService(store) {
  const toDto = (menu, categories) => ({
    ...menu,
    cat: categories.find(c => c.id === menu.category_id)?.name ?? '기타',
  });

  function categoryName(body) {
    const name = typeof requireBody(body).name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 20) throw badRequest('카테고리 이름은 1~20자여야 합니다.');
    if (name === '전체') throw badRequest("'전체'는 카테고리 이름으로 쓸 수 없습니다.");
    return name;
  }

  async function requireCategory(rawId) {
    const category = await store.getCategory(parseId(rawId, '카테고리 ID'));
    if (!category) throw notFound('카테고리를 찾을 수 없습니다.', 'CATEGORY_NOT_FOUND');
    return category;
  }

  async function requireMenu(rawId) {
    const menu = await store.getMenu(parseId(rawId, '메뉴 ID'));
    if (!menu) throw notFound('메뉴를 찾을 수 없습니다.', 'MENU_NOT_FOUND');
    return menu;
  }

  // 수정(PATCH)은 기존 값 위에 보낸 값을 덮어쓴 뒤 전체를 다시 검사한다.
  async function normalizeMenu(body, base = {}) {
    const input = { ...base, ...requireBody(body) };
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 40) throw badRequest('메뉴 이름은 1~40자여야 합니다.');
    if (!Number.isInteger(input.price) || input.price < 0 || input.price > MAX_PRICE) {
      throw badRequest(`가격은 0~${MAX_PRICE} 사이의 정수여야 합니다.`);
    }
    if (!Number.isInteger(input.category_id) || !(await store.getCategory(input.category_id))) {
      throw badRequest('존재하는 카테고리를 선택해 주세요.');
    }
    if (!IMG_KEYS.includes(input.img)) throw badRequest('사용할 수 없는 이미지입니다.');
    for (const field of ['featured', 'drink', 'icedOnly', 'available']) {
      if (input[field] !== undefined && typeof input[field] !== 'boolean') throw badRequest(`${field} 값은 true 또는 false여야 합니다.`);
    }
    const drink = input.drink ?? true;
    return {
      name,
      en: String(input.en ?? '').trim().slice(0, 60),
      category_id: input.category_id,
      price: input.price,
      img: input.img,
      desc: String(input.desc ?? '').trim().slice(0, 200),
      featured: input.featured ?? false,
      drink,
      icedOnly: drink && (input.icedOnly ?? false),
      available: input.available ?? true,
    };
  }

  return {
    listCategories: () => store.listCategoriesWithCounts(),
    async createCategory(body) {
      const name = categoryName(body);
      if (await store.findCategoryByName(name)) throw conflict('이미 있는 카테고리입니다.', 'CATEGORY_EXISTS');
      return store.insertCategory(name);
    },
    async updateCategory(rawId, body) {
      const category = await requireCategory(rawId);
      const name = categoryName(body);
      const same = await store.findCategoryByName(name);
      if (same && same.id !== category.id) throw conflict('이미 있는 카테고리입니다.', 'CATEGORY_EXISTS');
      return store.updateCategory(category.id, name);
    },
    async deleteCategory(rawId) {
      const category = await requireCategory(rawId);
      if (await store.countMenusInCategory(category.id)) {
        throw conflict('이 카테고리에 메뉴가 있습니다. 메뉴를 먼저 이동하거나 삭제해 주세요.', 'CATEGORY_IN_USE');
      }
      await store.deleteCategory(category.id);
    },

    // 카테고리 이름 붙이기와 카테고리 필터는 저장소가 한다. (MySQL: MENU JOIN CATEGORY ... WHERE category_name = ?)
    async listMenus(categoryFilter) {
      if (categoryFilter !== undefined && typeof categoryFilter !== 'string') return []; // ?category=a&category=b 처럼 여러 개면 일치하는 메뉴 없음
      return store.listMenus(categoryFilter || '');
    },
    async createMenu(body) {
      const row = await store.insertMenu(await normalizeMenu(body));
      return toDto(row, await store.listCategories());
    },
    async updateMenu(rawId, body) {
      const menu = await requireMenu(rawId);
      const row = await store.updateMenu(menu.id, await normalizeMenu(body, menu));
      return toDto(row, await store.listCategories());
    },
    async deleteMenu(rawId) {
      const menu = await requireMenu(rawId);
      await store.deleteMenu(menu.id);
    },
  };
}

module.exports = { createMenuService };
