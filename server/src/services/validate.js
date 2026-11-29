const { badRequest } = require('../errors');

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function requireBody(body) {
  if (!isPlainObject(body)) throw badRequest('요청 본문은 JSON 객체여야 합니다.');
  return body;
}

function parseId(value, label = 'ID') {
  if (!/^[1-9]\d{0,9}$/.test(String(value))) throw badRequest(`${label}가 올바르지 않습니다.`);
  return Number(value);
}

module.exports = { isPlainObject, requireBody, parseId };
