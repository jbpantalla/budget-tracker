import { useEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useData } from '../data/data.ts'
import { useBack } from '../lib/back.ts'

export function Layout() {
  const { notice, setNotice } = useData()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useBack(pathname !== '/', () => {
    // The router numbers the pages it opened. Without an earlier one, back means Home.
    if (window.history.state?.idx > 0) void navigate(-1)
    else void navigate('/', { replace: true })
  })

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">Budget Tracker</span>
        <nav className="tabs" aria-label="Main">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/outlook">Outlook</NavLink>
          <NavLink to="/plans">Plans</NavLink>
          <NavLink to="/history">History</NavLink>
          <NavLink to="/monthly">Monthly</NavLink>
        </nav>
        <NavLink to="/settings" className="settings-link">
          Settings
        </NavLink>
      </header>
      <main className="page">
        <div role="status">
          {notice && (
            <div className="notice">
              <p>{notice}</p>
              <button type="button" className="quiet" onClick={() => setNotice(null)}>
                Dismiss
              </button>
            </div>
          )}
        </div>
        <Outlet />
      </main>
    </div>
  )
}
