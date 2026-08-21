import { render, screen } from '@testing-library/react'
import CaseDetailsPage from '../page'

describe('CaseDetailsPage', () => {
  it('renders case details for the seeded demo case', async () => {
    // F-9204 (Sarah Jenkins) is pre-seeded in the mock DB
    const Page = await CaseDetailsPage({ params: Promise.resolve({ id: 'F-9204' }) })
    render(Page)

    expect(screen.getAllByText(/F-9204/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Sarah Jenkins/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Audit Trail/i)).toBeInTheDocument()
  })
})
