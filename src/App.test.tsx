import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Go app', () => {
  it('renders a 9x9 board and alternates after a legal move', () => {
    render(<App initialSize={9} />)

    const intersections = screen.getAllByRole('button', { name: /^Play at/ })
    expect(intersections).toHaveLength(81)

    fireEvent.click(screen.getByRole('button', { name: 'Play at E5' }))
    expect(screen.getByLabelText('Black stone at E5')).toBeInTheDocument()
    expect(screen.getByText('White to play')).toBeInTheDocument()
  })

  it('shows KataGo win rate, score lead, and ownership analysis', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        point: 40,
        gtp: 'E5',
        visits: 300,
        winrate: 0.58,
        scoreLead: 1.4,
        currentPlayer: 'B',
        ownership: Array(81).fill(0).map((_, index) => index < 40 ? 0.7 : -0.6),
      }),
    }))
    render(<App initialSize={9} />)

    fireEvent.click(screen.getByRole('button', { name: 'Position' }))

    expect(await screen.findByText('Black win rate 58.0%')).toBeInTheDocument()
    expect(screen.getByText('Black +1.4')).toBeInTheDocument()
    expect(screen.getByText('Best move E5')).toBeInTheDocument()
  })
})
