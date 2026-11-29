-- GROUND CAFE · 관리자 통계 화면이 실행하는 집계 쿼리 (GET /api/admin/stats)
-- 서버(server/src/store/mysqlStore.js 의 STATS_SQL)가 이 쿼리를 그대로 실행하고, 결과를 화면에 보여 준다.
-- Workbench 에서 이 파일을 실행해 관리자 화면의 숫자와 같은지 비교할 수 있다.
-- 기간을 정하려면 아래 @from / @to 에 날짜를 넣는다. (NULL 이면 전체 기간, 화면의 '전체' 버튼과 같음)
-- 서버는 ? 자리에 값을 넘기는 prepared statement 로 실행한다. 여기서는 확인용으로 변수를 쓴다.
USE ground_cafe;

SET @from = NULL;   -- 예: '2026-11-30'
SET @to   = NULL;   -- 예: '2026-11-30'

-- 요약: 주문 건수 · 매출 합계 · 평균 주문 금액 (취소 주문 제외)
SELECT COUNT(*) AS orderCount, COALESCE(SUM(o.total_price), 0) AS amount,
       COALESCE(ROUND(AVG(o.total_price)), 0) AS average
FROM ORDERS o
WHERE o.order_status <> '주문취소'
  AND (@from IS NULL OR o.order_time >= @from)
  AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY));

-- 판매 수량
SELECT COALESCE(SUM(i.quantity), 0) AS quantity
FROM ORDER_ITEM i JOIN ORDERS o ON o.order_id = i.order_id
WHERE o.order_status <> '주문취소'
  AND (@from IS NULL OR o.order_time >= @from)
  AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY));

-- ① 일별 매출
SELECT DATE_FORMAT(o.order_time, '%Y-%m-%d') AS sales_date, SUM(o.total_price) AS amount
FROM ORDERS o
WHERE o.order_status <> '주문취소'
  AND (@from IS NULL OR o.order_time >= @from)
  AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY))
GROUP BY sales_date
ORDER BY sales_date;

-- ② 메뉴별 판매량 (화면의 "아메리카노 3개"는 이 SUM(i.quantity) 결과)
SELECT i.menu_id, i.menu_name, SUM(i.quantity) AS quantity, SUM(i.quantity * i.unit_price) AS amount
FROM ORDER_ITEM i JOIN ORDERS o ON o.order_id = i.order_id
WHERE o.order_status <> '주문취소'
  AND (@from IS NULL OR o.order_time >= @from)
  AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY))
GROUP BY i.menu_id, i.menu_name
ORDER BY quantity DESC, amount DESC, i.menu_name COLLATE utf8mb4_bin;

-- ③ 카테고리별 매출 (메뉴가 삭제된 항목도 빠지지 않게 LEFT JOIN)
SELECT category, amount FROM (
  SELECT COALESCE(c.category_name, '삭제된 메뉴') AS category, SUM(i.quantity * i.unit_price) AS amount
  FROM ORDER_ITEM i
  JOIN ORDERS o        ON o.order_id = i.order_id
  LEFT JOIN MENU m     ON m.menu_id = i.menu_id
  LEFT JOIN CATEGORY c ON c.category_id = m.category_id
  WHERE o.order_status <> '주문취소'
    AND (@from IS NULL OR o.order_time >= @from)
    AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY))
  GROUP BY category) t
ORDER BY amount DESC, category COLLATE utf8mb4_bin;

-- ④ 시간대별 주문 건수
SELECT DATE_FORMAT(o.order_time, '%H') AS hour, COUNT(*) AS count
FROM ORDERS o
WHERE o.order_status <> '주문취소'
  AND (@from IS NULL OR o.order_time >= @from)
  AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY))
GROUP BY hour
ORDER BY hour;

-- ⑤ 결제수단별 매출
SELECT p.payment_method AS method, SUM(p.payment_amount) AS amount
FROM ORDERS o JOIN PAYMENT p ON p.order_id = o.order_id
WHERE o.order_status <> '주문취소'
  AND (@from IS NULL OR o.order_time >= @from)
  AND (@to   IS NULL OR o.order_time < DATE_ADD(@to, INTERVAL 1 DAY))
GROUP BY p.payment_method
ORDER BY amount DESC, p.payment_method COLLATE utf8mb4_bin;

-- 관리자 화면 상단 카드 (GET /api/admin/dashboard): 누적 주문(취소 포함) · 누적 매출(취소 제외) · 전달 완료
SELECT COUNT(*) AS orderCount,
       COALESCE(SUM(CASE WHEN order_status <> '주문취소' THEN total_price ELSE 0 END), 0) AS revenue,
       COALESCE(SUM(order_status = '전달완료'), 0) AS delivered
FROM ORDERS;
