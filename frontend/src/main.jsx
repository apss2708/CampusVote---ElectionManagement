import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'
import './styles/primitives.css'
import './styles/shell.css'
import './styles/voter.css'
import './styles/demo.css'
import './styles/observer.css'

// GitHub Pages doesn't support SPA deep-links without special rewrites.
// Use hash routing in Pages builds; keep BrowserRouter for local/dev or real servers.
const useHashRouter = import.meta.env.VITE_ROUTER_MODE === 'hash'

// Opt in to React Router v7 behavior early to silence future-flag warnings
// and avoid a breaking upgrade later.
const routerProps = {
  future: {
    v7_startTransition: true,
    v7_relativeSplatPath: true,
  },
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {useHashRouter ? (
      <HashRouter {...routerProps}>
        <App />
      </HashRouter>
    ) : (
      <BrowserRouter {...routerProps}>
        <App />
      </BrowserRouter>
    )}
  </React.StrictMode>
)
