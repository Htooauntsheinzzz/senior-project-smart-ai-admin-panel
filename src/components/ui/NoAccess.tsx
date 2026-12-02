import { Link } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'

// Spec 47, section 4: shown on a page the signed-in user's role cannot open.
export default function NoAccess() {
  return <main className="min-w-0 px-4 pt-6 pb-4 sm:px-7">
    <div role="alert" className="mx-auto mt-10 max-w-lg rounded-2xl border border-[#e5e8f0] bg-white p-8 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#f7f8fc] text-[#68728a]"><ShieldOff size={22} aria-hidden="true" /></span>
      <h1 className="mt-4 font-display text-lg font-bold text-[#17213c]">You do not have access to this page</h1>
      <p className="mt-2 text-sm leading-6 text-[#68728a]">Your role does not include the permission for this page. Ask a Super Admin or an Admin if you need it.</p>
      <Link to="/admin/dashboard" className="mt-5 inline-flex rounded-xl bg-[#273238] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1a2329] focus-visible:outline-2 focus-visible:outline-offset-2">Go to Dashboard</Link>
    </div>
  </main>
}
