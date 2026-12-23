/**
 * The open line to the server while you look at a trip (ADR-0011).
 *
 * The browser's own `EventSource` calls back by itself after a short break. We add
 * what it does not do: one line for a trip however many parts of the screen want it,
 * hanging up when nobody looks, and trying again after a real "no".
 */

export interface Ears {
  /** Something is different. Ask for these again. */
  look: (what: string[]) => void
  /** You are no longer in this trip. */
  gone: () => void
}

export type OpenLine = (url: string) => EventSource

/** The server is restarting, or said no. The browser gives up then, so we ask again. */
const TRY_AGAIN_MS = 30_000
/** Going from one page of a trip to the next should not hang up. */
const NOBODY_LISTENS_MS = 3_000
/** A quick look at another tab should not hang up either. */
const HIDDEN_MS = 30_000
/** `EventSource.CLOSED`, which does not exist where there is no `EventSource`. */
const CLOSED = 2

interface Line {
  /** Someone on this page wants to hear. */
  hold: () => () => void
  close: () => void
  /** Whether everything that changes reaches us right now, as far as we can tell. */
  isOpen: () => boolean
}

export function makeLine(url: string, open: OpenLine, ears: Ears): Line {
  let source: EventSource | null = null
  let heard = false
  let holders = 0
  let over = false
  let again: ReturnType<typeof setTimeout> | undefined
  let hangUp: ReturnType<typeof setTimeout> | undefined

  const drop = () => {
    clearTimeout(again)
    source?.close()
    source = null
    heard = false
  }

  const call = () => {
    if (source || over || holders === 0 || document.visibilityState === 'hidden') return
    clearTimeout(again)
    const mine = open(url)
    source = mine
    mine.addEventListener('look', (event) => {
      heard = true
      ears.look((JSON.parse((event as MessageEvent<string>).data) as { what: string[] }).what)
    })
    mine.addEventListener('gone', () => {
      close()
      ears.gone()
    })
    mine.addEventListener('error', () => {
      heard = false
      if (mine.readyState !== CLOSED || source !== mine) return // it calls back by itself
      drop()
      again = setTimeout(call, TRY_AGAIN_MS)
    })
  }

  const dropAfter = (ms: number) => {
    clearTimeout(hangUp)
    hangUp = setTimeout(drop, ms)
  }
  const onVisible = () => {
    if (document.visibilityState === 'hidden') return dropAfter(HIDDEN_MS)
    clearTimeout(hangUp)
    call()
  }
  // The old line may be dead without knowing it, for example after a tunnel.
  const onOnline = () => {
    drop()
    call()
  }
  const close = () => {
    over = true
    clearTimeout(hangUp)
    drop()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)

  return {
    hold: () => {
      holders += 1
      clearTimeout(hangUp)
      call()
      let done = false
      return () => {
        if (done) return
        done = true
        holders -= 1
        if (holders === 0) dropAfter(NOBODY_LISTENS_MS)
      }
    },
    close,
    isOpen: () => heard,
  }
}
