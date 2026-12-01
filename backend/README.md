# 좌석 시야 예매 서비스: 백엔드

Spring Boot 4.1 + MyBatis + MySQL 8, Java 17 이상, Maven.

## 들어 있는 것

```
backend/
├─ pom.xml                       의존성 (웹, 검증, MyBatis, MySQL, Lombok)
└─ src/main/
   ├─ java/com/ssafy/seatview/
   │  └─ SeatviewApplication.java   실행 시작점
   └─ resources/
      ├─ application.yml             DB 주소, MyBatis 설정
      └─ application-local.example.yml
```

기능 패키지, API, Mapper, 테이블 SQL은 넣지 않았다.

## 실행하기

1. MySQL에 `seatview` DB를 만든다: `CREATE DATABASE seatview DEFAULT CHARACTER SET utf8mb4;`
2. `src/main/resources/application-local.example.yml`을 같은 폴더에 `application-local.yml`로 복사하고 자기 MySQL 아이디와 비밀번호를 넣는다. 이 파일은 Git에 올라가지 않는다.
3. STS에서 File > Import > Maven > Existing Maven Projects로 `backend` 폴더를 가져온다.
4. `SeatviewApplication`을 우클릭해 Run As > Spring Boot App으로 띄운다. 콘솔에 `Started SeatviewApplication`이 나오면 된다.

## 참고

- **Mapper XML 위치:** `src/main/resources/mapper/` 아래 아무 폴더에 두면 자동으로 읽는다.
- **이름 변환:** DB의 `snake_case` 컬럼이 자바의 `camelCase` 필드로 자동으로 바뀐다.
- **파라미터 이름:** `@PathVariable`, `@RequestParam`, MyBatis `@Param`에는 `@PathVariable("scheduleId")`처럼 이름을 적어 두는 게 안전하다. 이름을 빼면 IDE 설정에 따라 실행 중에 오류가 날 수 있다.
- **Lombok:** STS에서 쓰려면 STS 자체에 Lombok을 설치해야 한다. Help > About 창에 "Lombok … is installed"가 보여야 동작하는 상태다.
