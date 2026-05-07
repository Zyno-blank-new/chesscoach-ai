<template>
  <div class="chess-container">
    <!-- Board -->
    <div class="board-wrap">
      <div class="board" ref="boardEl">
        <div
          v-for="square in squares"
          :key="square.id"
          class="square"
          :data-file="square.id[0]"
          :data-rank="square.id[1]"
          :class="[
            square.light ? 'sq-light' : 'sq-dark',
            selectedSquare === square.id && 'sq-selected',
            lastMove?.from === square.id && 'sq-last',
            lastMove?.to === square.id && 'sq-last',
            drag.overSquare === square.id && drag.active && isLegalTarget(square.id) && 'sq-drag-over',
            checkmatedKingSquare === square.id && 'sq-checkmate',
          ]"
          @mousedown="onSquareMouseDown(square.id, $event)"
        >
          <!-- Legal move dot (empty square) -->
          <div v-if="isLegalTarget(square.id) && !getPiece(square.id)" class="legal-dot" />
          <!-- Legal capture ring -->
          <div v-if="isLegalTarget(square.id) && getPiece(square.id)" class="legal-ring" />
          <!-- Piece — hidden on its source square while dragging -->
          <img
            v-if="getPiece(square.id)"
            :src="getPieceSVGURL(getPiece(square.id))"
            class="piece"
            :class="{
              'piece-selected': selectedSquare === square.id && !drag.active,
              'piece-dragging': drag.active && drag.from === square.id,
            }"
            draggable="false"
          />
        </div>
      </div>
    </div>
  </div>

  <!-- Ghost piece: follows cursor during drag, rendered above everything -->
  <Teleport to="body">
    <img
      v-if="drag.active && drag.imgSrc"
      :src="drag.imgSrc"
      class="ghost-piece"
      :style="{
        left: drag.x - drag.size / 2 + 'px',
        top:  drag.y - drag.size / 2 + 'px',
        width: drag.size + 'px',
        height: drag.size + 'px',
      }"
      draggable="false"
    />
  </Teleport>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import { getPieceSVGDataURL } from '../utils/pieces'

const props = defineProps<{
  locked?: boolean
}>()

const emit = defineEmits<{
  moveMade: [move: { from: string; to: string; san: string; fen: string; fenBefore: string; uci: string }]
}>()

const chess       = ref(new Chess())
const selectedSquare = ref<string | null>(null)
const legalMoves  = ref<string[]>([])
const lastMove    = ref<{ from: string; to: string } | null>(null)
const boardEl     = ref<HTMLElement | null>(null)

const DRAG_THRESHOLD = 6 // px — below this, treat as a click

const drag = reactive({
  active:     false,   // ghost is showing
  from:       '',
  imgSrc:     '',
  startX:     0,
  startY:     0,
  x:          0,
  y:          0,
  size:       80,
  overSquare: null as string | null,
})

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

const squares = computed(() => {
  const result = []
  for (let r = 7; r >= 0; r--) {
    for (let f = 0; f < 8; f++) {
      const id = `${files[f]}${r + 1}`
      result.push({ id, light: (r + f) % 2 !== 0 })
    }
  }
  return result
})

// Track chess state changes so the checkmate highlight reacts to moves.
const chessVersion = ref(0)
function bumpChessVersion() { chessVersion.value++ }

const checkmatedKingSquare = computed<string | null>(() => {
  void chessVersion.value
  const c = chess.value
  if (!c.isCheckmate()) return null
  const loser = c.turn() // side to move is checkmated
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = `${files[f]}${r + 1}` as any
      const p = c.get(sq)
      if (p && p.type === 'k' && p.color === loser) return sq
    }
  }
  return null
})

function getPiece(sq: string) {
  return chess.value.get(sq as any)
}
function getPieceSVGURL(piece: any): string {
  return getPieceSVGDataURL(piece)
}
function isLegalTarget(sq: string): boolean {
  return legalMoves.value.includes(sq)
}

