import { isStandalone, requestPersistence } from './install'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('isStandalone', () => {
  it('is false in a plain browser', () => {
    expect(isStandalone()).toBe(false)
  })
  it('true when iOS navigator.standalone', () => {
    vi.stubGlobal('navigator', { ...navigator, standalone: true })
    expect(isStandalone()).toBe(true)
  })
  it('true when display-mode standalone matches', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(isStandalone()).toBe(true)
  })
})

describe('requestPersistence', () => {
  it('false and no throw when the API is missing', async () => {
    expect(await requestPersistence()).toBe(false)
  })
  it('returns the granted flag', async () => {
    vi.stubGlobal('navigator', { storage: { persist: async () => true } })
    expect(await requestPersistence()).toBe(true)
  })
  it('false when persist rejects', async () => {
    vi.stubGlobal('navigator', { storage: { persist: async () => Promise.reject(new Error('no')) } })
    expect(await requestPersistence()).toBe(false)
  })
})
