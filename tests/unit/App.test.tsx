import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'

describe('App', () => {
    it('renders welcome message', () => {
        render(<App />)
        expect(screen.getByText('Wellcome!')).toBeInTheDocument()
    })
})
