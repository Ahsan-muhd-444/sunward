import '@fontsource-variable/big-shoulders';
import '@fontsource/b612/400.css';
import '@fontsource/b612/700.css';
import './ui/styles/base.css';
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { app } from './game/app';
import { watchBars } from './game/bars';
import { App } from './ui/App';

const root = createRoot(document.getElementById('root')!);
flushSync(() =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
watchBars();
// Building the engine blocks the page for a moment. The loading screen should be visible by then.
requestAnimationFrame(() => setTimeout(() => void app.boot(document.getElementById('stage') as HTMLCanvasElement)));

// A handle for the automatic browser tests, and for anyone who likes to look around in the console.
Object.assign(window, { sunward: app });
