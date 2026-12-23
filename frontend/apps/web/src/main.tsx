import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.tsx'
import { startSignInFromEnv } from './sync/signInServer'
import { startTripDataFromEnv } from './sync/tripDataServer'
import { startTripsFromEnv } from './sync/tripsServer'

startSignInFromEnv()
startTripsFromEnv()
startTripDataFromEnv()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
