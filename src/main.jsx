import { render } from 'preact'
import './tokens.css'
import './app.css'
import { App } from './App.jsx'
import { StorageGate } from './StorageGate.jsx'
import { UpdateBanner } from './UpdateBanner.jsx'

render(
  <>
    <StorageGate>
      <App />
    </StorageGate>
    <UpdateBanner />
  </>,
  document.getElementById('app')
)
