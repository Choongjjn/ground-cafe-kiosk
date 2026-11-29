-- GROUND CAFE · 뷰 / 트리거
-- (4장 뷰, 5장 트리거 내용을 적용) — 계정·권한은 06_accounts.sql
USE ground_cafe;

-- ① 뷰: 자주 쓰는 조인과 통계를 가상 릴레이션으로 저장 (식만 저장되고, 질의 때 전개된다)
CREATE OR REPLACE VIEW v_menu_available AS            -- 키오스크 화면용: 판매 중인 메뉴만, 필요한 속성만
  SELECT m.menu_id, c.category_name, m.menu_name, m.price, m.description, m.image
  FROM MENU m JOIN CATEGORY c ON c.category_id = m.category_id
  WHERE m.available = 1;

CREATE OR REPLACE VIEW v_sales_detail AS              -- 취소 주문을 뺀 주문 항목 상세 (메뉴가 삭제돼도 유지)
  SELECT o.order_id, DATE(o.order_time) AS sales_date, i.menu_name,
         COALESCE(c.category_name, '삭제된 메뉴') AS category_name,
         i.quantity, i.quantity * i.unit_price AS line_total
  FROM ORDER_ITEM i
  JOIN ORDERS o        ON o.order_id = i.order_id
  LEFT JOIN MENU m     ON m.menu_id = i.menu_id
  LEFT JOIN CATEGORY c ON c.category_id = m.category_id
  WHERE o.order_status <> '주문취소';

CREATE OR REPLACE VIEW v_daily_sales AS               -- 일별 매출
  SELECT sales_date, COUNT(DISTINCT order_id) AS order_count, SUM(line_total) AS total_sales
  FROM v_sales_detail GROUP BY sales_date;

CREATE OR REPLACE VIEW v_menu_sales AS                -- 메뉴별 판매량 (뷰 위의 뷰)
  SELECT menu_name, SUM(quantity) AS sold_qty, SUM(line_total) AS sales
  FROM v_sales_detail GROUP BY menu_name;

CREATE OR REPLACE VIEW v_drink_menu AS                -- 갱신 가능한 단순 뷰 (WITH CHECK OPTION)
  SELECT menu_id, menu_name, price, available FROM MENU WHERE is_drink = 1
  WITH CHECK OPTION;

SELECT * FROM v_daily_sales ORDER BY sales_date;
SELECT * FROM v_menu_sales ORDER BY sold_qty DESC, sales DESC;

-- ② 트리거: 주문 상태는 한 칸씩만 앞으로, 취소는 주문접수에서만 (서버가 지키던 규칙의 마지막 안전장치)
DROP TRIGGER IF EXISTS trg_orders_status_flow;
DELIMITER //
CREATE TRIGGER trg_orders_status_flow BEFORE UPDATE ON ORDERS
FOR EACH ROW
BEGIN
  IF NEW.order_status <> OLD.order_status AND NOT (
       (OLD.order_status = '주문접수' AND NEW.order_status IN ('조리중','주문취소'))
    OR (OLD.order_status = '조리중'   AND NEW.order_status = '조리완료')
    OR (OLD.order_status = '조리완료' AND NEW.order_status = '전달완료')
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '허용되지 않는 주문 상태 변경';
  END IF;
END //
DELIMITER ;
