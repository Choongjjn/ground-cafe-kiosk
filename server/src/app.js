const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { AppError, notFound } = require('./errors');
const { createMemoryStore } = require('./store/memoryStore');
const { createMenuService } = require('./services/menuService');
const { createOrderService } = require('./services/orderService');
const { createStatsService } = require('./services/statsService');

// 공개 주소로 배포할 때 켜는 접근 제한. BASIC_AUTH="아이디:비밀번호"를 설정하면 화면과 API 전체에 브라우저 로그인 창이 뜬다.
// 설정하지 않으면(로컬 실행) 꺼져 있다. 같은 주소의 화면에서 API를 부르므로 로그인은 한 번만 하면 된다.
function basicAuth(credential) {
  if (!credential) return (_req, _res, next) => next();
  const expected = Buffer.from(credential);
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    if (header.startsWith('Basic ')) {
      const given = Buffer.from(Buffer.from(header.slice(6), 'base64').toString('utf8'));
      if (given.length === expected.length && crypto.timingSafeEqual(given, expected)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="GROUND CAFE demo", charset="UTF-8"').status(401).send('인증이 필요합니다.');
  };
}

const CLIENT_DIR = path.join(__dirname, '..', '..', 'GROUND_CAFE_Kiosk');

function createApp({ store = createMemoryStore(), auth = process.env.BASIC_AUTH } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => res.json({ ok: true })); // 호스팅의 상태 확인용. 인증 없이 열어 둔다.
  app.use(basicAuth(auth));
  const menus = createMenuService(store);
  const orders = createOrderService(store);
  const stats = createStatsService(store);
  const api = express.Router();

  api.use(express.json({ limit: '100kb' }));

  // 화면 상단에 저장소 종류(MySQL / 메모리)를 보여 주기 위한 정보
  api.get('/info', (_req, res) => res.json({ store: store.kind || 'memory' }));

  // 고객용
  api.get('/categories', async (_req, res) => res.json(await menus.listCategories()));
  api.get('/menus', async (req, res) => res.json(await menus.listMenus(req.query.category)));
  api.post('/orders', async (req, res) => res.status(201).json(await orders.createOrder(req.body)));
  api.get('/orders/:id', async (req, res) => res.json(await orders.getOrder(req.params.id)));
  api.post('/orders/:id/cancel', async (req, res) => res.json(await orders.cancelOrder(req.params.id)));

  // 관리자용 (교실 시연 범위라 로그인은 없다)
  api.post('/admin/categories', async (req, res) => res.status(201).json(await menus.createCategory(req.body)));
  api.patch('/admin/categories/:id', async (req, res) => res.json(await menus.updateCategory(req.params.id, req.body)));
  api.delete('/admin/categories/:id', async (req, res) => { await menus.deleteCategory(req.params.id); res.status(204).end(); });
  api.post('/admin/menus', async (req, res) => res.status(201).json(await menus.createMenu(req.body)));
  api.patch('/admin/menus/:id', async (req, res) => res.json(await menus.updateMenu(req.params.id, req.body)));
  api.delete('/admin/menus/:id', async (req, res) => { await menus.deleteMenu(req.params.id); res.status(204).end(); });
  api.get('/admin/orders', async (_req, res) => res.json(await orders.listOrders()));
  api.delete('/admin/orders', async (_req, res) => { await orders.clearOrders(); res.status(204).end(); });
  api.patch('/admin/orders/:id/status', async (req, res) => res.json(await orders.updateStatus(req.params.id, req.body)));
  api.get('/admin/stats', async (req, res) => res.json(await stats.getStats(req.query)));
  api.get('/admin/dashboard', async (_req, res) => res.json(await stats.getDashboard()));

  api.use((_req, _res, next) => next(notFound('없는 API 주소입니다.')));
  api.use((err, _req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'JSON 형식이 올바르지 않습니다.' } });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: '요청이 너무 큽니다.' } });
    console.error(err);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.' } });
  });

  app.use('/api', api);
  app.use(express.static(CLIENT_DIR));
  return app;
}

module.exports = { createApp };
