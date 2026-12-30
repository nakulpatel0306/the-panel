#!/bin/bash
# Downloads the speech models and engines the app needs into app/ (about 75 MB in all).
# Every file is pinned to a version and checked by SHA-256 before it's put in place.
set -euo pipefail
cd "$(dirname "$0")/../app"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

sherpa=https://github.com/k2-fsa/sherpa-onnx/releases/download
npm=https://registry.npmjs.org

ok() { [ -f "$2" ] && [ "$(shasum -a 256 "$2" | cut -c1-64)" = "$1" ]; }

# archive name, then "sha256 path-in-archive destination" for each file to keep
get() {
  local url=$1 name=$2 need=0 zip=-z line sum from to
  shift 2
  case $url in *.bz2) zip=-j ;; esac
  for line in "$@"; do read -r sum from to <<<"$line"; ok "$sum" "$to" || need=1; done
  if [ $need = 0 ]; then echo "$name is already here"; return; fi
  echo "Downloading $name"
  mkdir -p "$tmp/$name"
  curl -fsSL --retry 3 "$url" | tar "$zip" -xf - -C "$tmp/$name" --strip-components 1
  for line in "$@"; do
    read -r sum from to <<<"$line"
    ok "$sum" "$tmp/$name/$from" || { echo "$name: $from doesn't match its checksum, so it wasn't used" >&2; return 1; }
    mkdir -p "$(dirname "$to")"
    mv "$tmp/$name/$from" "$to"
  done
}

pids=()
get "$sherpa/asr-models/sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27.tar.bz2" moonshine \
  "cf524c4862d36e9e5ab032eddc73637efd822d70e868ac575cf1a46e1e4708a0 decoder_model_merged.ort ear/dec.bin" \
  "94e90a4654fc45cdfedb77c4c08e1739f48862998e58fada384b25118134f221 encoder_model.ort ear/enc.bin" \
  "2870d843e14c1e187bf1913a521562a63b53933814bd7f2145120468f494a049 tokens.txt ear/tokens.txt" & pids+=($!)
get "$sherpa/tts-models/kitten-nano-en-v0_8-int8.tar.bz2" kitten \
  "0ba1e21eda9c8bcc4a70ada7e0d27fefc9ba775aaa037547248ec71f9a3d9b7d model.int8.onnx light/m8.bin" \
  "d520519c4a3519d44fcfcd943ed0b1e3c5da5cee0eea501d922fac1a93cd24dc voices.bin light/voices.bin" & pids+=($!)
get "$npm/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz" onnxruntime-web \
  "b8a78c408c40da65fdc8ba0846f7b2948e92a4c6d6b23cc8e4165e428ad95443 dist/ort.wasm.min.js ear/ort.wasm.min.js" \
  "30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3 dist/ort-wasm-simd-threaded.mjs ear/ort-wasm-simd-threaded.mjs" \
  "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d dist/ort-wasm-simd-threaded.wasm ../.cache/engine.wasm" & pids+=($!)
get "$npm/phonemizer/-/phonemizer-1.2.1.tgz" phonemizer \
  "193481f474f7c1ea81df3195d18b45df8ef7254dbdccb3f193d60215c4897bec dist/phonemizer.js voice/phonemizer.js" & pids+=($!)

failed=0
for p in "${pids[@]}"; do wait "$p" || failed=1; done
[ $failed = 0 ] || { echo "Something didn't download. Run this again." >&2; exit 1; }
# The page unpacks the engine itself, which keeps the published copy to 4 MB instead of 15
gzip -9 -n -c ../.cache/engine.wasm > ear/engine.bin
echo "Done, app/ has everything it needs"
