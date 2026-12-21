import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Register right away instead of waiting for the load event: the third-party
  // live player embedded on the page can keep the load event pending, which
  // would silently block "add to home screen" from ever becoming available.
  navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('PWA service worker registration failed:', error))
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
