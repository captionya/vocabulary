import { render } from 'preact'
import './tokens.css'
import './app.css'
import { App } from './App.jsx'
import { UpdateBanner } from './UpdateBanner.jsx'

render(
  <>
    <App />
    <UpdateBanner />
  </>,
  document.getElementById('app')
)
