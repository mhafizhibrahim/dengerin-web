import { Outlet } from 'react-router-dom'
import Footer from './Footer'
import Navbar from './Navbar'
import ScrollToTop from './ScrollToTop'

export default function Layout() {
  return (
    <div className="min-h-screen bg-canvas">
      <div
        aria-hidden="true"
        className="grain-overlay pointer-events-none fixed inset-0 z-[90] opacity-[0.025]"
      />
      <ScrollToTop />
      <Navbar />
      <main className="pt-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
