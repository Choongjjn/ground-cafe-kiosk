// STORE 환경변수로 데이터 저장소를 고른다. 기본은 memory (서버를 끄면 데이터가 사라짐), STORE=mysql 이면 MySQL.
const { createMemoryStore } = require('./memoryStore');

async function createStoreFromEnv(env = process.env) {
  const kind = (env.STORE || 'memory').toLowerCase();
  if (kind === 'memory') return createMemoryStore();
  if (kind === 'mysql') {
    const { createMysqlStore } = require('./mysqlStore');
    const { initDb } = require('./initDb');
    if (!/^(0|false|no)$/i.test(env.DB_AUTO_INIT || '')) await initDb(env); // 테이블이 없을 때만 만든다
    return createMysqlStore(env);
  }
  throw new Error(`알 수 없는 STORE 값입니다: ${kind} (memory 또는 mysql)`);
}

module.exports = { createStoreFromEnv };
