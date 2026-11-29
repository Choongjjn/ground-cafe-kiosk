const os = require('os');
require('./env').loadEnv(); // server/.env 가 있으면 DB 설정을 읽는다
const { createApp } = require('./app');
const { createStoreFromEnv } = require('./store');
const { explainDbError } = require('./dbErrors');

const PORT = Number(process.env.PORT) || 3000;
// 관리자 API에 로그인이 없어 기본은 이 PC에서만 접속되게 한다. 태블릿으로 시연할 때만 HOST=0.0.0.0을 쓴다.
const HOST = process.env.HOST || '127.0.0.1';

async function main() {
  const store = await createStoreFromEnv();
  console.log(`데이터 저장소: ${store.kind === 'mysql' ? 'MySQL (' + (process.env.DB_NAME || 'ground_cafe') + ')' : '메모리 (서버를 끄면 데이터가 사라집니다)'}`);
  const server = createApp({ store }).listen(PORT, HOST, () => {
    console.log(`GROUND CAFE 서버 실행 중: http://localhost:${PORT}`);
    if (HOST === '0.0.0.0') {
      const addresses = Object.values(os.networkInterfaces()).flat().filter(n => n.family === 'IPv4' && !n.internal);
      console.log('같은 와이파이의 다른 기기는 아래 주소로 접속하세요:');
      for (const { address } of addresses) console.log(`  http://${address}:${PORT}`);
    }
  });
  server.on('error', err => {
    if (err.code === 'EADDRINUSE') console.error(`${PORT}번 포트를 이미 쓰고 있습니다. 켜져 있는 서버를 끄거나 PORT를 바꿔 주세요.`);
    else console.error(err);
    process.exit(1);
  });
  const shutdown = () => server.close(() => (store.close ? store.close() : Promise.resolve()).finally(() => process.exit(0)));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
main().catch(err => {
  console.error('서버를 시작하지 못했습니다:', process.env.STORE === 'mysql' ? explainDbError(err) : err.message);
  process.exit(1);
});
