import { copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'

const files = [
  ['node_modules/stockfish/bin/stockfish-18-single.js', 'public/stockfish/stockfish-18-single.js'],
  ['node_modules/stockfish/bin/stockfish-18-single.wasm', 'public/stockfish/stockfish-18-single.wasm'],
]

for (const [src, dest] of files) {
  if (!existsSync(src)) {
    console.error(`[copy-stockfish] missing: ${src}`)
    process.exit(1)
  }
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(src, dest)
  console.log(`[copy-stockfish] ${src} -> ${dest}`)
}
