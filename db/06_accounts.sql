-- GROUND CAFE · 계정과 권한 (authorization)
-- ⚠ 실행 전에 아래 두 비밀번호(CHANGE_ME_...)를 반드시 바꾸세요. 팀 공용 서버에서는 팀원과 합의한 뒤 실행하세요.
--    이 파일은 계정을 새로 만들기만 하고, 이미 있는 같은 이름의 계정은 건드리지 않습니다(삭제하지 않음).
USE ground_cafe;

-- 서버용 계정과 조회 전용 계정을 나눈다 (DDL·DROP 권한은 주지 않는다)
CREATE USER IF NOT EXISTS 'gc_app'@'localhost'    IDENTIFIED BY 'CHANGE_ME_app_pw';
CREATE USER IF NOT EXISTS 'gc_report'@'localhost' IDENTIFIED BY 'CHANGE_ME_report_pw';
GRANT SELECT, INSERT, UPDATE, DELETE ON ground_cafe.* TO 'gc_app'@'localhost';
GRANT SELECT ON ground_cafe.v_daily_sales TO 'gc_report'@'localhost';
GRANT SELECT ON ground_cafe.v_menu_sales  TO 'gc_report'@'localhost';
GRANT SELECT ON ground_cafe.v_menu_available TO 'gc_report'@'localhost';

