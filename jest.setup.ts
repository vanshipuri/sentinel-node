import '@testing-library/jest-dom'

// jsdom has no fetch; dashboard client components fetch in useEffect.
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } }),
  })
) as jest.Mock

// Mock the Next.js app router for components using useRouter/usePathname.
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    refresh: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  notFound: jest.fn(),
}))