// ── Square mousedown: start potential drag ──────────────────────────────────
function onSquareMouseDown(sq: string, e: MouseEvent) {
  if (e.button !== 0) return
  if (props.locked) return
  e.preventDefault()

  const piece = getPiece(sq)

  // If a piece of the current turn is here, set up for drag + selection
  if (piece && piece.color === chess.value.turn()) {
    selectSquare(sq)

    const boardRect = boardEl.value!.getBoundingClientRect()
    drag.size    = (boardRect.width / 8) * 1.1
    drag.from    = sq
    drag.imgSrc  = getPieceSVGURL(piece)
    drag.startX  = e.clientX
    drag.startY  = e.clientY
    drag.x       = e.clientX
    drag.y       = e.clientY
    drag.active  = false        // won't show ghost until threshold crossed
    drag.overSquare = sq

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup',   onMouseUp)
    return
  }

  // Clicking on a legal target square (click-to-move)
  if (selectedSquare.value && isLegalTarget(sq)) {
    tryMove(selectedSquare.value, sq)
    return
  }

  // Clicking elsewhere deselects
  selectedSquare.value = null
  legalMoves.value = []
}

// ── Mouse move: activate ghost once threshold is crossed ────────────────────
function onMouseMove(e: MouseEvent) {
  drag.x = e.clientX
  drag.y = e.clientY

  if (!drag.active) {
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (Math.sqrt(dx * dx + dy * dy) > DRAG_THRESHOLD) {
      drag.active = true
    }
  }

  drag.overSquare = getSquareAt(e.clientX, e.clientY)
}

// ── Mouse up: drop or cancel ────────────────────────────────────────────────
function onMouseUp(e: MouseEvent) {
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup',   onMouseUp)

  const wasDragging = drag.active
  drag.active     = false
  drag.overSquare = null

  const targetSq = getSquareAt(e.clientX, e.clientY)

  if (wasDragging) {
    // Dropped on a valid target
    if (targetSq && drag.from && isLegalTarget(targetSq)) {
      tryMove(drag.from, targetSq)
    } else if (!targetSq || targetSq !== drag.from) {
      // Dropped off-board or on an illegal square — deselect
      selectedSquare.value = null
      legalMoves.value = []
    }
    // If dropped back on origin square: keep selection (piece snaps back)
  }
  // else: it was a click → selection already happened in mousedown

  drag.from    = ''
  drag.imgSrc  = ''
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function getSquareAt(clientX: number, clientY: number): string | null {
  if (!boardEl.value) return null
  const rect = boardEl.value.getBoundingClientRect()
  const col  = Math.floor((clientX - rect.left)  / (rect.width  / 8))
  const row  = Math.floor((clientY - rect.top)   / (rect.height / 8))
  if (col < 0 || col > 7 || row < 0 || row > 7) return null
  return `${files[col]}${8 - row}`
}

function selectSquare(sq: string) {
  selectedSquare.value = sq
  legalMoves.value = chess.value
    .moves({ square: sq as any, verbose: true })
    .map((m: any) => m.to)
}

function tryMove(from: string, to: string) {
  try {
    const fenBefore = chess.value.fen()
    const promotion = 'q'
    const move = chess.value.move({ from, to, promotion })
    if (move) {
      lastMove.value = { from: move.from, to: move.to }
      bumpChessVersion()
      const uci = move.from + move.to + (move.promotion || '')
      emit('moveMade', { from: move.from, to: move.to, san: move.san, fen: chess.value.fen(), fenBefore, uci })
    }
  } catch {}
  selectedSquare.value = null
  legalMoves.value = []
}

// Expose method for external AI moves
function playMove(from: string, to: string, promotion?: string): { san: string; fen: string; fenBefore: string; uci: string } | null {
  try {
    const fenBefore = chess.value.fen()
    const move = chess.value.move({ from, to, promotion: promotion || 'q' })
    if (move) {
      lastMove.value = { from: move.from, to: move.to }
      bumpChessVersion()
      const uci = move.from + move.to + (move.promotion || '')
      return { san: move.san, fen: chess.value.fen(), fenBefore, uci }
    }
  } catch {}
  return null
}

function getStatus(): { over: boolean; reason: 'checkmate' | 'stalemate' | 'draw' | null; winner: 'w' | 'b' | null } {
  const c = chess.value
  if (c.isCheckmate()) {
    // side to move has no legal moves → they lost; winner is the other side
    const winner: 'w' | 'b' = c.turn() === 'w' ? 'b' : 'w'
    return { over: true, reason: 'checkmate', winner }
  }
  if (c.isStalemate()) return { over: true, reason: 'stalemate', winner: null }
  if (c.isDraw()) return { over: true, reason: 'draw', winner: null }
  return { over: false, reason: null, winner: null }
}

function isInCheck(): boolean {
  return chess.value.isCheck()
}

function reset() {
  chess.value = new Chess()
  selectedSquare.value = null
  legalMoves.value = []
  lastMove.value = null
  bumpChessVersion()
}

defineExpose({ playMove, getStatus, isInCheck, reset })

onUnmounted(() => {
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup',   onMouseUp)
})
</script>

<style scoped>
.chess-container {
  display: flex;
  align-items: flex-start;
  user-select: none;
}

.board-wrap {
  display: flex;
  flex-direction: column;
}

.board {
  width: var(--board-size, 560px);
  height: var(--board-size, 560px);
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  border-radius: 6px;
  overflow: hidden;
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.04),
    0 0 40px rgba(0,0,0,0.6),
    0 20px 60px rgba(0,0,0,0.4);
  cursor: default;
}

