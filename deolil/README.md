# 덜일 (Deolil) — 공개 웹사이트

온라인 셀러의 월 정산·마감 운영 대행 서비스 '덜일'의 공개 페이지입니다.
GitHub Pages(무료)로 배포합니다. 서버·도메인·비용 없이 운영됩니다.

## 주소

| 페이지 | URL |
|---|---|
| 랜딩 | https://gentien66.github.io/deolil/ |
| 마감 계산기 (무료 도구) | https://gentien66.github.io/deolil/calculator/ |

## 구조

```
index.html              랜딩 (요금표·리포트 예시·FAQ·환불 규정·신청)
calculator/index.html   마감 계산기 (순이익·본전가·손익분기 ROAS)
404.html                없는 주소 안내
.nojekyll               Jekyll 처리 없이 파일 그대로 서빙
```

## 수정 방법

1. 이 폴더에서 파일을 고친다.
2. `git add -A && git commit -m "..." && git push`
3. 1~2분 뒤 위 주소에 반영된다.

원본(master copy)은 `challenge-day1/landing/index.html`, `challenge-day1/tool/magam-calculator.html`에 있고,
배포용 사본에서 링크(`calculator/`, `../index.html#apply`)와 연락처를 배포 구조에 맞게 바꿔 두었다.

## 운영 원칙

- 신청·문의: gentien66@gmail.com (메일 링크)
- 개인 전화번호·자택 주소는 넣지 않는다.
- 후기·실적은 실제 고객 동의 없이 쓰지 않는다. 리포트 이미지는 "가상 데이터 예시" 표기 필수.
- 도메인 deolil.com은 미등록 상태이며, 등록 후 이 저장소에 `CNAME` 파일을 추가하고 DNS를 연결하면 된다.
