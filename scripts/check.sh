#!/usr/bin/env bash
# 문법 검사와 엔진 시험. 하나라도 실패하면 0이 아닌 값으로 끝난다.
set -euo pipefail
cd "$(dirname "$0")/.."
node --check engine.js
node --check app.js
node tests/test_engine.js
