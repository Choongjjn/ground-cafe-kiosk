const { spawnSync } = require('node:child_process');
const path = require('node:path');

function runApiTests(mode) {
  if (mode === 'mysql') require('../src/env').loadEnv();
  const result = spawnSync(process.execPath, ['--test', 'test/api.test.js'], {
    stdio: 'inherit', env: { ...process.env, STORE: mode }, cwd: path.join(__dirname, '..'),
  });
  if (result.error) console.error('테스트 실행 실패:', result.error.message);
  process.exitCode = result.status === 0 && !result.error ? 0 : (result.status || 1);
}
if (require.main === module) runApiTests('memory');
module.exports = { runApiTests };
