-- 청약 접수 기간은 실행 시각 기준이라, 실험마다 부하 공모의 기간만 다시 연다.
\set ON_ERROR_STOP on
\if :{?hours}
\else
  \set hours 6
\endif

UPDATE broker.offerings
SET opens_at = now() - interval '1 minute',
    closes_at = now() + make_interval(hours => :hours),
    status = 'PUBLISHED',
    published_at = coalesce(published_at, now() - interval '1 minute'),
    version = version + 1
WHERE id = '22300000-0000-4000-8000-000000000004' AND title LIKE '[LOAD223]%'
RETURNING id, title, status, opens_at, closes_at;
