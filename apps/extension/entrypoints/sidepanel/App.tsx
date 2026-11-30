import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/config';

type Health = 'checking' | 'connected' | 'offline';

export default function App() {
  const [health, setHealth] = useState<Health>('checking');

  useEffect(() => {
    fetch(`${API_URL}/api/health`)
      .then((res) => setHealth(res.ok ? 'connected' : 'offline'))
      .catch(() => setHealth('offline'));
  }, []);

  return (
    <main className="popup" style={{ width: 'auto' }}>
      <h1>GoalGist</h1>
      <p className="muted">API: {health}</p>
      {/* Phase 3: goal brief, next steps and grounded chat go here. */}
      <p>Your goal brief and chat will appear here.</p>
    </main>
  );
}
