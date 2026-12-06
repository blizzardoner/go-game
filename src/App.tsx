import { useEffect, useMemo, useState } from 'react'

import { createGame, passTurn, playMove, scorePosition, toSgf, undoMove, type Color, type GameState } from './go'
import './styles.css'

interface AppProps {
  initialSize?: 9 | 13 | 19
}

type GameMode = 'local' | 'ai'
type AiLevel = 'club' | 'strong' | 'master'

interface AnalysisResult {
  point: number | null
  gtp: string
  visits: number
  winrate: number
  scoreLead: number
  currentPlayer: 'B' | 'W'
  ownership: number[]
}

const BOARD_UNITS = 1000
const MARGIN = 64
const COLUMNS = 'ABCDEFGHJKLMNOPQRST'

function pointLabel(point: number, size: number): string {
  const row = Math.floor(point / size)
  const column = point % size
  return `${COLUMNS[column]}${size - row}`
}

function starPoints(size: number): Array<[number, number]> {
  if (size === 9) return [[2, 2], [2, 6], [4, 4], [6, 2], [6, 6]]
  const guide = size === 13 ? [3, 6, 9] : [3, 9, 15]
  return guide.flatMap((row) => guide.map((column) => [row, column] as [number, number]))
}

function Stone({ color, x, y, radius, label }: { color: Color; x: number; y: number; radius: number; label: string }) {
  return (
    <g role="img" aria-label={`${color === 'black' ? 'Black' : 'White'} stone at ${label}`} pointerEvents="none">
      <circle cx={x + radius * .12} cy={y + radius * .18} r={radius * 1.01} fill="rgba(32,18,6,.28)" filter="url(#stone-shadow)" />
      <circle cx={x} cy={y} r={radius} fill={`url(#${color}-stone)`} stroke={color === 'black' ? '#091018' : '#c9c5ba'} strokeWidth={radius * .055} />
      <ellipse cx={x - radius * .28} cy={y - radius * .33} rx={radius * .34} ry={radius * .19} fill={color === 'black' ? 'rgba(255,255,255,.20)' : 'rgba(255,255,255,.72)'} transform={`rotate(-28 ${x} ${y})`} />
    </g>
  )
}

