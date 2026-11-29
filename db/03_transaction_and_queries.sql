-- GROUND CAFE · 주문 저장 트랜잭션과 주요 SQL (INSERT / SELECT / UPDATE / DELETE / JOIN / GROUP BY)
-- ※ 시연용 가상 주문 데이터를 넣습니다. 팀 공용 DB가 아닌 연습용 DB에서 실행하고,
--   끝난 뒤 99_cleanup_demo.sql 로 시연 데이터를 지우면 초기 상태(메뉴 13개, 주문 0건)로 돌아갑니다.
--   (기존 메뉴는 수정·삭제하지 않고, 삭제 시연은 임시 메뉴 '테스트 케이크'로만 합니다.)
USE ground_cafe;

-- ① 주문 저장 트랜잭션: 아메리카노 2잔 + 바스크 치즈케이크 1개 (= 14,000원)
START TRANSACTION;
  INSERT INTO ORDERS (order_time, order_mode, total_price, order_status)
       VALUES ('2026-11-22 10:05:00', '매장', 14000, '주문접수');
  SET @oid = LAST_INSERT_ID();                       -- 주문번호를 변수에 저장해 모든 INSERT에서 사용
  INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price, temp, size, sugar)
       VALUES (@oid, 1, '아메리카노', 2, 4000, 'ICE', 'G', '기본');
  INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price)
       VALUES (@oid, 9, '바스크 치즈케이크', 1, 6000);
  INSERT INTO PAYMENT (order_id, payment_method, payment_amount, payment_time, payment_status)
       VALUES (@oid, '카드', 14000, '2026-11-22 10:05:00', '모의결제완료');
COMMIT;

-- ② 오류 시 ROLLBACK 시연: 두 번째 항목의 수량이 0이라 CHECK 위반 → 앞서 넣은 ORDERS까지 모두 취소
--    주의: LAST_INSERT_ID()는 INSERT 때마다 바뀌므로, 주문번호를 v_order_id 에 저장해 두고 사용한다.
DROP PROCEDURE IF EXISTS sp_place_bad_order;
DELIMITER //
CREATE PROCEDURE sp_place_bad_order()
BEGIN
  DECLARE v_order_id INT;
  DECLARE v_msg TEXT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    GET DIAGNOSTICS CONDITION 1 v_msg = MESSAGE_TEXT;     -- 실패 이유를 먼저 읽고
    ROLLBACK;
    SELECT 'ROLLBACK 실행 - 이 주문은 저장하지 않음' AS result, v_msg AS failed_because;
  END;
  START TRANSACTION;
    INSERT INTO ORDERS (order_time, order_mode, total_price) VALUES (NOW(), '포장', 9500);
    SET v_order_id = LAST_INSERT_ID();
    INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price)
         VALUES (v_order_id, 2, '카페라떼', 1, 4500);
    INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price)
         VALUES (v_order_id, 3, '바닐라라떼', 0, 5000);   -- quantity > 0 위반
  COMMIT;
  SELECT '정상 저장' AS result;
END //
DELIMITER ;
CALL sp_place_bad_order();
SELECT COUNT(*) AS orders_after_rollback FROM ORDERS;          -- 롤백된 주문은 저장되지 않는다 (앞의 COMMIT 한 주문 1건만 남음)

-- 통계용 추가 주문 (정상 트랜잭션, 모두 시연용 가상 주문)
START TRANSACTION;
  INSERT INTO ORDERS (order_time, order_mode, total_price, order_status) VALUES ('2026-11-22 11:20:00', '포장', 11000, '조리중');
  SET @o2 = LAST_INSERT_ID();
  INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price, temp, size, sugar)
       VALUES (@o2, 2, '카페라떼', 2, 5500, 'ICE', 'V', '기본');
  SET @i2 = LAST_INSERT_ID();
  INSERT INTO ORDER_ITEM_EXTRA (order_item_id, extra_name) VALUES (@i2, '샷 추가');
  INSERT INTO PAYMENT (order_id, payment_method, payment_amount, payment_time) VALUES (@o2, '간편결제', 11000, '2026-11-22 11:20:00');
COMMIT;
START TRANSACTION;
  INSERT INTO ORDERS (order_time, order_mode, total_price, order_status) VALUES ('2026-11-23 09:40:00', '매장', 5000, '주문접수');
  SET @o3 = LAST_INSERT_ID();
  INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price, temp, size, sugar)
       VALUES (@o3, 6, '초코라떼', 1, 5000, 'HOT', 'G', '기본');
  INSERT INTO PAYMENT (order_id, payment_method, payment_amount, payment_time) VALUES (@o3, '카드', 5000, '2026-11-23 09:40:00');
COMMIT;

-- 삭제 시연용 임시 메뉴 (초기 메뉴 13개는 건드리지 않는다)
INSERT INTO MENU (menu_id, category_id, menu_name, price, image, is_drink)
     VALUES (900, 3, '테스트 케이크', 6000, 'cake', 0);