.square {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.08s;
}

/* Square colors — lichess purple theme */
.sq-light  { background: #ebecd0; }
.sq-dark   { background: #b8a9e8; }

/* In-square coordinate labels — bottom-rank files, h-file ranks */
.square[data-rank="1"]::before {
  content: attr(data-file);
  position: absolute;
  left: 3px;
  bottom: 1px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.2px;
  pointer-events: none;
  text-transform: uppercase;
  opacity: 0.75;
}
.square[data-file="h"]::after {
  content: attr(data-rank);
  position: absolute;
  right: 3px;
  top: 1px;
  font-size: 10px;
  font-weight: 600;
  pointer-events: none;
  opacity: 0.75;
}
/* Label color: contrast against square */
.sq-light[data-rank="1"]::before,
.sq-light[data-file="h"]::after { color: #8a7db8; }
.sq-dark[data-rank="1"]::before,
.sq-dark[data-file="h"]::after  { color: #ebecd0; }

/* Selected (click-mode) — #8b7ed8 purple */
.sq-light.sq-selected,
.sq-dark.sq-selected { background: #8b7ed8 !important; }

/* Last move — #7ce8c9 mint/marine green */
.sq-light.sq-last,
.sq-dark.sq-last { background: #7ce8c9 !important; }

/* Drag hover over legal square — muted mint, echoes screenshot */
.sq-light.sq-drag-over { background: rgba(140, 200, 150, 0.55) !important; }
.sq-dark.sq-drag-over  { background: rgba(110, 170, 130, 0.60) !important; }

/* Checkmated king — bright red pulse */
.sq-checkmate {
  background: radial-gradient(circle at center, #ff5555 0%, #c41e1e 70%) !important;
  animation: checkmatePulse 1.2s ease-in-out infinite;
}
@keyframes checkmatePulse {
  0%, 100% { box-shadow: inset 0 0 0 0 rgba(255, 80, 80, 0); }
  50%      { box-shadow: inset 0 0 24px 4px rgba(255, 80, 80, 0.6); }
}

/* ── Piece ─────────────────────────────────────────────────────────────── */
.piece {
  width: 82%;
  height: 82%;
  object-fit: contain;
  cursor: grab;
  transition: opacity 0.08s, filter 0.08s;
  z-index: 2;
  filter: drop-shadow(1px 2px 3px rgba(0,0,0,0.45));
  pointer-events: none;   /* square handles events */
}

/* Piece selected via click (not dragging) */
.piece-selected {
  filter: drop-shadow(0 0 6px #8b7ed8) drop-shadow(1px 2px 3px rgba(0,0,0,0.45));
  transform: scale(1.08);
}

/* Source piece while ghost is active — fade it out */
.piece-dragging {
  opacity: 0.25;
  filter: none;
}

/* ── Legal move hints ──────────────────────────────────────────────────── */
.legal-dot {
  position: absolute;
  width: 30%;
  height: 30%;
  border-radius: 50%;
  background: rgba(40, 20, 70, 0.22);
  z-index: 3;
  pointer-events: none;
}
.sq-dark .legal-dot { background: rgba(40, 20, 70, 0.32); }

.legal-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: inset 0 0 0 5px rgba(40, 20, 70, 0.22);
  z-index: 3;
  pointer-events: none;
}
.sq-dark .legal-ring { box-shadow: inset 0 0 0 5px rgba(40, 20, 70, 0.32); }

</style>

<!-- Ghost piece styles are NOT scoped — they're teleported to <body> -->
<style>
.ghost-piece {
  position: fixed;
  pointer-events: none;
  z-index: 9999;
  object-fit: contain;
  filter: drop-shadow(3px 6px 12px rgba(0,0,0,0.55));
  transform: scale(1.12);
  cursor: grabbing;
  /* Prevents any layout shift */
  will-change: left, top;
}
</style>
