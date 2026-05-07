import { Chess } from 'chess.js'

const FILES = 'abcdefgh'
const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3.25, r: 5, q: 9, k: 0 }

export interface KingSafetySide {
  square: string | null
  castled: 'kingside' | 'queenside' | 'none'
  pawnShieldCount: number       // friendly pawns on the 3 files covering the king, within 2 ranks ahead
  attackersWithin2: number      // enemy pieces whose square is within Chebyshev-2 of the king
  openFilesNear: string[]       // files with no pawns of either side, within 1 file of king
}

export interface PawnStructureSide {
  doubledFiles: string[]
  isolatedSquares: string[]
  passedSquares: string[]
  islands: number
}

export interface DevelopmentSide {
  minorsDeveloped: number       // out of 4
  castled: boolean
  queenMovedEarly: boolean      // queen off starting square in opening/early middlegame
}

export interface MaterialSummary {
  whiteKnights: number
  whiteBishops: number
  whiteRooks: number
  whiteQueens: number
  blackKnights: number
  blackBishops: number
  blackRooks: number
  blackQueens: number
  whiteHasBishopPair: boolean
  blackHasBishopPair: boolean
}

export interface Fork {
  attackerSquare: string
  attackerPiece: string
  attackerColor: 'w' | 'b'
  targets: { square: string; piece: string }[]
}

export interface Pin {
  pinnedSquare: string
  pinnedPiece: string
  pinnedColor: 'w' | 'b'
  pinnerSquare: string
  pinnerPiece: string
  behindSquare: string
  behindPiece: string
}

export interface PositionAnalysis {
  kingSafety: { white: KingSafetySide; black: KingSafetySide }
  pawnStructure: { white: PawnStructureSide; black: PawnStructureSide }
  development: { white: DevelopmentSide; black: DevelopmentSide }
  material: MaterialSummary
  openFiles: string[]
  halfOpenFilesFor: { white: string[]; black: string[] }
  forks: Fork[]
  pins: Pin[]
}

type Cell = { type: string; color: 'w' | 'b' } | null
type Board = Cell[][]

function sq(fileIdx: number, rankIdx: number): string {
  return FILES[fileIdx] + (8 - rankIdx)
}

function forEachPiece(board: Board, fn: (p: { type: string; color: 'w' | 'b' }, file: number, rank: number) => void) {
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f]
      if (cell) fn(cell, f, r)
    }
  }
}

// ─── Material ──────────────────────────────────────────────
function countMaterial(board: Board): MaterialSummary {
  const m: MaterialSummary = {
    whiteKnights: 0, whiteBishops: 0, whiteRooks: 0, whiteQueens: 0,
    blackKnights: 0, blackBishops: 0, blackRooks: 0, blackQueens: 0,
    whiteHasBishopPair: false, blackHasBishopPair: false,
  }
  forEachPiece(board, (p) => {
    if (p.color === 'w') {
      if (p.type === 'n') m.whiteKnights++
      else if (p.type === 'b') m.whiteBishops++
      else if (p.type === 'r') m.whiteRooks++
      else if (p.type === 'q') m.whiteQueens++
    } else {
      if (p.type === 'n') m.blackKnights++
      else if (p.type === 'b') m.blackBishops++
      else if (p.type === 'r') m.blackRooks++
      else if (p.type === 'q') m.blackQueens++
    }
  })
  m.whiteHasBishopPair = m.whiteBishops >= 2
  m.blackHasBishopPair = m.blackBishops >= 2
  return m
}

// ─── King safety ───────────────────────────────────────────
function findKing(board: Board, color: 'w' | 'b'): { sq: string; file: number; rank: number } | null {
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f]
      if (cell && cell.type === 'k' && cell.color === color) {
        return { sq: sq(f, r), file: f, rank: r }
      }
    }
  }
  return null
}

function detectCastled(kingSq: string, color: 'w' | 'b'): 'kingside' | 'queenside' | 'none' {
  if (color === 'w') {
    if (kingSq === 'g1') return 'kingside'
    if (kingSq === 'c1') return 'queenside'
  } else {
    if (kingSq === 'g8') return 'kingside'
    if (kingSq === 'c8') return 'queenside'
  }
  return 'none'
}

