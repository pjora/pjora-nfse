#!/usr/bin/env bash
# Generates the self-signed test A1 certificates in fixtures/ (password "segredo").
# The subject alternative name carries a responsible person's otherName (2.16.76.1.3.4) before the company's CNPJ
# otherName (2.16.76.1.3.3), so a reader that takes any 14 digits picks the wrong one and fails the tests.
# Needs OpenSSL 3 (for -legacy). The CNPJ 12.345.678/0001-95 is a made-up test number.
set -euo pipefail

openssl_bin="${OPENSSL:-openssl}"
fixtures="$(cd "$(dirname "$0")/.." && pwd)/fixtures"
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT

cat > "$workdir/openssl.cnf" <<'CONFIG'
[req]
distinguished_name = subject
x509_extensions = extensions
prompt = no

[subject]
CN = EMPRESA TESTE LTDA:12345678000195

[extensions]
subjectAltName = otherName:2.16.76.1.3.4;UTF8:0101198012345678909000000000000000000000000000,otherName:2.16.76.1.3.3;UTF8:12345678000195
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = clientAuth
CONFIG

"$openssl_bin" req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -config "$workdir/openssl.cnf" -keyout "$workdir/key.pem" -out "$workdir/certificate.pem"

"$openssl_bin" pkcs12 -export -passout pass:segredo \
  -inkey "$workdir/key.pem" -in "$workdir/certificate.pem" -out "$fixtures/modern.pfx"

"$openssl_bin" pkcs12 -export -legacy -passout pass:segredo \
  -inkey "$workdir/key.pem" -in "$workdir/certificate.pem" -out "$fixtures/legacy.pfx"
