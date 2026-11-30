// 사용: npm run db:setup   (질문에 답하면 연결을 시험하고, 성공하면 server/.env 에 저장한 뒤 DB와 테이블까지 만든다)
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mysql = require('mysql2/promise');
const { explainDbError } = require('../src/dbErrors');
const { initDb } = require('../src/store/initDb');

const ENV_FILE = path.join(__dirname, '..', '.env');
const rl = readline.createInterface({ input: process.stdin });
const lines = []; const waiting = [];
rl.on('line', l => (waiting.length ? waiting.shift()(l) : lines.push(l)));
// 입력이 한꺼번에 들어와도(붙여넣기 등) 순서대로 한 줄씩 받는다.
const ask = (q, d = '') => {
  process.stdout.write(d ? `${q} [${d}]: ` : `${q}: `);
  return new Promise(res => {
    const done = l => { console.log(l); res(l.trim() || d); };
    lines.length ? done(lines.shift()) : waiting.push(done);
  });
};

(async () => {
  console.log('GROUND CAFE · MySQL 연결 설정\n(엔터만 치면 [ ] 안의 기본값을 씁니다)\n');
  const host = await ask('MySQL 주소', '127.0.0.1');
  const port = await ask('포트', '3306');
  const user = await ask('계정', 'root');
  const password = await ask('비밀번호 (설치할 때 정한 것, 화면에 보입니다)');
  const database = await ask('데이터베이스 이름', 'ground_cafe');
  rl.close();
  if (!/^[A-Za-z0-9_]+$/.test(database)) { console.error('\n데이터베이스 이름은 영문, 숫자, _ 만 쓸 수 있습니다.'); process.exit(1); }

  try {
    const c = await mysql.createConnection({ host, port: Number(port), user, password });
    await c.end();
  } catch (err) { console.error('\n연결 실패:', explainDbError(err, { host, port })); process.exit(1); }
  console.log('\n연결 성공');

  const env = { DB_HOST: host, DB_PORT: port, DB_USER: user, DB_PASSWORD: password, DB_NAME: database, STORE: 'mysql', LOG_SQL: '1' };
  try {
    const r = await initDb({ ...process.env, ...env });
    console.log(r.created ? '데이터베이스와 테이블 6개, 초기 데이터(카테고리 4, 메뉴 13)를 만들었습니다.' : '테이블이 이미 있어 그대로 두었습니다.');
  } catch (err) { console.error('DB 준비 실패:', explainDbError(err, { host, port, database })); process.exit(1); }

  const quote = v => (/[\s#"'\\$]/.test(v) ? JSON.stringify(v) : v);
  fs.writeFileSync(ENV_FILE, Object.entries(env).map(([k, v]) => `${k}=${quote(v)}`).join('\n') + '\n');
  console.log(`설정을 저장했습니다: server/.env (이 파일은 깃에 올리지 마세요)\n이제 npm start (또는 '2_서버실행_MySQL.bat') 로 서버를 켜면 됩니다.`);
})();
