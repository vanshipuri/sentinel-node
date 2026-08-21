import { render, screen } from '@testing-library/react'
import Home from '@/app/page'

describe('Home', () => {
  it('renders the dashboard with recent alerts and ingest button', () => {
    render(<Home />)
    expect(screen.getByText(/Recent Alerts/i)).toBeInTheDocument()
    expect(screen.getByText(/Analyze Transaction/i)).toBeInTheDocument()
  })
})
