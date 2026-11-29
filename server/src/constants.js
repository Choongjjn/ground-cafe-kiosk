// 주문·메뉴 규칙에서 함께 쓰는 값. 화면(app.js)의 선택지와 맞춰야 한다.
const STAGES = ['주문접수', '조리중', '조리완료', '전달완료'];
const CANCELLED = '주문취소';
const MODES = ['매장', '포장'];
const METHODS = ['카드', '카페 선불카드', '모바일쿠폰', '간편결제', '포인트', '기타결제'];
const SIZES = ['T', 'G', 'V'];
const TEMPS = ['HOT', 'ICE'];
const SUGARS = ['기본', '적게', '없음'];
const EXTRAS = ['샷 추가', '바닐라 시럽', '휘핑 크림'];
const IMG_KEYS = ['americano', 'cafelatte', 'vanilla', 'caramel', 'mocha', 'espresso', 'strawberry', 'matcha', 'chocolate', 'bakery', 'cheesecake', 'sandwich', 'matchacake'];
const MAX_QTY = 30;
const MAX_LINES = 50;
const MAX_PRICE = 1000000;
const EXTRA_PRICE = 500;
const SIZE_PRICE = { T: -500, G: 0, V: 500 };

module.exports = { STAGES, CANCELLED, MODES, METHODS, SIZES, TEMPS, SUGARS, EXTRAS, IMG_KEYS, MAX_QTY, MAX_LINES, MAX_PRICE, EXTRA_PRICE, SIZE_PRICE };
