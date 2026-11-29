-- GROUND CAFE · 초기 데이터 (현재 서버 seed.js와 동일) — 빈 DB에 한 번만 실행 (다시 실행하면 UNIQUE 오류)
USE ground_cafe;

INSERT INTO CATEGORY (category_name) VALUES
  ('커피'),
  ('논커피'),
  ('디저트'),
  ('푸드');

INSERT INTO MENU (menu_id, category_id, menu_name, menu_name_en, price, description, image, available, is_drink, iced_only, featured) VALUES
  (1, 1, '아메리카노', 'Americano', 4000, '깊고 진한 원두의 풍미. 깔끔한 여운을 느낄 수 있는 스테디셀러입니다.', 'americano', 1, 1, 0, 1),
  (2, 1, '카페라떼', 'Cafe Latte', 4500, '고소한 우유와 에스프레소의 부드러운 조화.', 'cafelatte', 1, 1, 0, 1),
  (3, 1, '바닐라라떼', 'Vanilla Latte', 5000, '은은한 바닐라 향과 부드러운 우유가 어우러지는 달콤한 라떼.', 'vanilla', 1, 1, 0, 1),
  (4, 1, '에스프레소', 'Espresso', 3500, '진하게 추출한 한 잔의 깊은 향미.', 'espresso', 1, 1, 0, 0),
  (5, 1, '콜드브루', 'Cold Brew', 5000, '차갑게 오랜 시간 추출한 깨끗하고 묵직한 풍미.', 'mocha', 1, 1, 1, 1),
  (6, 2, '초코라떼', 'Chocolate Latte', 5000, '쌉싸름한 초콜릿과 우유가 어우러진 진한 맛.', 'chocolate', 1, 1, 0, 1),
  (7, 2, '딸기라떼', 'Strawberry Latte', 5300, '상큼한 딸기를 듬뿍 담은 부드러운 라떼.', 'strawberry', 1, 1, 1, 1),
  (8, 2, '말차라떼', 'Matcha Latte', 5800, '쌉싸름한 말차 향과 우유의 고소한 조화.', 'matcha', 1, 1, 0, 1),
  (9, 3, '바스크 치즈케이크', 'Basque Cheese Cake', 6000, '진하게 구워낸 크리미한 치즈케이크.', 'cheesecake', 1, 0, 0, 1),
  (10, 4, '크로와상 샌드위치', 'Croissant Sandwich', 7000, '바삭한 크로와상에 신선한 채소와 속재료.', 'sandwich', 1, 0, 0, 1),
  (11, 3, '말차 케이크', 'Matcha Cake', 6000, '말차의 향긋함이 살아있는 부드러운 케이크.', 'matchacake', 1, 0, 0, 1),
  (12, 1, '카라멜 마키아토', 'Caramel Macchiato', 5800, '카라멜의 달콤함과 진한 에스프레소.', 'caramel', 1, 1, 0, 0),
  (13, 2, '딸기 프라페', 'Strawberry Frappe', 6300, '차갑고 달콤한 딸기 음료.', 'strawberry', 1, 1, 1, 0);

