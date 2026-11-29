-- 시연 데이터 정리: 03 / 07 / 08 이 넣은 가상 주문과 임시 메뉴만 지우고 초기 상태(메뉴 13개, 주문 0건, 주문번호 1001부터)로 되돌립니다.
-- 카테고리·초기 메뉴 13개는 지우지 않습니다.
USE ground_cafe;

-- MySQL Workbench 는 기본으로 Safe Updates 가 켜져 있어, WHERE 없는 DELETE 를 Error 1175 로 막는다.
-- 이 파일에서만 잠시 끄고, 마지막에 원래 값으로 되돌린다.
SET @old_safe_updates = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

DELETE FROM ORDERS;                       -- ORDER_ITEM, ORDER_ITEM_EXTRA, PAYMENT 는 ON DELETE CASCADE 로 함께 삭제
DELETE FROM MENU WHERE menu_id = 900;     -- 03 의 임시 메뉴(이미 삭제됐으면 0건)

-- 번호 되돌리기
ALTER TABLE ORDERS     AUTO_INCREMENT = 1001;   -- 주문번호는 1001부터
ALTER TABLE ORDER_ITEM AUTO_INCREMENT = 1;      -- 비어 있으므로 1부터
ALTER TABLE PAYMENT    AUTO_INCREMENT = 1;
ALTER TABLE MENU       AUTO_INCREMENT = 1;      -- 현재 가장 큰 menu_id + 1 로 맞춰진다 (임시 메뉴 900 때문에 901 이 되는 것 방지)

SET SQL_SAFE_UPDATES = @old_safe_updates;
SET SESSION information_schema_stats_expiry = 0;   -- 아래 next_menu_id 를 캐시가 아닌 현재 값으로 보기 위해

SELECT (SELECT COUNT(*) FROM CATEGORY) AS categories, (SELECT COUNT(*) FROM MENU) AS menus,
       (SELECT COUNT(*) FROM ORDERS) AS orders, (SELECT COUNT(*) FROM PAYMENT) AS payments,
       (SELECT AUTO_INCREMENT FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = 'ground_cafe' AND TABLE_NAME = 'MENU') AS next_menu_id;
