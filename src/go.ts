export type Color = 'black' | 'white'
export type Stone = Color | null

export interface Captures {
  black: number
  white: number
}

export interface Move {
  color: Color
  point: number | null
  captured: number[]
}

interface Snapshot {
  board: Stone[]
  toPlay: Color
  ko: number | null
  captures: Captures
  consecutivePasses: number
  status: 'playing' | 'finished'
}

export interface GameState extends Snapshot {
  size: number
  moves: Move[]
  history: Snapshot[]
}

export type MoveResult =
  | { ok: true; game: GameState }
  | { ok: false; game: GameState; reason: 'occupied' | 'suicide' | 'ko' | 'finished' | 'out-of-bounds' }

function opposite(color: Color): Color {
  return color === 'black' ? 'white' : 'black'
}

export function createGame(size: number): GameState {
  if (!Number.isInteger(size) || size < 2) throw new Error('Board size must be an integer of at least 2.')
  return {
    size,
    board: Array<Stone>(size * size).fill(null),
    toPlay: 'black',
    ko: null,
    captures: { black: 0, white: 0 },
    consecutivePasses: 0,
    status: 'playing',
    moves: [],
    history: [],
  }
}

export function neighbors(point: number, size: number): number[] {
  const row = Math.floor(point / size)
  const column = point % size
  const result: number[] = []
  if (row > 0) result.push(point - size)
  if (column < size - 1) result.push(point + 1)
  if (row < size - 1) result.push(point + size)
  if (column > 0) result.push(point - 1)
  return result
}

function groupAt(board: readonly Stone[], size: number, start: number): { stones: number[]; liberties: Set<number> } {
  const color = board[start]
  if (color === null) return { stones: [], liberties: new Set() }

  const stones: number[] = []
  const liberties = new Set<number>()
  const seen = new Set<number>([start])
  const queue = [start]

  while (queue.length > 0) {
    const point = queue.pop()!
    stones.push(point)
    for (const neighbor of neighbors(point, size)) {
      if (board[neighbor] === null) liberties.add(neighbor)
      else if (board[neighbor] === color && !seen.has(neighbor)) {
        seen.add(neighbor)
        queue.push(neighbor)
      }
    }
  }

  return { stones, liberties }
}

function snapshot(game: GameState): Snapshot {
  return {
    board: [...game.board],
    toPlay: game.toPlay,
    ko: game.ko,
    captures: { ...game.captures },
    consecutivePasses: game.consecutivePasses,
    status: game.status,
  }
}

export function playMove(game: GameState, point: number): MoveResult {
  if (game.status !== 'playing') return { ok: false, game, reason: 'finished' }
  if (!Number.isInteger(point) || point < 0 || point >= game.board.length) return { ok: false, game, reason: 'out-of-bounds' }
  if (game.board[point] !== null) return { ok: false, game, reason: 'occupied' }
  if (game.ko === point) return { ok: false, game, reason: 'ko' }

  const board = [...game.board]
  const color = game.toPlay
  const opponent = opposite(color)
  board[point] = color
  const captured: number[] = []

  for (const neighbor of neighbors(point, game.size)) {
    if (board[neighbor] !== opponent) continue
    const group = groupAt(board, game.size, neighbor)
    if (group.liberties.size === 0) {
      for (const stone of group.stones) {
        board[stone] = null
        captured.push(stone)
      }
    }
  }

  const ownGroup = groupAt(board, game.size, point)
  if (ownGroup.liberties.size === 0) return { ok: false, game, reason: 'suicide' }

  const captures = { ...game.captures }
  captures[color] += captured.length
  const ko = captured.length === 1 && ownGroup.stones.length === 1 && ownGroup.liberties.size === 1
    ? captured[0]
    : null

  return {
    ok: true,
    game: {
      ...game,
      board,
      toPlay: opponent,
      ko,
      captures,
      consecutivePasses: 0,
      moves: [...game.moves, { color, point, captured }],
      history: [...game.history, snapshot(game)],
    },
  }
}

export function passTurn(game: GameState): GameState {
  if (game.status !== 'playing') return game
  const consecutivePasses = game.consecutivePasses + 1
  return {
    ...game,
    toPlay: opposite(game.toPlay),
    ko: null,
    consecutivePasses,
    status: consecutivePasses >= 2 ? 'finished' : 'playing',
    moves: [...game.moves, { color: game.toPlay, point: null, captured: [] }],
    history: [...game.history, snapshot(game)],
  }
}

export function undoMove(game: GameState): GameState {
  const previous = game.history.at(-1)
  if (!previous) return game
  return {
    ...game,
    board: [...previous.board],
    toPlay: previous.toPlay,
    ko: previous.ko,
    captures: { ...previous.captures },
    consecutivePasses: previous.consecutivePasses,
    status: previous.status,
    moves: game.moves.slice(0, -1),
    history: game.history.slice(0, -1),
  }
}

export interface ScoreResult {
  black: number
  white: number
  winner: Color | 'tie'
  margin: number
}

export function scorePosition(game: GameState, komi = 7.5): ScoreResult {
  let black = game.board.filter((stone) => stone === 'black').length
  let white = game.board.filter((stone) => stone === 'white').length + komi
  const visited = new Set<number>()

  for (let start = 0; start < game.board.length; start += 1) {
    if (game.board[start] !== null || visited.has(start)) continue
    const region: number[] = []
    const bordering = new Set<Color>()
    const queue = [start]
    visited.add(start)

    while (queue.length > 0) {
      const point = queue.pop()!
      region.push(point)
      for (const neighbor of neighbors(point, game.size)) {
        const stone = game.board[neighbor]
        if (stone === null && !visited.has(neighbor)) {
          visited.add(neighbor)
          queue.push(neighbor)
        } else if (stone !== null) {
          bordering.add(stone)
        }
      }
    }

    if (bordering.size === 1) {
      if (bordering.has('black')) black += region.length
      else white += region.length
    }
  }

  const margin = Math.abs(black - white)
  return { black, white, winner: black === white ? 'tie' : black > white ? 'black' : 'white', margin }
}

export function toSgf(game: GameState, komi = 7.5): string {
  const properties = `GM[1]FF[4]CA[UTF-8]SZ[${game.size}]KM[${komi}]RU[Chinese]`
  const moves = game.moves.map((move) => {
    const color = move.color === 'black' ? 'B' : 'W'
    if (move.point === null) return `;${color}[]`
    const row = Math.floor(move.point / game.size)
    const column = move.point % game.size
    const coordinate = String.fromCharCode(97 + column) + String.fromCharCode(97 + row)
    return `;${color}[${coordinate}]`
  }).join('')
  return `(;${properties}${moves})`
}
