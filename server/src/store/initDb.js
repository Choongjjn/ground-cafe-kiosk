// DB 준비: 데이터베이스와 테이블 6개를 만들고 초기 데이터(카테고리 4, 메뉴 13)를 넣는다.
// 테이블이 이미 있으면 아무것도 지우거나 덮어쓰지 않는다. (reset 옵션은 시험용 DB에서만 쓴다)
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const seed = require('./seed');
const { poolConfig } = require('./mysqlStore');

const SCHEMA_FILE = path.join(__dirname, '..', '..', '..', 'db', '01_schema.sql');
const TABLES = ['PAYMENT', 'ORDER_ITEM_EXTRA', 'ORDER_ITEM', 'ORDERS', 'MENU', 'CATEGORY']; // 참조하는 테이블부터

async function initDb(env = process.env, { reset = false } = {}) {
  const cfg = poolConfig(env);
  if (!/^[A-Za-z0-9_]+$/.test(cfg.database)) throw new Error('DB_NAME 은 영문, 숫자, _ 만 쓸 수 있습니다.');
  const { database, waitForConnections, connectionLimit, ...conn } = cfg;
  const admin = await mysql.createConnection({ ...conn, multipleStatements: true });
  try {
    // 교수님 서버처럼 DB(db_cafe_1 등)가 이미 만들어져 있고 CREATE DATABASE 권한이 없을 수 있다.
    // 그래서 먼저 USE 해 보고, DB가 없을 때(1049)만 새로 만든다.
    try {
      await admin.query(`USE \`${database}\``);
    } catch (err) {
      if (err.errno !== 1049) throw err;
      await admin.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
      await admin.query(`USE \`${database}\``);
    }
    if (reset) {
      await admin.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const t of TABLES) await admin.query(`DROP TABLE IF EXISTS ${t}`);
      await admin.query('SET FOREIGN_KEY_CHECKS = 1');
    }
    const [[{ n: existing }]] = await admin.query(
      "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ? AND table_name IN ('CATEGORY','MENU','ORDERS','ORDER_ITEM','ORDER_ITEM_EXTRA','PAYMENT')", [database]);
    if (existing === 0) {
      // db/01_schema.sql 을 그대로 사용한다. 데이터베이스 이름은 위에서 정한 DB_NAME 을 쓰므로 CREATE DATABASE / USE 줄만 뺀다.
      const sql = fs.readFileSync(SCHEMA_FILE, 'utf8')
        .replace(/^\s*CREATE DATABASE[^;]*;/im, '').replace(/^\s*USE\s+[^;]*;/im, '');
      await admin.query(sql);
      for (const name of seed.CATEGORIES) await admin.execute('INSERT INTO CATEGORY (category_name) VALUES (?)', [name]);
      for (const m of seed.MENUS) {
        await admin.execute(
          `INSERT INTO MENU (menu_id, category_id, menu_name, menu_name_en, price, description, image, available, is_drink, iced_only, featured)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          [m.id, seed.CATEGORIES.indexOf(m.cat) + 1, m.name, m.en, m.price, m.desc, m.img, +!!m.drink, +!!m.icedOnly, +!!m.featured]);
      }
      return { created: true };
    }
    // 테이블이 일부만 있으면(이전 시도 중 중단 등) 그대로 켜지 말고 바로 알린다.
    if (existing !== TABLES.length) throw new Error(`필수 테이블이 ${existing}/${TABLES.length}개만 있습니다. 기존 데이터를 백업하고 스키마를 확인하세요.`);
    return { created: false };
  } finally {
    await admin.end();
  }
}

module.exports = { initDb };
