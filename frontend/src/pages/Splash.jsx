import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import logo from '../assets/images/logo.jpg'

const SPLASH_MS = 3000

export default function Splash() {
  const navigate = useNavigate()
  const { user, ready } = useAuth()
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (!ready) return
    const leaveTimer = setTimeout(() => setLeaving(true), SPLASH_MS - 300)
    const goTimer = setTimeout(() => {
      navigate(user ? '/dashboard' : '/branches', { replace: true })
    }, SPLASH_MS)
    return () => {
      clearTimeout(leaveTimer)
      clearTimeout(goTimer)
    }
  }, [ready, user, navigate])

  return (
    <div
      className={`flex h-screen flex-col items-center justify-center bg-white transition-all duration-300 ease-in ${
        leaving ? '-translate-y-full opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      <img src={logo} alt="Al Qiyamah Gold" className="w-56 animate-[pulse_2s_ease-in-out_infinite] sm:w-64" />
      <div className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-pink-100">
        <div className="h-full w-full origin-left animate-[splashbar_3s_linear_forwards] bg-brand-magenta" />
      </div>
      <style>{`
        @keyframes splashbar {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
      `}</style>
    </div>
  )
}