function GoBoard({ game, onPlay, disabled, analysis }: { game: GameState; onPlay: (point: number) => void; disabled: boolean; analysis: AnalysisResult | null }) {
  const step = (BOARD_UNITS - MARGIN * 2) / (game.size - 1)
  const radius = Math.min(step * .47, 28)
  const lastMove = game.moves.at(-1)?.point ?? null
  const stars = starPoints(game.size)

  return (
    <div className="board-frame">
      <div className="goban">
        <svg className="board-svg" viewBox={`0 0 ${BOARD_UNITS} ${BOARD_UNITS}`} role="grid" aria-label={`${game.size} by ${game.size} Go board`}>
          <defs>
            <radialGradient id="black-stone" cx="32%" cy="24%" r="72%">
              <stop offset="0" stopColor="#67717b" />
              <stop offset=".22" stopColor="#26303a" />
              <stop offset=".64" stopColor="#080b0f" />
              <stop offset="1" stopColor="#000" />
            </radialGradient>
            <radialGradient id="white-stone" cx="31%" cy="22%" r="76%">
              <stop offset="0" stopColor="#fff" />
              <stop offset=".44" stopColor="#f6f3e9" />
              <stop offset=".82" stopColor="#d7d1c3" />
              <stop offset="1" stopColor="#aaa397" />
            </radialGradient>
            <filter id="stone-shadow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>

          <g className="coordinates" aria-hidden="true">
            {Array.from({ length: game.size }, (_, index) => {
              const coordinate = MARGIN + index * step
              return (
                <g key={index}>
                  <text x={coordinate} y={BOARD_UNITS - 18} textAnchor="middle">{COLUMNS[index]}</text>
                  <text x={22} y={coordinate + 6} textAnchor="middle">{game.size - index}</text>
                </g>
              )
            })}
          </g>

          <g className="grid-lines" aria-hidden="true">
            {Array.from({ length: game.size }, (_, index) => {
              const coordinate = MARGIN + index * step
              return (
                <g key={index}>
                  <line x1={MARGIN} y1={coordinate} x2={BOARD_UNITS - MARGIN} y2={coordinate} />
                  <line x1={coordinate} y1={MARGIN} x2={coordinate} y2={BOARD_UNITS - MARGIN} />
                </g>
              )
            })}
          </g>

          <g className="star-points" aria-hidden="true">
            {stars.map(([row, column]) => (
              <circle key={`${row}-${column}`} cx={MARGIN + column * step} cy={MARGIN + row * step} r={Math.max(6, step * .085)} />
            ))}
          </g>

          {analysis?.ownership.length === game.board.length && (
            <g className="ownership-map" aria-hidden="true">
              {analysis.ownership.map((value, point) => {
                if (Math.abs(value) < .12) return null
                const row = Math.floor(point / game.size)
                const column = point % game.size
                return (
                  <circle
                    key={point}
                    className={value > 0 ? 'black' : 'white'}
                    cx={MARGIN + column * step}
                    cy={MARGIN + row * step}
                    r={Math.max(7, step * .3)}
                    opacity={Math.min(.58, .13 + Math.abs(value) * .46)}
                  />
                )
              })}
            </g>
          )}

          {analysis?.point !== null && analysis?.point !== undefined && game.board[analysis.point] === null && (
            <circle
              className="best-move"
              cx={MARGIN + (analysis.point % game.size) * step}
              cy={MARGIN + Math.floor(analysis.point / game.size) * step}
              r={radius * .64}
              pointerEvents="none"
            />
          )}

          {game.board.map((stone, point) => {
            const row = Math.floor(point / game.size)
            const column = point % game.size
            const x = MARGIN + column * step
            const y = MARGIN + row * step
            const label = pointLabel(point, game.size)
            return (
              <g key={point}>
                {stone && <Stone color={stone} x={x} y={y} radius={radius} label={label} />}
                {lastMove === point && stone && <circle className={`last-move ${stone}`} cx={x} cy={y} r={radius * .18} pointerEvents="none" />}
                <circle
                  className="intersection-hit"
                  cx={x}
                  cy={y}
                  r={Math.max(radius, step * .48)}
                  role="button"
                  tabIndex={disabled || stone ? -1 : 0}
                  aria-label={stone ? `Occupied ${label}` : `Play at ${label}`}
                  onClick={() => !disabled && !stone && onPlay(point)}
                  onKeyDown={(event) => {
                    if ((event.key === 'Enter' || event.key === ' ') && !disabled && !stone) onPlay(point)
                  }}
                />
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

function PlayerCard({ color, active, captures, label }: { color: Color; active: boolean; captures: number; label: string }) {
  return (
    <div className={`player-card ${active ? 'active' : ''}`}>
      <span className={`mini-stone ${color}`} />
      <div><strong>{label}</strong><small>{captures} captured</small></div>
      {active && <i>THINKING</i>}
    </div>
  )
}

export default function App({ initialSize = 9 }: AppProps) {
  const [game, setGame] = useState(() => createGame(initialSize))
  const [mode, setMode] = useState<GameMode>('local')
  const [aiColor, setAiColor] = useState<Color>('white')
  const [aiLevel, setAiLevel] = useState<AiLevel>('strong')
  const [thinking, setThinking] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [setupSize, setSetupSize] = useState<9 | 13 | 19>(initialSize)
  const [setupMode, setSetupMode] = useState<GameMode>('local')
  const [message, setMessage] = useState('')
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)

  const localPlayer = aiColor === 'black' ? 'white' : 'black'
  const isAiTurn = mode === 'ai' && game.toPlay === aiColor
  const finalScore = game.status === 'finished' ? scorePosition(game, 7.5) : null
  const statusText = game.status === 'finished'
    ? finalScore?.winner === 'tie'
      ? 'Jigo · Draw'
      : `${finalScore?.winner === 'black' ? 'Black' : 'White'} wins by ${finalScore?.margin}`
    : thinking
      ? 'KataGo is thinking…'
      : `${game.toPlay === 'black' ? 'Black' : 'White'} to play`

  const movePayload = useMemo(
    () => game.moves.map((move) => ({ color: move.color, move: move.point === null ? 'pass' : pointLabel(move.point, game.size) })),
    [game.moves, game.size],
  )

  function play(point: number) {
    if (thinking || isAiTurn) return
    const result = playMove(game, point)
    if (!result.ok) {
      setMessage(result.reason === 'ko' ? 'Ko: immediate recapture is forbidden.' : result.reason === 'suicide' ? 'That move has no liberties.' : 'That point is unavailable.')
      window.setTimeout(() => setMessage(''), 1800)
      return
    }
    setAnalysis(null)
    setGame(result.game)
  }

  function newGame() {
    setAnalysis(null)
    setGame(createGame(setupSize))
    setMode(setupMode)
    setShowSetup(false)
    setMessage(setupMode === 'ai' ? `KataGo · ${aiLevel}` : 'Local two-player game')
    window.setTimeout(() => setMessage(''), 1800)
  }

  function undo() {
    let previous = undoMove(game)
    if (mode === 'ai' && previous.history.length > 0 && previous.toPlay === aiColor) previous = undoMove(previous)
    setAnalysis(null)
    setGame(previous)
  }

  async function analyzePosition() {
    if (analysis) {
      setAnalysis(null)
      return
    }
    setAnalysisLoading(true)
    try {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ size: game.size, komi: 7.5, level: aiLevel, moves: movePayload }),
      })
      if (!response.ok) throw new Error(`Analysis service returned ${response.status}`)
      setAnalysis(await response.json() as AnalysisResult)
    } catch {
      setMessage('KataGo analysis is unavailable')
      window.setTimeout(() => setMessage(''), 1800)
    } finally {
      setAnalysisLoading(false)
    }
  }

  function downloadSgf() {
    const url = URL.createObjectURL(new Blob([toSgf(game, 7.5)], { type: 'application/x-go-sgf' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `go-${game.size}x${game.size}-${new Date().toISOString().slice(0, 10)}.sgf`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  useEffect(() => {
    if (!isAiTurn || game.status !== 'playing') return
    const controller = new AbortController()
    setThinking(true)
    void fetch('/api/ai/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ size: game.size, komi: 7.5, level: aiLevel, moves: movePayload }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`AI service returned ${response.status}`)
        return response.json() as Promise<{ point: number | null }>
      })
      .then(({ point }) => {
        setGame((current) => {
          if (point === null) return passTurn(current)
          const result = playMove(current, point)
          return result.ok ? result.game : current
        })
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setMessage('KataGo service is offline')
      })
      .finally(() => setThinking(false))
    return () => controller.abort()
  }, [aiLevel, game.size, game.status, isAiTurn, movePayload])

  useEffect(() => {
    localStorage.setItem('go-current-game', JSON.stringify({ size: game.size, moves: movePayload, mode, aiColor, aiLevel }))
  }, [game.size, movePayload, mode, aiColor, aiLevel])

  useEffect(() => setAnalysis(null), [movePayload])

  return (
    <div className="page-shell">
      <header className="header">
        <div className="brand"><span>玄</span><div><small>THE QUIET GAME</small><h1>Go</h1></div></div>
        <button className="new-game" onClick={() => setShowSetup(true)}>New game</button>
      </header>

      <main className="game-shell">
        <section className="status-row" aria-label="Players">
          <PlayerCard color="black" active={game.status === 'playing' && game.toPlay === 'black'} captures={game.captures.black} label={mode === 'ai' && aiColor === 'black' ? 'KataGo' : 'Black'} />
          <div className="game-status"><strong>{statusText}</strong><span>{game.size}×{game.size} · Komi 7.5</span></div>
          <PlayerCard color="white" active={game.status === 'playing' && game.toPlay === 'white'} captures={game.captures.white} label={mode === 'ai' && aiColor === 'white' ? 'KataGo' : 'White'} />
        </section>

        <GoBoard game={game} onPlay={play} disabled={thinking || game.status !== 'playing'} analysis={analysis} />

        {analysis && (
          <section className="analysis-panel" aria-label="Position analysis">
            <div className="analysis-head">
              <div><small>POSITION</small><strong>{analysis.scoreLead >= 0 ? `Black +${analysis.scoreLead.toFixed(1)}` : `White +${Math.abs(analysis.scoreLead).toFixed(1)}`}</strong></div>
              <div className="analysis-best"><small>RECOMMENDATION</small><strong>Best move {analysis.gtp}</strong></div>
            </div>
            <div className="winrate-labels"><span>Black win rate {(analysis.winrate * 100).toFixed(1)}%</span><span>White {((1 - analysis.winrate) * 100).toFixed(1)}%</span></div>
            <div className="winrate-track"><span style={{ width: `${Math.max(2, Math.min(98, analysis.winrate * 100))}%` }} /></div>
            <p>KataGo · {analysis.visits} visits · darker overlays favor Black, lighter overlays favor White</p>
          </section>
        )}

        <section className="controls" aria-label="Game controls">
          <button onClick={undo} disabled={game.history.length === 0 || thinking}><span>↶</span><small>Undo</small></button>
          <button onClick={() => setGame((current) => passTurn(current))} disabled={thinking || game.status !== 'playing'}><span>○</span><small>Pass</small></button>
          <button onClick={downloadSgf} disabled={game.moves.length === 0}><span>↓</span><small>SGF</small></button>
          <button aria-label="Position" className={analysis ? 'active' : ''} onClick={() => void analyzePosition()} disabled={analysisLoading || thinking}><span>{analysisLoading ? '…' : '◐'}</span><small>Position</small></button>
          <button onClick={() => setShowSetup(true)}><span>⌘</span><small>Game</small></button>
        </section>
        {message && <div className="toast" role="status">{message}</div>}
      </main>

      {showSetup && (
        <div className="modal-backdrop" onMouseDown={() => setShowSetup(false)}>
          <section className="setup-sheet" role="dialog" aria-modal="true" aria-labelledby="setup-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="handle" />
            <small>NEW MATCH</small>
            <h2 id="setup-title">Choose your board</h2>

            <label>Board size</label>
            <div className="segmented">
              {([9, 13, 19] as const).map((size) => <button key={size} className={setupSize === size ? 'selected' : ''} onClick={() => setSetupSize(size)}>{size}×{size}</button>)}
            </div>

            <label>Opponent</label>
            <div className="mode-grid">
              <button className={setupMode === 'local' ? 'selected' : ''} onClick={() => setSetupMode('local')}><strong>Two players</strong><small>Share this board</small></button>
              <button className={setupMode === 'ai' ? 'selected' : ''} onClick={() => setSetupMode('ai')}><strong>KataGo AI</strong><small>High-level engine</small></button>
            </div>

            {setupMode === 'ai' && (
              <>
                <label>Strength</label>
                <div className="segmented">
                  {(['club', 'strong', 'master'] as const).map((level) => <button key={level} className={aiLevel === level ? 'selected' : ''} onClick={() => setAiLevel(level)}>{level[0].toUpperCase() + level.slice(1)}</button>)}
                </div>
                <label>Play as</label>
                <div className="segmented">
                  <button className={localPlayer === 'black' ? 'selected' : ''} onClick={() => setAiColor('white')}>Black</button>
                  <button className={localPlayer === 'white' ? 'selected' : ''} onClick={() => setAiColor('black')}>White</button>
                </div>
              </>
            )}

            <button className="start-button" onClick={newGame}>Start match</button>
          </section>
        </div>
      )}
    </div>
  )
}
