// 사용: (저장소 맨 위 폴더에서) npm run build
// 1) server 폴더에 패키지 설치 (npm ci)  2) server/.env 가 없으면 DB 연결 설정(db:setup)을 바로 묻는다.
// 이미 .env 가 있으면 설정은 건너뛴다. 다시 설정하려면 npm run setup.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const serverDir = path.join(__dirname, '..');
const run = (cmd) => spawnSync(cmd, { cwd: serverDir, stdio: 'inherit', shell: true }); // 고정된 명령만 실행

console.log('[1/2] 패키지 설치 (npm ci)');
const install = run('npm ci --no-audit --no-fund');
if (install.status !== 0) {
  console.error('\n패키지 설치 실패. 인터넷(npm 사이트 접속)이 막혀 있을 수 있습니다.');
  process.exit(install.status || 1);
}

if (fs.existsSync(path.join(serverDir, '.env'))) {
  console.log('\n[2/2] server/.env 가 이미 있어 DB 설정은 건너뜁니다. (다시 하려면 npm run setup)');
  console.log('\n준비 완료. 이제 npm start');
} else {
  console.log('\n[2/2] DB 연결 설정');
  require('./db-setup'); // 질문에 답하면 연결 시험 → 테이블 준비 → server/.env 저장
}