START TRANSACTION;
  INSERT INTO ORDERS (order_time, order_mode, total_price, order_status) VALUES ('2026-11-23 12:10:00', '매장', 6000, '주문접수');
  SET @o4 = LAST_INSERT_ID();
  INSERT INTO ORDER_ITEM (order_id, menu_id, menu_name, quantity, unit_price) VALUES (@o4, 900, '테스트 케이크', 1, 6000);
  INSERT INTO PAYMENT (order_id, payment_method, payment_amount, payment_time) VALUES (@o4, '카드', 6000, '2026-11-23 12:10:00');
COMMIT;

-- ③ UPDATE: 주문 상태 변경 / 주문 취소(결제도 함께 취소)
UPDATE ORDERS SET order_status = '조리중' WHERE order_id = @oid;
UPDATE ORDERS SET order_status = '주문취소' WHERE order_id = @o3;          -- 초코라떼 주문 취소
UPDATE PAYMENT SET payment_status = '모의취소' WHERE order_id = @o3;

-- ④ SELECT + JOIN: 주문 상세 조회 (주문 · 항목 · 결제)
SELECT o.order_id, o.order_time, i.menu_name, i.quantity, i.unit_price,
       i.quantity * i.unit_price AS line_total, o.order_status, p.payment_method
FROM ORDERS o
JOIN ORDER_ITEM i ON i.order_id = o.order_id
JOIN PAYMENT p    ON p.order_id = o.order_id
ORDER BY o.order_id, i.order_item_id;

-- ※ 관리자 통계 화면(GET /api/admin/stats)이 실제로 실행하는 쿼리는 09_admin_stats_queries.sql 에 있습니다.
-- ⑤ GROUP BY: 일별 매출 (취소 주문 제외)
SELECT DATE(o.order_time) AS sales_date, COUNT(*) AS order_count, SUM(o.total_price) AS total_sales
FROM ORDERS o
WHERE o.order_status <> '주문취소'
GROUP BY DATE(o.order_time)
ORDER BY sales_date;

-- ⑥ GROUP BY: 메뉴별 판매량
SELECT i.menu_name, SUM(i.quantity) AS sold_qty, SUM(i.quantity * i.unit_price) AS sales
FROM ORDER_ITEM i
JOIN ORDERS o ON o.order_id = i.order_id
WHERE o.order_status <> '주문취소'
GROUP BY i.menu_name
ORDER BY sold_qty DESC, sales DESC;

-- ⑦ GROUP BY: 카테고리별 매출 (메뉴가 삭제된 항목도 빠지지 않도록 outer join)
SELECT COALESCE(c.category_name, '삭제된 메뉴') AS category_name, SUM(i.quantity) AS sold_qty, SUM(i.quantity * i.unit_price) AS sales
FROM ORDER_ITEM i
JOIN ORDERS o        ON o.order_id = i.order_id
LEFT JOIN MENU m     ON m.menu_id = i.menu_id
LEFT JOIN CATEGORY c ON c.category_id = m.category_id
WHERE o.order_status <> '주문취소'
GROUP BY COALESCE(c.category_name, '삭제된 메뉴')
ORDER BY sales DESC;

-- ⑧ DELETE: 메뉴 삭제 후에도 주문 기록 유지 (ORDER_ITEM.menu_id만 NULL, 이름·가격은 그대로)
DELETE FROM MENU WHERE menu_id = 900;
SELECT order_id, menu_id, menu_name, quantity, unit_price FROM ORDER_ITEM WHERE order_id = @o4;

-- ⑨ 정합성 검사: 주문 총액 = 항목 합계 = 결제 금액 (불일치 주문이 없어야 함 → 결과 0행)
SELECT o.order_id, o.total_price, SUM(i.quantity * i.unit_price) AS items_sum, p.payment_amount
FROM ORDERS o
JOIN ORDER_ITEM i ON i.order_id = o.order_id
JOIN PAYMENT p    ON p.order_id = o.order_id
GROUP BY o.order_id, o.total_price, p.payment_amount
HAVING o.total_price <> items_sum OR o.total_price <> p.payment_amount;

-- ⑩ 기간별 매출: 관리자 화면에서 시작일~종료일을 고르면 이 조건으로 조회 (취소 주문 제외)
SELECT DATE(o.order_time) AS sales_date, COUNT(*) AS order_count, SUM(o.total_price) AS total_sales
FROM ORDERS o
WHERE o.order_status <> '주문취소'
  AND o.order_time >= '2026-11-22' AND o.order_time < '2026-11-23' + INTERVAL 1 DAY   -- 2026-11-22 ~ 2026-11-23
GROUP BY DATE(o.order_time)
ORDER BY sales_date;

-- ⑪ GROUP BY: 시간대별 주문 수 (관리자 화면의 '시간대별 주문')
SELECT LPAD(HOUR(o.order_time), 2, '0') AS order_hour, COUNT(*) AS order_count
FROM ORDERS o
WHERE o.order_status <> '주문취소'
GROUP BY order_hour
ORDER BY order_hour;

-- ⑫ GROUP BY + JOIN: 결제수단별 매출 (관리자 화면의 '결제수단별 매출')
SELECT p.payment_method, COUNT(*) AS order_count, SUM(p.payment_amount) AS sales
FROM PAYMENT p
JOIN ORDERS o ON o.order_id = p.order_id
WHERE o.order_status <> '주문취소'
GROUP BY p.payment_method
ORDER BY sales DESC;
