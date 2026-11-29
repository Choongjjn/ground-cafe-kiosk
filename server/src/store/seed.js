// 11/23 MySQL 연동 때 CATEGORY, MENU 테이블의 초기 INSERT 데이터로 옮긴다.
const CATEGORIES = ['커피', '논커피', '디저트', '푸드'];
const MENUS = [
  { id: 1, name: '아메리카노', en: 'Americano', cat: '커피', price: 4000, img: 'americano', desc: '깊고 진한 원두의 풍미. 깔끔한 여운을 느낄 수 있는 스테디셀러입니다.', featured: true, drink: true },
  { id: 2, name: '카페라떼', en: 'Cafe Latte', cat: '커피', price: 4500, img: 'cafelatte', desc: '고소한 우유와 에스프레소의 부드러운 조화.', featured: true, drink: true },
  { id: 3, name: '바닐라라떼', en: 'Vanilla Latte', cat: '커피', price: 5000, img: 'vanilla', desc: '은은한 바닐라 향과 부드러운 우유가 어우러지는 달콤한 라떼.', featured: true, drink: true },
  { id: 4, name: '에스프레소', en: 'Espresso', cat: '커피', price: 3500, img: 'espresso', desc: '진하게 추출한 한 잔의 깊은 향미.', featured: false, drink: true },
  { id: 5, name: '콜드브루', en: 'Cold Brew', cat: '커피', price: 5000, img: 'mocha', desc: '차갑게 오랜 시간 추출한 깨끗하고 묵직한 풍미.', featured: true, drink: true, icedOnly: true },
  { id: 6, name: '초코라떼', en: 'Chocolate Latte', cat: '논커피', price: 5000, img: 'chocolate', desc: '쌉싸름한 초콜릿과 우유가 어우러진 진한 맛.', featured: true, drink: true },
  { id: 7, name: '딸기라떼', en: 'Strawberry Latte', cat: '논커피', price: 5300, img: 'strawberry', desc: '상큼한 딸기를 듬뿍 담은 부드러운 라떼.', featured: true, drink: true, icedOnly: true },
  { id: 8, name: '말차라떼', en: 'Matcha Latte', cat: '논커피', price: 5800, img: 'matcha', desc: '쌉싸름한 말차 향과 우유의 고소한 조화.', featured: true, drink: true },
  { id: 9, name: '바스크 치즈케이크', en: 'Basque Cheese Cake', cat: '디저트', price: 6000, img: 'cheesecake', desc: '진하게 구워낸 크리미한 치즈케이크.', featured: true, drink: false },
  { id: 10, name: '크로와상 샌드위치', en: 'Croissant Sandwich', cat: '푸드', price: 7000, img: 'sandwich', desc: '바삭한 크로와상에 신선한 채소와 속재료.', featured: true, drink: false },
  { id: 11, name: '말차 케이크', en: 'Matcha Cake', cat: '디저트', price: 6000, img: 'matchacake', desc: '말차의 향긋함이 살아있는 부드러운 케이크.', featured: true, drink: false },
  { id: 12, name: '카라멜 마키아토', en: 'Caramel Macchiato', cat: '커피', price: 5800, img: 'caramel', desc: '카라멜의 달콤함과 진한 에스프레소.', featured: false, drink: true },
  { id: 13, name: '딸기 프라페', en: 'Strawberry Frappe', cat: '논커피', price: 6300, img: 'strawberry', desc: '차갑고 달콤한 딸기 음료.', featured: false, drink: true, icedOnly: true },
];

module.exports = { CATEGORIES, MENUS };
