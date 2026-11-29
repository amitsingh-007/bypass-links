import '@bypass/ui/styles/globals.css';
import { TooltipProvider } from '@bypass/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SWRConfig } from 'swr';

import { extSwrConfig } from '@/swr/config';

import './fonts.css';
import './layout.css';
import Global from './components/Global';
import PopupRoutes from './components/PopupRoutes';
import DynamicProvider from './provider/DynamicProvider';

if (browser.extension.getViews({ type: 'popup' }).includes(window)) {
  document.documentElement.classList.add('popup');
}

const container = document.getElementById('root');
if (container) {
  // No component in the entry: plugin-react's refresh self-import would re-run it after a CSS change, rendering twice.
  createRoot(container).render(
    <StrictMode>
      <SWRConfig value={extSwrConfig}>
        <TooltipProvider>
          <DynamicProvider>
            <PopupRoutes />
            <Global />
          </DynamicProvider>
        </TooltipProvider>
      </SWRConfig>
    </StrictMode>
  );
}