function computeKingSafety(
  chess: Chess,
  board: Board,
  king: { file: number; rank: number; sq: string } | null,
  color: 'w' | 'b',
): KingSafetySide {
  if (!king) {
    return { square: null, castled: 'none', pawnShieldCount: 0, attackersWithin2: 0, openFilesNear: [] }
  }
  const enemy: 'w' | 'b' = color === 'w' ? 'b' : 'w'
  const castled = detectCastled(king.sq, color)

  // Pawn shield: friendly pawns on king's file and its two neighbours, on the rank(s) ahead.
  const fileRange = [king.file - 1, king.file, king.file + 1].filter(f => f >= 0 && f <= 7)
  const ahead = color === 'w' ? [-1, -2] : [1, 2] // rank deltas (rank index 0 = rank 8)
  let pawnShield = 0
  for (const fi of fileRange) {
    for (const dr of ahead) {
      const nr = king.rank + dr
      if (nr < 0 || nr > 7) continue
      const cell = board[nr][fi]
      if (cell && cell.type === 'p' && cell.color === color) pawnShield++
    }
  }

  // Attackers within Chebyshev-2 of the king (enemy pieces physically near).
  let attackersNear = 0
  forEachPiece(board, (p, f, r) => {
    if (p.color !== enemy) return
    const cheb = Math.max(Math.abs(f - king.file), Math.abs(r - king.rank))
    if (cheb <= 2) attackersNear++
  })

  // Open files near king (no pawns of either side on the file) within 1 file.
  const openNear: string[] = []
  for (const fi of fileRange) {
    let hasPawn = false
    for (let r = 0; r < 8; r++) {
      const cell = board[r][fi]
      if (cell && cell.type === 'p') { hasPawn = true; break }
    }
    if (!hasPawn) openNear.push(FILES[fi])
  }

  // Silence unused-var lint for chess while leaving the param in place for future use.
  void chess
  return {
    square: king.sq,
    castled,
    pawnShieldCount: pawnShield,
    attackersWithin2: attackersNear,
    openFilesNear: openNear,
  }
}

// ─── Pawn structure ────────────────────────────────────────
function computePawnStructure(board: Board, color: 'w' | 'b'): PawnStructureSide {
  const pawnsByFile: Record<string, string[]> = {}
  const ownPawns: string[] = []
  forEachPiece(board, (p, f, r) => {
    if (p.type !== 'p' || p.color !== color) return
    const s = sq(f, r)
    const file = FILES[f]
    ;(pawnsByFile[file] = pawnsByFile[file] || []).push(s)
    ownPawns.push(s)
  })

  const enemyPawns: string[] = []
  forEachPiece(board, (p, f, r) => {
    if (p.type !== 'p' || p.color === color) return
    enemyPawns.push(sq(f, r))
  })

  const filesWith = Object.keys(pawnsByFile).sort()

  const doubledFiles = filesWith.filter(f => pawnsByFile[f].length >= 2)

  const isolatedSquares: string[] = []
  for (const f of filesWith) {
    const idx = FILES.indexOf(f)
    const left = idx > 0 ? FILES[idx - 1] : ''
    const right = idx < 7 ? FILES[idx + 1] : ''
    const hasNeighbor = (left && pawnsByFile[left]) || (right && pawnsByFile[right])
    if (!hasNeighbor) isolatedSquares.push(...pawnsByFile[f])
  }

  const passedSquares: string[] = []
  for (const s of ownPawns) {
    const file = s[0]
    const rank = parseInt(s[1])
    const idx = FILES.indexOf(file)
    const checkFiles = new Set([file, idx > 0 ? FILES[idx - 1] : '', idx < 7 ? FILES[idx + 1] : ''])
    checkFiles.delete('')
    const blocked = enemyPawns.some(es => {
      if (!checkFiles.has(es[0])) return false
      const er = parseInt(es[1])
      return color === 'w' ? er > rank : er < rank
    })
    if (!blocked) passedSquares.push(s)
  }

  let islands = 0
  let inIsland = false
  for (const f of FILES) {
    if (pawnsByFile[f]) {
      if (!inIsland) { islands++; inIsland = true }
    } else {
      inIsland = false
    }
  }

  return { doubledFiles, isolatedSquares, passedSquares, islands }
}

// ─── Development ───────────────────────────────────────────
function computeDevelopment(board: Board, color: 'w' | 'b'): DevelopmentSide {
  // Minor piece starting squares
  const startKnights = color === 'w' ? ['b1', 'g1'] : ['b8', 'g8']
  const startBishops = color === 'w' ? ['c1', 'f1'] : ['c8', 'f8']
  const startQueen = color === 'w' ? 'd1' : 'd8'
  const startKing = color === 'w' ? 'e1' : 'e8'

  let minorsOnHome = 0
  let queenOnHome = false
  let kingSquare = ''
  forEachPiece(board, (p, f, r) => {
    if (p.color !== color) return
    const s = sq(f, r)
    if (p.type === 'n' && startKnights.includes(s)) minorsOnHome++
    if (p.type === 'b' && startBishops.includes(s)) minorsOnHome++
    if (p.type === 'q' && s === startQueen) queenOnHome = true
    if (p.type === 'k') kingSquare = s
  })

  const minorsDeveloped = 4 - minorsOnHome
  const castled = detectCastled(kingSquare, color) !== 'none'
  const queenMovedEarly = !queenOnHome && minorsDeveloped < 2

  return { minorsDeveloped, castled, queenMovedEarly }
}

