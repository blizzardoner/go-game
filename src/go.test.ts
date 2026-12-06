import { describe, expect, it } from 'vitest'

import { createGame, passTurn, playMove, scorePosition, toSgf, undoMove } from './go'

describe('capture', () => {
  it('removes a group when its final liberty is filled', () => {
    let game = createGame(5)
    const moves = [6, 5, 20, 1, 21, 7, 22, 11]
    for (const point of moves) {
      const result = playMove(game, point)
      expect(result.ok).toBe(true)
      game = result.game
    }

    expect(game.board[6]).toBeNull()
    expect(game.captures.white).toBe(1)
    expect(game.toPlay).toBe('black')
  })
})

describe('suicide', () => {
  it('rejects a move with no liberties that captures nothing', () => {
    let game = createGame(5)
    for (const point of [20, 5, 21, 1, 22, 7, 23, 11]) {
      const result = playMove(game, point)
      expect(result.ok).toBe(true)
      game = result.game
    }

    const result = playMove(game, 6)
    expect(result).toEqual({ ok: false, game, reason: 'suicide' })
    expect(game.toPlay).toBe('black')
  })
})

describe('ko', () => {
  it('forbids the immediate recapture of a single-stone ko', () => {
    const initial = createGame(5)
    initial.board[1] = 'black'
    initial.board[5] = 'black'
    initial.board[11] = 'black'
    initial.board[2] = 'white'
    initial.board[6] = 'white'
    initial.board[8] = 'white'
    initial.board[12] = 'white'

    const capture = playMove(initial, 7)
    expect(capture.ok).toBe(true)
    if (!capture.ok) return
    expect(capture.game.board[6]).toBeNull()

    const recapture = playMove(capture.game, 6)
    expect(recapture).toEqual({ ok: false, game: capture.game, reason: 'ko' })
  })
})

describe('pass and undo', () => {
  it('ends after two passes and undo restores the prior turn', () => {
    const start = createGame(9)
    const afterBlackPass = passTurn(start)
    expect(afterBlackPass.toPlay).toBe('white')
    expect(afterBlackPass.consecutivePasses).toBe(1)

    const finished = passTurn(afterBlackPass)
    expect(finished.status).toBe('finished')

    const restored = undoMove(finished)
    expect(restored.status).toBe('playing')
    expect(restored.toPlay).toBe('white')
    expect(restored.consecutivePasses).toBe(1)
  })
})

describe('Chinese area scoring', () => {
  it('counts stones, enclosed territory, and komi', () => {
    const game = createGame(5)
    for (const point of [1, 5, 7, 11]) game.board[point] = 'black'
    game.board[0] = 'white'
    game.board[24] = 'white'

    expect(scorePosition(game, 0)).toEqual({ black: 5, white: 2, winner: 'black', margin: 3 })
    expect(scorePosition(game, 7.5)).toEqual({ black: 5, white: 9.5, winner: 'white', margin: 4.5 })
  })
})

describe('SGF export', () => {
  it('serializes board size, komi, moves, and passes', () => {
    let game = createGame(9)
    const first = playMove(game, 0)
    expect(first.ok).toBe(true)
    if (!first.ok) return
    game = passTurn(first.game)

    expect(toSgf(game, 7.5)).toBe('(;GM[1]FF[4]CA[UTF-8]SZ[9]KM[7.5]RU[Chinese];B[aa];W[])')
  })
})
