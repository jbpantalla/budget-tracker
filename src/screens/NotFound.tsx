import { Link } from 'react-router'

export function NotFound({ what = 'page' }: { what?: string }) {
  return (
    <div className="empty">
      <h1>This {what} does not exist</h1>
      <p>It may have been deleted, or the link is wrong.</p>
      <Link to="/">Go to Home</Link>
    </div>
  )
}
