#!/bin/sh
set -e
# Proves by build and file checks: BE-001, BE-024, BE-025, BE-002, BE-003, BE-014
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
parent=$backend/pom.xml
app=$backend/application
count() { grep -c "$1" "$2" || true; }

echo "== BE-001 parent pom, modules, Java, the two BOMs once, no spring-cloud"
test -f "$parent"
grep -q '<groupId>com.acme</groupId>' "$parent"
grep -q '<artifactId>business-cockpit-backend</artifactId>' "$parent"
grep -q '<module>types</module>' "$parent"
grep -q '<module>application</module>' "$parent"
grep -q '<java.version>25</java.version>' "$parent"
test "$(count '<artifactId>spring-boot-dependencies</artifactId>' "$parent")" = 1
test "$(count '<artifactId>business-cockpit-bom</artifactId>' "$parent")" = 1
grep -q '<business-cockpit.version>1.0.0-SNAPSHOT</business-cockpit.version>' "$parent"
! grep -rq 'spring-cloud-dependencies' "$backend" --include=pom.xml
test ! -e "$backend/build.gradle.kts"

echo "== BE-024 plugin version is the version of the imported spring-boot-dependencies"
grep -q '<spring-boot.version>' "$parent"
grep -A3 '<artifactId>spring-boot-maven-plugin</artifactId>' "$parent" | grep -q '<version>${spring-boot.version}</version>'
grep -A3 '<artifactId>spring-boot-dependencies</artifactId>' "$parent" | grep -q '<version>${spring-boot.version}</version>'
if grep -q '<business-cockpit.version>.*-SNAPSHOT' "$parent"; then
  grep -q 'central.sonatype.com/repository/maven-snapshots' "$parent"
else
  ! grep -q 'maven-snapshots' "$parent"
fi

echo "== BE-002 application depends on business-cockpit, no UI jar (hosting behind)"
grep -q '<artifactId>business-cockpit</artifactId>' "$app/pom.xml"
! grep -q 'business-cockpit-ui' "$app/pom.xml"

echo "== BE-025 starters: oauth2 client and mail, no kafka, no ldap, no versions"
grep -q '<artifactId>spring-boot-starter-oauth2-client</artifactId>' "$app/pom.xml"
grep -q '<artifactId>spring-boot-starter-mail</artifactId>' "$app/pom.xml"
! grep -Eq 'spring-kafka|bpms-protobuf-api|spring-ldap-core' "$app/pom.xml"
! grep -q 'oauth2-client</artifactId>[[:space:]]*<version>' "$app/pom.xml"

echo "== BE-003 plain main class outside io.vanillabp.cockpit"
main=$app/src/main/java/com/acme/cockpit/CockpitApplication.java
grep -q '^package com.acme.cockpit;' "$main"
grep -q '@SpringBootApplication' "$main"
! grep -q 'BusinessCockpitApplication' "$main"

echo "== BE-014 application.yaml"
yaml=$app/src/main/resources/config/application.yaml
grep -q 'write-concern: majority' "$yaml"
grep -q 'write-concern-journal: true' "$yaml"
grep -A2 'virtual:' "$yaml" | grep -q 'enabled: true'
grep -q 'password: ${BPMS_API_PASSWORD}' "$yaml"
grep -q 'hmacSHA256-base64: ${COCKPIT_JWT_KEY}' "$yaml"
grep -q 'uri: ${MONGODB_URI}' "$yaml"
grep -q 'client-secret: ${OIDC_CLIENT_SECRET}' "$yaml"
! grep -q 'classpath:/static' "$yaml"
! grep -q 'spa-default-file' "$yaml"

echo "== the repository builds"
types_library=$(cd packages/bc-types >/dev/null && pwd)
(cd "$backend" && mvn -o -q -B verify -DskipTests -Dbc-types.local="$types_library")
echo "S04 passes"
