import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.tsx'
import { startAskFromEnv } from './sync/askServer'
import { startAssistantsFromEnv } from './sync/assistantsServer'
import { startSignInFromEnv } from './sync/signInServer'
import { startLiveFromEnv } from './sync/liveServer'
import { startTripDataFromEnv } from './sync/tripDataServer'
import { startTripsFromEnv } from './sync/tripsServer'

startSignInFromEnv()
startTripsFromEnv()
startTripDataFromEnv()
startLiveFromEnv()
startAskFromEnv()
startAssistantsFromEnv()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
