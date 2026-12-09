import { useEffect, useState } from 'react';
import AuditPage from './pages/AuditPage';
import SingPage from './pages/SingPage';

function useRoute(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();
  return (
    <div className="cabinet">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="marquee">
        <a href="#/" className="logo">
          Rigged ba ang Videoke?
        </a>
        <nav aria-label="Main">
          <a href="#/" aria-current={route === '/' ? 'page' : undefined}>
            Kanta
          </a>
          <a href="#/audit" aria-current={route === '/audit' ? 'page' : undefined}>
            Audit
          </a>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {route === '/audit' ? <AuditPage /> : <SingPage key={route} />}
      </main>
      <footer className="footer">
        A QA showcase built by Akinon. The classic machine is a caricature written to be caught, not a copy of any real brand.
      </footer>
    </div>
  );
}
