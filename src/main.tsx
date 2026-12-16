import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installRemoteApiBridge} from './lib/apiBase';

installRemoteApiBridge();

createRoot(document.getElementById('root')!).render(<App />);
