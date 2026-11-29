// 사용: npm run db:extras   (db/05_views_and_trigger.sql 의 뷰 5개와 상태 변경 트리거를 .env 의 DB_NAME 에 설치한다)
// SQL 파일은 USE ground_cafe 로 시작하지만, 교수님 서버처럼 DB 이름이 다른 곳에서도 쓸 수 있게 USE 줄을 빼고 실행한다.
// DELIMITER 는 mysql 클라이언트 전용 명령이라, 빼고 트리거 본문을 한 문장으로 보낸다. 데이터는 바꾸지 않는다.
require('../src/env').loadEnv();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { poolConfig } = require('../src/store/mysqlStore');
const { explainDbError } = require('../src/dbErrors');

const FILE = path.join(__dirname, '..', '..', 'db', '05_views_and_trigger.sql');

function toServerSql(text) {
  return text
    .replace(/^\s*USE\s+[^;]*;/im, '')
    .replace(/^\s*DELIMITER\s+\S+\s*$/gim, '')
    .replace(/^END\s*\/\/\s*$/m, 'END;');
}

(async () => {
  const { waitForConnections, connectionLimit, ...cfg } = poolConfig(process.env);
  console.log(`설치 대상: ${cfg.user}@${cfg.host}:${cfg.port} / DB ${cfg.database}`);
  let conn;
  try {
    conn = await mysql.createConnection({ ...cfg, multipleStatements: true });
  } catch (err) { console.error('연결 실패:', explainDbError(err, cfg)); process.exit(1); }
  try {
    await conn.query(toServerSql(fs.readFileSync(FILE, 'utf8')));
    console.log('뷰 5개와 트리거 trg_orders_status_flow 를 설치했습니다. (npm run db:check 로 확인)');
  } catch (err) {
    console.error('설치 실패:', err.code || '', err.message);
    if (err.errno === 1419) console.error('→ 바이너리 로그가 켜진 서버라 트리거 생성 권한이 부족합니다. 교수님께 TRIGGER 권한 또는 log_bin_trust_function_creators 설정을 문의하거나, 트리거는 "별도 SQL 준비"로만 설명하세요.');
    if (err.errno === 1142 || err.errno === 1044) console.error('→ 이 계정에 CREATE VIEW / TRIGGER 권한이 없습니다. 뷰·트리거 없이도 서버는 정상 동작합니다.');
    process.exitCode = 1;
  } finally { await conn.end(); }
})();
