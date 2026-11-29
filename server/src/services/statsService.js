const { badRequest } = require('../errors');

function parseDate(value, label) {
  if (value === undefined || value === '') return '';
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  // 2026-02-31처럼 달력에 없는 날짜도 걸러낸다.
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw badRequest(`${label}는 YYYY-MM-DD 형식의 날짜여야 합니다.`);
  }
  return value;
}

// 집계는 저장소가 한다. MySQL 저장소는 SUM · COUNT · GROUP BY 쿼리 결과를 그대로 돌려주고,
// 이 서비스는 날짜 형식만 검사한다. (Express에서 주문 목록을 받아 다시 더하지 않는다)
function createStatsService(store) {
  return {
    async getStats(query) {
      const from = parseDate(query.from, '시작일');
      const to = parseDate(query.to, '종료일');
      if (from && to && from > to) throw badRequest('시작일은 종료일보다 늦을 수 없습니다.');
      return { ...(await store.aggregateStats({ from, to })), source: store.kind };
    },
    async getDashboard() {
      return { ...(await store.dashboardCounts()), source: store.kind };
    },
  };
}

module.exports = { createStatsService };
