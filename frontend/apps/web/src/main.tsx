import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.tsx'
import { startSignInFromEnv } from './sync/signInServer'
import { startSyncFromEnv } from './sync/startSync'
import { startTripsFromEnv } from './sync/tripsServer'

startSignInFromEnv()
startTripsFromEnv()
startSyncFromEnv()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
