-- GROUND CAFE · 트리거 / 권한 확인 (MySQL Workbench 에서 ⚡ 한 번으로 실행 가능)
-- 순서: 03 → 05 를 먼저 실행한 뒤 이 파일을 실행한다. (권한 확인은 06 도 실행한 뒤)
-- 상태 변경 시험은 트랜잭션 안에서 하고 마지막에 ROLLBACK 하므로, 여러 번 실행해도 데이터는 그대로다.
-- 오류가 나는 시험도 프로시저 안에서 오류 메시지를 받아 표로 보여 주므로, 스크립트가 중간에 멈추지 않는다.
USE ground_cafe;

-- ① 트리거 시험용 도우미: 주문 시각으로 03 의 시연 주문을 찾아 상태를 바꿔 보고, 허용/거부 결과를 한 줄로 보여 준다
DROP PROCEDURE IF EXISTS sp_try_status;
DELIMITER //
CREATE PROCEDURE sp_try_status(IN p_test VARCHAR(60), IN p_order_time DATETIME, IN p_new_status VARCHAR(10))
proc: BEGIN
  DECLARE v_id  INT DEFAULT NULL;
  DECLARE v_old VARCHAR(10);
  DECLARE v_msg TEXT DEFAULT NULL;

  SELECT order_id, order_status INTO v_id, v_old
    FROM ORDERS WHERE order_time = p_order_time ORDER BY order_id LIMIT 1;
  IF v_id IS NULL THEN
    SELECT p_test AS test, '시연 주문이 없습니다. 03_transaction_and_queries.sql 을 먼저 실행하세요.' AS result;
    LEAVE proc;
  END IF;

  BEGIN
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION
      GET DIAGNOSTICS CONDITION 1 v_msg = MESSAGE_TEXT;   -- 트리거가 SIGNAL 로 막으면 그 메시지를 받는다
    UPDATE ORDERS SET order_status = p_new_status WHERE order_id = v_id;
  END;

  SELECT p_test AS test, v_id AS order_id, v_old AS before_status, p_new_status AS try_status,
         IF(v_msg IS NULL, '허용', CONCAT('거부: ', v_msg)) AS result,
         (SELECT order_status FROM ORDERS WHERE order_id = v_id) AS after_status;
END //
DELIMITER ;

-- ② 트리거 trg_orders_status_flow 시험 (03 직후: 10:05 주문 = 조리중, 11:20 주문 = 조리중, 11-23 09:40 주문 = 주문취소)
START TRANSACTION;
  CALL sp_try_status('1) 조리중 → 전달완료 (단계 건너뛰기)', '2026-11-22 10:05:00', '전달완료');   -- 거부
  CALL sp_try_status('2) 조리중 → 조리완료 (한 칸 앞으로)',  '2026-11-22 10:05:00', '조리완료');   -- 허용
  CALL sp_try_status('3) 조리중 → 주문취소 (조리 시작 후)',  '2026-11-22 11:20:00', '주문취소');   -- 거부
  CALL sp_try_status('4) 주문취소 → 주문접수 (되돌리기)',    '2026-11-23 09:40:00', '주문접수');   -- 거부
ROLLBACK;                                                    -- 시험으로 바뀐 상태(2번)를 원래대로

SELECT order_id, order_time, order_status AS status_after_rollback
FROM ORDERS
WHERE order_time IN ('2026-11-22 10:05:00', '2026-11-22 11:20:00', '2026-11-23 09:40:00')
ORDER BY order_time;

DROP PROCEDURE IF EXISTS sp_try_status;

-- ③ 권한 확인: 06_accounts.sql 로 만든 계정이 어떤 권한을 받았는지 (06 을 실행하지 않았으면 0행)
SELECT GRANTEE, TABLE_SCHEMA AS db, '(DB 전체)' AS object, PRIVILEGE_TYPE
FROM information_schema.SCHEMA_PRIVILEGES
WHERE GRANTEE IN ('''gc_app''@''localhost''', '''gc_report''@''localhost''')
UNION ALL
SELECT GRANTEE, TABLE_SCHEMA, TABLE_NAME, PRIVILEGE_TYPE
FROM information_schema.TABLE_PRIVILEGES
WHERE GRANTEE IN ('''gc_app''@''localhost''', '''gc_report''@''localhost''')
ORDER BY 1, 3, 4;

-- ④ 권한 거부를 직접 보려면 (SQL 파일 하나로는 사용자를 바꿀 수 없어 Workbench 에서 따로 접속한다)
--    Workbench 홈 → MySQL Connections 의 ⊕ → Username: gc_report → 06 에서 정한 비밀번호로 접속한 뒤 실행
--      SELECT * FROM ground_cafe.v_daily_sales;                          -- 성공
--      INSERT INTO ground_cafe.CATEGORY (category_name) VALUES ('x');    -- ERROR 1142 INSERT command denied
--      SELECT * FROM ground_cafe.ORDERS;                                 -- ERROR 1142 SELECT command denied
--    gc_app 으로 접속하면
--      DROP TABLE ground_cafe.PAYMENT;                                   -- ERROR 1142 DROP command denied
