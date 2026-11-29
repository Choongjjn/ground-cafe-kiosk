// MySQL 연결 오류를 "무엇을 확인하면 되는지"가 보이는 한글 안내로 바꾼다.
function explainDbError(err, cfg = {}) {
  const where = `${cfg.host || process.env.DB_HOST || '127.0.0.1'}:${cfg.port || process.env.DB_PORT || 3306}`;
  switch (err && err.code) {
    case 'ECONNREFUSED':
      return `MySQL에 연결되지 않습니다 (${where}). MySQL 서버가 켜져 있는지 확인하세요. (Windows: 서비스에서 MySQL80 시작, 또는 MySQL Workbench 접속이 되는지 확인)`;
    case 'ENOTFOUND': case 'EAI_AGAIN':
      return `DB_HOST 주소를 찾을 수 없습니다 (${where}). 주소 오타가 없는지 확인하세요.`;
    case 'ETIMEDOUT': case 'ECONNRESET':
      return `MySQL 응답이 없습니다 (${where}). 주소·포트와 방화벽, 와이파이 연결을 확인하세요.`;
    case 'ER_ACCESS_DENIED_ERROR': case 'ER_ACCESS_DENIED_NO_PASSWORD_ERROR':
      return 'MySQL 계정 또는 비밀번호가 맞지 않습니다. DB_USER / DB_PASSWORD 를 확인하세요. (Workbench에서 같은 계정으로 접속되는지 먼저 확인)';
    case 'ER_BAD_DB_ERROR':
      return `데이터베이스 ${cfg.database || process.env.DB_NAME || 'ground_cafe'} 가 없습니다. 'npm run db:init' 으로 만들 수 있습니다.`;
    case 'ER_DBACCESS_DENIED_ERROR': case 'ER_SPECIFIC_ACCESS_DENIED_ERROR': case 'ER_TABLEACCESS_DENIED_ERROR':
      return 'MySQL 계정에 이 데이터베이스를 만들거나 쓸 권한이 없습니다. root 로 한 번 실행해 DB를 만든 뒤, 일반 계정에는 권한을 주세요. (db/06_accounts.sql)';
    case 'ER_NOT_SUPPORTED_AUTH_MODE':
      return 'MySQL 인증 방식을 지원하지 않습니다. MySQL 8.0 이상인지 확인하세요.';
    default:
      return (err && err.message) || String(err);
  }
}

module.exports = { explainDbError };
