import { useEffect, useState } from 'react'
import Home from './pages/Home'
import Tracker from './pages/Tracker'

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

export function Logo() {
  return (
    <img className="logo" src="/brand/logo.svg" alt="Jathr جذر" />
  )
}

export default function App() {
  const path = useHash().replace(/^#/, '')
  return path.startsWith('/track/') ? <Tracker ticket={path.slice('/track/'.length)} /> : <Home />
}
