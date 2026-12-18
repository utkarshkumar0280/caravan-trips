import { useEffect, useState } from 'react'
import { ChatPanel } from './components/ChatPanel'
import { ConfirmDialog, SavedToast } from './components/Overlays'
import { Overview } from './components/Overview'
import { ScreenGuide } from './components/ScreenGuide'
import { Sidebar, TopBar } from './components/Shell'
import { isScreen, type ScreenId } from './screens'

/*
  The whole prototype is one layout: sidebar | page | chat panel.
  Which screen you are on decides what each part shows.
*/

const readHash = (): ScreenId => {
  const id = window.location.hash.replace('#/', '')
  return isScreen(id) ? id : 'w01'
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>(readHash)

  // Keep the screen and the address bar in step, so Back and Forward work.
  useEffect(() => {
    const onHash = () => setScreen(readHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (id: ScreenId) => {
    window.location.hash = '/' + id
  }

  // Keyboard: Ctrl K (or Cmd K) opens the chat, Escape steps back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        go('w02')
      }
      if (e.key === 'Escape') {
        if (screen === 'w05') go('w04')
        else if (screen === 'w08') go('w02')
        else if (screen !== 'w01') go('w01')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen])

  const chatOpen = screen !== 'w01'
  const offline = screen === 'w09'
  const dinnerAdded = screen === 'w06'

  return (
    <div className="app">
      <Sidebar offline={offline} />
      <main className="page">
        <TopBar chatOpen={chatOpen} offline={offline} onAsk={() => go('w02')} />
        <Overview dinnerAdded={dinnerAdded} onAskBookings={() => go('w07')} />
        {dinnerAdded && <SavedToast onUndo={() => go('w04')} />}
      </main>
      {chatOpen && <ChatPanel screen={screen} go={go} />}
      {screen === 'w05' && <ConfirmDialog onConfirm={() => go('w06')} onCancel={() => go('w04')} />}
      <ScreenGuide screen={screen} go={go} />
    </div>
  )
}
