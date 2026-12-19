import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { vi } from 'vitest'

// jsdom не умеет прокручивать окно (пишет «Not implemented» в консоль); экраны вызывают scrollTo при смене шага
;(globalThis as { scrollTo?: unknown }).scrollTo = vi.fn()
