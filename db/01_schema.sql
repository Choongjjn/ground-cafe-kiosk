-- GROUND CAFE 키오스크 주문 시스템 · DB 스키마 (MySQL 8.0, InnoDB, utf8mb4)
-- 데이터베이스개론 팀 프로젝트 · DB 설계 및 DB 스키마 작성

-- 기존 데이터를 지우지 않는다. (처음부터 다시 만들 때만 00_reset_DANGER.sql 을 먼저 실행)
CREATE DATABASE IF NOT EXISTS ground_cafe CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE ground_cafe;

-- 1) 메뉴 종류
CREATE TABLE IF NOT EXISTS CATEGORY (
  category_id    INT         NOT NULL AUTO_INCREMENT,
  category_name  VARCHAR(30) NOT NULL,
  CONSTRAINT pk_category      PRIMARY KEY (category_id),
  CONSTRAINT uq_category_name UNIQUE (category_name)
) ENGINE=InnoDB;

-- 2) 메뉴 정보
CREATE TABLE IF NOT EXISTS MENU (
  menu_id      INT          NOT NULL AUTO_INCREMENT,
  category_id  INT          NOT NULL,
  menu_name    VARCHAR(50)  NOT NULL,
  menu_name_en VARCHAR(60)  NULL,
  price        INT          NOT NULL,
  description  VARCHAR(255) NULL,
  image        VARCHAR(30)  NOT NULL,
  available    TINYINT(1)   NOT NULL DEFAULT 1,   -- 판매 가능(1) / 품절(0)
  is_drink     TINYINT(1)   NOT NULL DEFAULT 0,   -- 음료는 온도·사이즈·당도·추가 옵션 선택
  iced_only    TINYINT(1)   NOT NULL DEFAULT 0,   -- ICE로만 주문 가능
  featured     TINYINT(1)   NOT NULL DEFAULT 0,   -- 추천 메뉴
  CONSTRAINT pk_menu          PRIMARY KEY (menu_id),
  CONSTRAINT uq_menu_name     UNIQUE (menu_name),
  CONSTRAINT fk_menu_category FOREIGN KEY (category_id)
      REFERENCES CATEGORY (category_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_menu_price    CHECK (price >= 0 AND price <= 1000000),
  CONSTRAINT ck_menu_flags    CHECK (available IN (0,1) AND is_drink IN (0,1)
                                     AND iced_only IN (0,1) AND featured IN (0,1)),
  CONSTRAINT ck_menu_iced     CHECK (iced_only = 0 OR is_drink = 1)
) ENGINE=InnoDB;

-- 3) 주문 기본 정보 (주문번호는 1001부터)
CREATE TABLE IF NOT EXISTS ORDERS (
  order_id      INT         NOT NULL AUTO_INCREMENT,
  order_time    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  order_mode    VARCHAR(10) NOT NULL,
  total_price   INT         NOT NULL,
  order_status  VARCHAR(10) NOT NULL DEFAULT '주문접수',
  CONSTRAINT pk_orders        PRIMARY KEY (order_id),
  CONSTRAINT ck_orders_mode   CHECK (order_mode IN ('매장','포장')),
  CONSTRAINT ck_orders_total  CHECK (total_price >= 0),
  CONSTRAINT ck_orders_status CHECK (order_status IN ('주문접수','조리중','조리완료','전달완료','주문취소')),
  INDEX idx_orders_time   (order_time),             -- 조회 성능용 인덱스: 일별·기간별 매출
  INDEX idx_orders_status (order_status)            --                   상태별 주문 조회
) ENGINE=InnoDB AUTO_INCREMENT=1001;