// ─── Files ─────────────────────────────────────────────────
function computeFiles(board: Board): { open: string[]; halfOpenFor: { white: string[]; black: string[] } } {
  const open: string[] = []
  const halfOpenForWhite: string[] = []
  const halfOpenForBlack: string[] = []
  for (let f = 0; f < 8; f++) {
    let whitePawn = false
    let blackPawn = false
    for (let r = 0; r < 8; r++) {
      const c = board[r][f]
      if (!c || c.type !== 'p') continue
      if (c.color === 'w') whitePawn = true
      else blackPawn = true
    }
    if (!whitePawn && !blackPawn) open.push(FILES[f])
    else if (!whitePawn && blackPawn) halfOpenForWhite.push(FILES[f])
    else if (whitePawn && !blackPawn) halfOpenForBlack.push(FILES[f])
  }
  return { open, halfOpenFor: { white: halfOpenForWhite, black: halfOpenForBlack } }
}

// ─── Forks ─────────────────────────────────────────────────
function detectForks(chess: Chess, board: Board): Fork[] {
  const forks: Fork[] = []
  forEachPiece(board, (p, f, r) => {
    const attackerSq = sq(f, r)
    const attackerVal = PIECE_VALUE[p.type]
    const enemy: 'w' | 'b' = p.color === 'w' ? 'b' : 'w'
    const targets: { square: string; piece: string }[] = []

    forEachPiece(board, (tp, tf, tr) => {
      if (tp.color !== enemy) return
      const targetSq = sq(tf, tr)
      const attackers = chess.attackers(targetSq as any, p.color)
      if (!attackers.includes(attackerSq as any)) return
      // A piece "forks" when it attacks multiple targets worth trading for it —
      // either the enemy king, or pieces whose value >= attacker's value.
      if (tp.type === 'k' || PIECE_VALUE[tp.type] >= attackerVal) {
        targets.push({ square: targetSq, piece: tp.type })
      }
    })

    if (targets.length >= 2) {
      forks.push({ attackerSquare: attackerSq, attackerPiece: p.type, attackerColor: p.color, targets })
    }
  })
  return forks
}

// ─── Pins ──────────────────────────────────────────────────
const BISHOP_RAYS: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const ROOK_RAYS: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]]

function raysForPiece(type: string): [number, number][] | null {
  if (type === 'b') return BISHOP_RAYS
  if (type === 'r') return ROOK_RAYS
  if (type === 'q') return [...BISHOP_RAYS, ...ROOK_RAYS]
  return null
}

function detectPins(board: Board): Pin[] {
  const pins: Pin[] = []
  forEachPiece(board, (pinner, f, r) => {
    const rays = raysForPiece(pinner.type)
    if (!rays) return
    const pinnerSq = sq(f, r)
    for (const [df, dr] of rays) {
      let firstEnemy: { file: number; rank: number; piece: { type: string; color: 'w' | 'b' } } | null = null
      for (let step = 1; step < 8; step++) {
        const nf = f + df * step
        const nr = r + dr * step
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break
        const cell = board[nr][nf]
        if (!cell) continue
        if (cell.color === pinner.color) break
        if (!firstEnemy) {
          firstEnemy = { file: nf, rank: nr, piece: cell }
          continue
        }
        // Second enemy piece on the same ray: it's a pin if behind is more valuable.
        const pinnedVal = PIECE_VALUE[firstEnemy.piece.type]
        const behindVal = PIECE_VALUE[cell.type]
        if (cell.type === 'k' || behindVal > pinnedVal) {
          pins.push({
            pinnedSquare: sq(firstEnemy.file, firstEnemy.rank),
            pinnedPiece: firstEnemy.piece.type,
            pinnedColor: firstEnemy.piece.color,
            pinnerSquare: pinnerSq,
            pinnerPiece: pinner.type,
            behindSquare: sq(nf, nr),
            behindPiece: cell.type,
          })
        }
        break
      }
    }
  })
  return pins
}

// ─── Entry point ───────────────────────────────────────────
export function analyzePosition(fen: string): PositionAnalysis {
  const chess = new Chess(fen)
  const board = chess.board() as unknown as Board

  const material = countMaterial(board)
  const whiteKing = findKing(board, 'w')
  const blackKing = findKing(board, 'b')

  return {
    kingSafety: {
      white: computeKingSafety(chess, board, whiteKing, 'w'),
      black: computeKingSafety(chess, board, blackKing, 'b'),
    },
    pawnStructure: {
      white: computePawnStructure(board, 'w'),
      black: computePawnStructure(board, 'b'),
    },
    development: {
      white: computeDevelopment(board, 'w'),
      black: computeDevelopment(board, 'b'),
    },
    material,
    openFiles: computeFiles(board).open,
    halfOpenFilesFor: computeFiles(board).halfOpenFor,
    forks: detectForks(chess, board),
    pins: detectPins(board),
  }
}
