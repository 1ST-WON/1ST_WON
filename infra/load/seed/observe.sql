-- 부하 중 DB 연결이 어디서 기다리는지 계정·상태·대기 종류별로 센다. 관리자(또는 pg_monitor) 계정으로 실행한다.
\set ON_ERROR_STOP on
\if :{?interval}
\else
  \set interval 2
\endif
\if :{?count}
\else
  \set count 1
\endif
\pset footer off

SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'HH24:MI:SS') AS at_utc,
       usename,
       coalesce(state, '-') AS state,
       coalesce(wait_event_type, '-') AS wait_type,
       coalesce(wait_event, '-') AS wait_event,
       count(*) AS sessions,
       round(max(extract(epoch FROM clock_timestamp() - xact_start))::numeric, 2) AS max_xact_sec,
       round(max(extract(epoch FROM clock_timestamp() - state_change))::numeric, 2) AS max_state_sec
FROM pg_stat_activity
WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'
GROUP BY usename, state, wait_event_type, wait_event
ORDER BY usename, sessions DESC
\watch i=:interval c=:count