-- 4) 주문별 메뉴 상세
--    menu_name·unit_price는 주문 당시 값을 저장해, 메뉴가 바뀌거나 삭제돼도 기록이 그대로 남는다.
CREATE TABLE IF NOT EXISTS ORDER_ITEM (
  order_item_id INT         NOT NULL AUTO_INCREMENT,
  order_id      INT         NOT NULL,
  menu_id       INT         NULL,                 -- 메뉴가 삭제되면 NULL (기록은 유지)
  menu_name     VARCHAR(50) NOT NULL,
  quantity      INT         NOT NULL,
  unit_price    INT         NOT NULL,             -- 옵션 금액까지 반영한 1개 가격
  temp          VARCHAR(4)  NULL,                 -- HOT / ICE   (음료만)
  size          CHAR(1)     NULL,                 -- T / G / V   (음료만)
  sugar         VARCHAR(4)  NULL,                 -- 기본 / 적게 / 없음 (음료만)
  CONSTRAINT pk_order_item       PRIMARY KEY (order_item_id),
  CONSTRAINT fk_item_order       FOREIGN KEY (order_id)
      REFERENCES ORDERS (order_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_item_menu        FOREIGN KEY (menu_id)
      REFERENCES MENU (menu_id)    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT ck_item_quantity    CHECK (quantity > 0 AND quantity <= 30),
  CONSTRAINT ck_item_unit_price  CHECK (unit_price >= 0),
  CONSTRAINT ck_item_temp        CHECK (temp  IS NULL OR temp  IN ('HOT','ICE')),
  CONSTRAINT ck_item_size        CHECK (size  IS NULL OR size  IN ('T','G','V')),
  CONSTRAINT ck_item_sugar       CHECK (sugar IS NULL OR sugar IN ('기본','적게','없음')),
  INDEX idx_item_menu (menu_id)                     -- 메뉴별 판매량 조회 (FK 인덱스로도 쓰임)
) ENGINE=InnoDB;

-- 5) 주문 항목의 추가 옵션 (한 항목에 여러 개 가능 → 별도 테이블로 분리해 1NF 유지)
CREATE TABLE IF NOT EXISTS ORDER_ITEM_EXTRA (
  order_item_id INT         NOT NULL,
  extra_name    VARCHAR(10) NOT NULL,
  CONSTRAINT pk_item_extra   PRIMARY KEY (order_item_id, extra_name),
  CONSTRAINT fk_extra_item   FOREIGN KEY (order_item_id)
      REFERENCES ORDER_ITEM (order_item_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT ck_extra_name   CHECK (extra_name IN ('샷 추가','바닐라 시럽','휘핑 크림'))
) ENGINE=InnoDB;

-- 6) 결제 정보 (주문 1건당 결제 1건)
CREATE TABLE IF NOT EXISTS PAYMENT (
  payment_id      INT         NOT NULL AUTO_INCREMENT,
  order_id        INT         NOT NULL,
  payment_method  VARCHAR(10) NOT NULL,
  payment_amount  INT         NOT NULL,
  payment_time    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  payment_status  VARCHAR(10) NOT NULL DEFAULT '모의결제완료',
  CONSTRAINT pk_payment         PRIMARY KEY (payment_id),
  CONSTRAINT uq_payment_order   UNIQUE (order_id),            -- ORDERS 1 : 1 PAYMENT
  CONSTRAINT fk_payment_order   FOREIGN KEY (order_id)
      REFERENCES ORDERS (order_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT ck_payment_method  CHECK (payment_method IN ('카드','카페 선불카드','모바일쿠폰','간편결제','포인트','기타결제')),
  CONSTRAINT ck_payment_amount  CHECK (payment_amount >= 0),
  CONSTRAINT ck_payment_status  CHECK (payment_status IN ('모의결제완료','모의취소'))
) ENGINE=InnoDB;

-- 조회 성능용 인덱스(idx_orders_time, idx_orders_status, idx_item_menu)는 위 CREATE TABLE 안에 두었다.
-- 그래서 이 파일은 여러 번 실행해도 오류가 나지 않는다. (MySQL에는 CREATE INDEX IF NOT EXISTS가 없음)
