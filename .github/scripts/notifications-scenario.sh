#!/usr/bin/env bash
# Real scenario for the user notifications screen (design A11), against the running CI backend.
# Logs in an ordinary user (OTP 0000), seeds two unread notifications straight into Postgres, then
# drives the endpoints the front consumes and asserts the state via the API / DB:
#   list -> mark one read -> mark all read -> bulk delete -> list is empty.
set -Eeuo pipefail

BASE="${1:-http://localhost:4000}"
API="$BASE/api/v1"
CODE="${OTP_FIXED_CODE:-0000}"
PGURL="postgresql://withu:withu@localhost:5432/withu"
ORD_TYPE='App\Models\Authentication\UserOrdinary'
PHONE="9665$(printf '%08d' $((RANDOM * RANDOM % 100000000)))"

fail() { echo "NOTIF SCENARIO FAIL: $*" >&2; exit 1; }
psql_c() { psql "$PGURL" -tAqc "$1"; }
authget() { curl -sS "$API/$1" -H "authorization: Bearer $TOKEN" -H 'lang: ar'; }

echo "== login ordinary ($PHONE)"
curl -sS -X POST "$API/ordinaries/login" -H 'content-type: application/json' \
  -d "{\"phone\":\"$PHONE\",\"type_message\":\"sms\"}" >/dev/null
TOKEN=$(curl -sS -X POST "$API/ordinaries/checkCode" -H 'content-type: application/json' \
  -d "{\"phone\":\"$PHONE\",\"code\":\"$CODE\"}" | jq -r '.data.access_token // empty')
[ -n "$TOKEN" ] || fail "no access token"

USER_ID=$(psql_c "select id from user_ordinaries where phone='$PHONE' order by created_at desc limit 1")
[ -n "$USER_ID" ] || fail "ordinary user row not found"
echo "ordinary id: $USER_ID"

echo "== seed two unread notifications"
for i in 1 2; do
  psql_c "insert into notifications (id, user_id, user_type, data, type, read_at, created_at, updated_at)
    values (gen_random_uuid(), '$USER_ID', \$\$${ORD_TYPE}\$\$,
      jsonb_build_object('data', jsonb_build_object('title','Booking accepted','body','BN00012${i} payment due'), 'target_id', null, 'type','Reservation'),
      'personal', null, now(), now())" >/dev/null
done

count_total() { authget "ordinaries/notification?per_page=50" | jq '(.data.total? // (.data | length))'; }
count_unread() { authget "ordinaries/notification?per_page=50" | jq '[(.data.data? // .data)[] | select(.read_at == null)] | length'; }
first_id() { authget "ordinaries/notification?per_page=50" | jq -r '(.data.data? // .data)[0].id'; }

TOTAL=$(count_total); UNREAD=$(count_unread)
echo "list -> total=$TOTAL unread=$UNREAD"
[ "$TOTAL" -ge 2 ] || fail "expected >=2 notifications, got $TOTAL"
[ "$UNREAD" -ge 2 ] || fail "expected >=2 unread, got $UNREAD"

ID1=$(first_id)
echo "== mark one read (read/$ID1)"
authget "ordinaries/notification/read/$ID1" >/dev/null
READ_AT=$(psql_c "select read_at from notifications where id='$ID1'")
[ -n "$READ_AT" ] || fail "notification $ID1 was not marked read in the DB"
echo "read_at now: $READ_AT"

echo "== mark all read (readAll)"
authget "ordinaries/notification/readAll" >/dev/null
STILL_UNREAD=$(count_unread)
[ "$STILL_UNREAD" = "0" ] || fail "after readAll, unread=$STILL_UNREAD (expected 0)"

echo "== bulk delete the remaining notifications"
IDS=$(psql_c "select json_agg(id) from notifications where user_id='$USER_ID'")
curl -sS -X POST "$API/ordinaries/notification/delete" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d "{\"values\": $IDS}" >/dev/null
LEFT=$(psql_c "select count(*) from notifications where user_id='$USER_ID'")
[ "$LEFT" = "0" ] || fail "after delete, $LEFT notifications remain (expected 0)"
AFTER=$(count_total)
[ "$AFTER" = "0" ] || fail "list after delete returned $AFTER (expected 0)"

echo "NOTIF SCENARIO OK (list, mark-read, mark-all, bulk-delete all verified via API/DB)"
