#!/usr/bin/env bash
# Real scenario for the user conversations screen (design A09), against the running CI backend.
# Logs in an ordinary user and a business user (OTP 0000), seeds a conversation between them (the
# host's opening message) straight into Postgres, then drives the endpoints the front consumes and
# asserts persistence via the API / DB:
#   list shows the chat -> open thread -> send a text -> send an image -> both persisted -> delete.
set -Eeuo pipefail

BASE="${1:-http://localhost:4000}"
API="$BASE/api/v1"
CODE="${OTP_FIXED_CODE:-0000}"
PGURL="postgresql://withu:withu@localhost:5432/withu"
ORD_TYPE='App\Models\Authentication\UserOrdinary'
BIZ_TYPE='App\Models\Authentication\User'
# Both phones use the stored normalised form (9665 + 8 digits), so the DB lookup matches
# (business/login normalises 05x/5x to 9665x; see common/phone/normalize-phone.ts).
OPHONE="9665$(printf '%08d' $((RANDOM * RANDOM % 100000000)))"
BPHONE="9665$(printf '%08d' $((RANDOM * RANDOM % 100000000)))"

fail() { echo "CHAT SCENARIO FAIL: $*" >&2; exit 1; }
psql_c() { psql "$PGURL" -tAqc "$1"; }

login() { # actor phone -> token
  curl -sS -X POST "$API/$1/login" -H 'content-type: application/json' \
    -d "{\"phone\":\"$2\",\"type_message\":\"sms\"}" >/dev/null
  curl -sS -X POST "$API/$1/checkCode" -H 'content-type: application/json' \
    -d "{\"phone\":\"$2\",\"code\":\"$CODE\"}" | jq -r '.data.access_token // empty'
}

echo "== login ordinary ($OPHONE) [the guest / signed-in user]"
TOKEN=$(login ordinaries "$OPHONE"); [ -n "$TOKEN" ] || fail "no ordinary token"
OID=$(psql_c "select id from user_ordinaries where phone='$OPHONE' order by created_at desc limit 1")
[ -n "$OID" ] || fail "ordinary row not found"

# Seed the business host directly: business OTP sign-up needs more than a phone (company sign-up
# step), so it does not reliably leave a findable users row in CI. A direct insert is deterministic.
echo "== seed the business host user"
BID=$(psql_c "insert into users (id, phone, username, type_account, status_account, created_at, updated_at)
  values (gen_random_uuid(), '$BPHONE', 'Chalet Host', 'business', 'active', now(), now()) returning id")
[ -n "$BID" ] || fail "business host not seeded"
echo "ordinary(guest)=$OID business(host)=$BID"

echo "== seed a conversation with the host's opening message"
CHAT_ID=$(psql_c "insert into chats (id, is_group, created_at, updated_at) values (gen_random_uuid(), false, now(), now()) returning id")
[ -n "$CHAT_ID" ] || fail "chat not created"
psql_c "insert into chat_participants (id, chat_participant_table_id, chat_participant_table_type, chat_id, created_at, updated_at) values
  (gen_random_uuid(), '$OID', \$\$${ORD_TYPE}\$\$, '$CHAT_ID', now(), now()),
  (gen_random_uuid(), '$BID', \$\$${BIZ_TYPE}\$\$, '$CHAT_ID', now(), now())" >/dev/null
psql_c "insert into messages (id, chat_id, message, chat_participant_table_id, chat_participant_table_type, is_read, created_at, updated_at) values
  (gen_random_uuid(), '$CHAT_ID', 'welcome, the pool is private', '$BID', \$\$${BIZ_TYPE}\$\$, false, now(), now())" >/dev/null

authget() { curl -sS "$API/$1" -H "authorization: Bearer $TOKEN" -H 'lang: ar'; }

echo "== list shows the chat"
LIST=$(authget "ordinaries/chats?per_page=50")
echo "$LIST" | jq -e --arg id "$CHAT_ID" '[(.data.data? // .data)[] | select(.id == $id)] | length == 1' >/dev/null \
  || fail "chat $CHAT_ID not in the list"

echo "== open the thread"
msgs() { authget "ordinaries/chats/$CHAT_ID?sort=asc&per_page=200" | jq '(.data.messages.data? // .data.messages)'; }
BEFORE=$(msgs | jq 'length')
echo "messages before: $BEFORE"
[ "$BEFORE" -ge 1 ] || fail "expected the seeded message"

echo "== send a text message"
curl -sS -X POST "$API/ordinaries/chats/send" -H "authorization: Bearer $TOKEN" \
  --form-string "chat_id=$CHAT_ID" --form-string "message=reply from e2e" >/tmp/chat-send-text.json
jq -e '.success == true' /tmp/chat-send-text.json >/dev/null || { cat /tmp/chat-send-text.json; fail "text send not accepted"; }

echo "== send an image message"
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC' | base64 -d > /tmp/chat-pixel.png
curl -sS -X POST "$API/ordinaries/chats/send" -H "authorization: Bearer $TOKEN" \
  --form-string "chat_id=$CHAT_ID" -F "media=@/tmp/chat-pixel.png;type=image/png" >/tmp/chat-send-img.json
jq -e '.success == true' /tmp/chat-send-img.json >/dev/null || { cat /tmp/chat-send-img.json; fail "image send not accepted"; }

echo "== assert both messages persisted"
THREAD=$(msgs)
echo "$THREAD" | jq -e 'any(.[]; .message == "reply from e2e")' >/dev/null || fail "text message did not persist"
echo "$THREAD" | jq -e 'any(.[]; .media != null)' >/dev/null || fail "image message did not persist"
DB_MEDIA=$(psql_c "select count(*) from messages where chat_id='$CHAT_ID' and media is not null")
[ "$DB_MEDIA" -ge 1 ] || fail "no message with media in the DB"
echo "thread now has $(echo "$THREAD" | jq 'length') messages; $DB_MEDIA with media"

echo "== delete the conversation"
curl -sS -X DELETE "$API/ordinaries/chats/$CHAT_ID" -H "authorization: Bearer $TOKEN" >/dev/null
GONE=$(psql_c "select deleted_at from chats where id='$CHAT_ID'")
[ -n "$GONE" ] || fail "chat not soft-deleted"
authget "ordinaries/chats?per_page=50" | jq -e --arg id "$CHAT_ID" '[(.data.data? // .data)[] | select(.id == $id)] | length == 0' >/dev/null \
  || fail "deleted chat still in the list"

echo "CHAT SCENARIO OK (list, open, send text, send image, persistence, delete all verified via API/DB)"
