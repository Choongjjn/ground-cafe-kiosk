// 사용: npm run db:check   (서버를 켜기 전에 MySQL 연결이 되는지, 테이블과 데이터가 있는지 확인한다)
require('../src/env').loadEnv();
const mysql = require('mysql2/promise');
const { poolConfig } = require('../src/store/mysqlStore');
const { explainDbError } = require('../src/dbErrors');

(async () => {
  const cfg = poolConfig(process.env);
  console.log(`접속 정보: ${cfg.user}@${cfg.host}:${cfg.port} / DB ${cfg.database}  (비밀번호 ${cfg.password ? '입력됨' : '없음'})`);
  let conn;
  try {
    conn = await mysql.createConnection({ host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password, ssl: cfg.ssl, charset: 'utf8mb4' });
  } catch (err) {
    console.error('연결 실패:', explainDbError(err, cfg)); process.exit(1);
  }
  try {
    const [[v]] = await conn.query('SELECT VERSION() AS v');
    console.log(`MySQL 연결 성공 (버전 ${v.v})`);
    const [dbs] = await conn.query('SHOW DATABASES LIKE ?', [cfg.database]);
    if (!dbs.length) { console.log(`데이터베이스 ${cfg.database} 는 아직 없습니다. 서버를 처음 켜거나 'npm run db:init' 을 하면 자동으로 만들어집니다.`); return; }
    await conn.query(`USE \`${cfg.database}\``);
    const tables = ['CATEGORY', 'MENU', 'ORDERS', 'ORDER_ITEM', 'ORDER_ITEM_EXTRA', 'PAYMENT'];
    const [have] = await conn.query('SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ?', [cfg.database]);
    const names = new Set(have.map(r => String(r.t).toUpperCase()));
    for (const t of tables) {
      if (!names.has(t)) { console.log(`  ${t.padEnd(17)} 없음`); continue; }
      const [[c]] = await conn.query(`SELECT COUNT(*) AS n FROM ${t}`);
      console.log(`  ${t.padEnd(17)} ${c.n}행`);
    }
    const [views] = await conn.execute('SELECT TABLE_NAME AS name FROM information_schema.VIEWS WHERE TABLE_SCHEMA = ?', [cfg.database]);
    const [triggers] = await conn.execute('SELECT TRIGGER_NAME AS name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?', [cfg.database]);
    const requiredViews = ['v_menu_available', 'v_sales_detail', 'v_daily_sales', 'v_menu_sales', 'v_drink_menu'];
    for (const v of requiredViews) console.log(`  ${v}: ${views.some(x => x.name === v) ? '설치됨' : '없음 (npm run db:extras 로 설치)'}`);
    console.log(`  trg_orders_status_flow: ${triggers.some(x => x.name === 'trg_orders_status_flow') ? '설치됨' : '없음 (npm run db:extras 로 설치)'}`);
    if (tables.some(t => !names.has(t))) { console.log('필수 테이블이 일부 없습니다. 스키마를 확인해 주세요.'); process.exitCode = 1; }
    else console.log('기본 테이블 준비 완료. 뷰/트리거는 위 설치 상태를 확인하세요.');
  } finally { await conn.end(); }
})();
