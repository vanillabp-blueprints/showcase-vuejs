#!/bin/sh
set -e
# Proves by file checks and one backend test: BE-005, BE-010, BE-011, BE-007, BE-008, BE-013
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
realm=$backend/keycloak/realm.json
compose=$backend/docker-compose.yaml
java=$backend/application/src/main/java/com/acme/cockpit

echo "== BE-013 realm.json and Keycloak in docker-compose.yaml"
test -f "$realm"
python3 - "$realm" <<'PY'
import json, sys
realm = json.load(open(sys.argv[1]))
clients = {c["clientId"]: c for c in realm["clients"]}
cockpit = clients["business-cockpit"]
assert "http://localhost:*" in cockpit["redirectUris"], "redirect"
assert "http://localhost:*" in cockpit["attributes"]["post.logout.redirect.uris"], "post logout"
assert "http://localhost:8080/" in cockpit["attributes"]["post.logout.redirect.uris"], "start page"
directory = clients["business-cockpit-directory"]
assert directory["serviceAccountsEnabled"] is True
assert "kc-admin-api" in directory["defaultClientScopes"], "kc-admin-api"
assert any(s["name"] == "kc-admin-api" for s in realm["clientScopes"]), "scope defined"
roles = [m for u in realm["users"] if u["username"] == "service-account-business-cockpit-directory" for m in u["clientRoles"]["realm-management"]]
assert roles == ["view-users"], roles
assert len(realm["groups"]) == 1
people = [u for u in realm["users"] if not u["username"].startswith("service-account-")]
assert len(people) == 1 and people[0]["groups"] == ["/" + realm["groups"][0]["name"]]
PY
grep -q 'quay.io/keycloak/keycloak:[0-9]' "$compose"
grep -q 'start-dev' "$compose"
grep -q -- '--import-realm' "$compose"
grep -q 'keycloak/realm.json' "$compose"
docker compose -f "$compose" config -q

echo "== BE-005 BE-010 BE-011 the application writes the chain, the provider and the mappers"
grep -q 'guiHttpSecurity' $java/security/GuiSecurityConfiguration.java
grep -q 'userDetailsProvider' $java/security/GuiSecurityConfiguration.java
! grep -rq 'jwtMapper\|GrantedAuthoritiesMapper' $java
! grep -rq 'Authorization' $java
test "$(grep -rl 'implements UserDirectoryService' $java | wc -l)" -eq 0

test -f $backend/application/src/test/java/com/acme/cockpit/login/ALoginAtKeycloakTest.java
echo "== BE-005 BE-007 BE-008 BE-010 BE-011 backend tests"
(cd "$backend" && mvn -o -q -B verify)
echo "S06 passes"
