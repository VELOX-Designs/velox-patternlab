import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useStore } from './store';
import * as patterns from './engine/patterns';

if (import.meta.env.DEV) Object.assign(window, { __vpl: { store: useStore, patterns } });

createRoot(document.getElementById('root')!).render(<App />);
