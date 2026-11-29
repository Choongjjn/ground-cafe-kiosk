// 사용: npm run db:init            테이블이 없으면 만들고 초기 데이터를 넣는다 (있으면 그대로 둔다)
//       npm run db:init -- --reset 테이블을 지우고 처음부터 다시 만든다 (연습용 DB 전용, 데이터가 모두 사라짐)
require('../src/env').loadEnv();
const { explainDbError } = require('../src/dbErrors');
const { initDb } = require('../src/store/initDb');
const reset = process.argv.includes('--reset');
if (reset && process.env.CONFIRM_RESET !== 'yes') {
  console.error('--reset 은 모든 메뉴·주문 데이터를 지웁니다. 정말 실행하려면 CONFIRM_RESET=yes 를 설정하고 다시 실행하세요.');
  process.exit(1);
}
initDb(process.env, { reset })
  .then(r => console.log(r.created ? '테이블 6개와 초기 데이터(카테고리 4, 메뉴 13)를 만들었습니다.' : '테이블이 이미 있어 그대로 두었습니다.'))
  .catch(err => { console.error('DB 준비 실패:', explainDbError(err)); process.exit(1); });
