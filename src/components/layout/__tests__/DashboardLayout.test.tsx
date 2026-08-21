import { render, screen } from '@testing-library/react'
import { DashboardLayout } from '../DashboardLayout'

// Mock Header to isolate Layout test
jest.mock('../Header', () => ({
  Header: () => <div data-testid="header" />
}))

describe('DashboardLayout', () => {
  it('renders children and layout components', () => {
    render(
      <DashboardLayout>
        <div data-testid="child">Content</div>
      </DashboardLayout>
    )
    expect(screen.getByTestId('header')).toBeInTheDocument()
    expect(screen.getByTestId('child')).toBeInTheDocument()
  })
})
