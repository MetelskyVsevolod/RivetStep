#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=$(mktemp)
trap 'rm -f "$out"' EXIT
"${CXX:-c++}" -std=c++20 -Wall -Wextra -Werror -pedantic -Iinclude tests/grid.cpp -o "$out"
"$out"
node tests/presentation.cjs
