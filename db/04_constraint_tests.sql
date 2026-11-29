-- 제약조건 검증: 각 INSERT/DELETE는 모두 오류가 나야 정상이다.
-- 하나의 트랜잭션 안에서 실행하고 마지막에 ROLLBACK 하므로 데이터는 변하지 않는다. (03 과 무관하게 단독 실행 가능)
-- 실행: mysql --default-character-set=utf8mb4 --force -t < 04_constraint_tests.sql   (--force: 오류가 나도 다음 문장 계속 실행)
USE ground_cafe;
START TRANSACTION;
INSERT INTO ORDERS (order_mode, total_price) VALUES ('매장', 4000);                                         -- 시험용 주문(정상)
SET @t = LAST_INSERT_ID();
INSERT INTO PAYMENT (order_id, payment_method, payment_amount) VALUES (@t, '카드', 4000);                   -- 시험용 결제(정상)
SELECT '--- 아래 8개는 모두 오류가 나야 정상 ---' AS note;
INSERT INTO MENU (category_id, menu_name, price, image) VALUES (1, '테스트음료', -100, 'x');               -- 1) CHECK: price >= 0
INSERT INTO MENU (category_id, menu_name, price, image) VALUES (99, '테스트음료', 3000, 'x');              -- 2) FK: 없는 카테고리
INSERT INTO MENU (category_id, menu_name, price, image) VALUES (1, '아메리카노', 3000, 'x');               -- 3) UNIQUE: 메뉴 이름 중복
INSERT INTO MENU (category_id, menu_name, price) VALUES (1, '테스트음료', 3000);                           -- 4) NOT NULL: image
INSERT INTO ORDERS (order_mode, total_price) VALUES ('배달', 1000);                                        -- 5) CHECK: 주문 방식
INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price) VALUES (@t, 1, '아메리카노', 0, 4000); -- 6) CHECK: quantity > 0
INSERT INTO PAYMENT (order_id, payment_method, payment_amount) VALUES (@t, '카드', 4000);                   -- 7) UNIQUE: 주문당 결제 1건
DELETE FROM CATEGORY WHERE category_id = 1;                                                               -- 8) FK RESTRICT: 메뉴가 있는 카테고리
ROLLBACK;
