#!/usr/bin/env bash
set -euo pipefail

engine_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../frontend/src/tools/regex-tester/engine" && pwd)"
go_root="$(go env GOROOT)"
runtime="$go_root/lib/wasm/wasm_exec.js"
if [[ ! -f "$runtime" ]]; then
  runtime="$go_root/misc/wasm/wasm_exec.js"
fi
license="$go_root/LICENSE"
if [[ ! -f "$license" ]]; then
  license="$go_root/../LICENSE"
fi

temp_dir="$(mktemp -d)"
trap 'rm -rf -- "$temp_dir"' EXIT
GOOS=js GOARCH=wasm CGO_ENABLED=0 GO111MODULE=off go build -trimpath -ldflags='-s -w -buildid=' \
  -o "$temp_dir/go-regexp.wasm" "$engine_dir/main.go"
gzip -n -9 -c "$temp_dir/go-regexp.wasm" > "$temp_dir/go-regexp.wasm.gz"
cp "$runtime" "$temp_dir/wasm_exec.js"
cp "$license" "$temp_dir/GO-LICENSE.txt"
mv "$temp_dir/go-regexp.wasm.gz" "$temp_dir/wasm_exec.js" "$temp_dir/GO-LICENSE.txt" "$engine_dir/"
