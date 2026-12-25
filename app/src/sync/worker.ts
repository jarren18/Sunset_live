// Web Worker entry: runs the sync engine off the page's main thread.
import { syncEngine, type Port } from './engine'

syncEngine(self as unknown as Port)
