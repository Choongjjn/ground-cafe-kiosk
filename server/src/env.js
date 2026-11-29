// server/.env (또는 프로젝트 폴더의 .env)에 적어 둔 DB 설정을 읽는다. 이미 설정된 환경변수가 있으면 그것을 우선한다.
const fs = require('fs');
const path = require('path');

function loadEnv() {
  for (const file of [path.join(__dirname, '..', '.env'), path.join(__dirname, '..', '..', '.env')]) {
    if (!fs.existsSync(file)) continue;
    try { process.loadEnvFile(file); } catch { /* 형식이 틀리면 무시하고 기본값 사용 */ }
    return file;
  }
  return null;
}

module.exports = { loadEnv };
