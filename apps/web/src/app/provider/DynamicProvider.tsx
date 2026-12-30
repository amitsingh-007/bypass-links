import { DynamicContext } from '@bypass/shared';
import { useRouter } from 'nextjs-toploader/app';
import { type ContextType, type PropsWithChildren } from 'react';

import { getFaviconUrl } from '../constants/favicon';
import { WEB_ROUTES } from '../constants/routes';
import { getFromLocalStorage, setToLocalStorage } from '../utils/storage';

const toWebUrl = (url: string) => `${WEB_ROUTES.BYPASS_LINKS_WEB}${url}`;

const openNewTab = (url: string) => {
  // `noopener` makes window.open return null by spec, so there is no handle to focus
  window.open(url, '_blank', 'noopener,noreferrer');
};

function DynamicProvider({ children }: PropsWithChildren) {
  const router = useRouter();

  const ctx: NonNullable<ContextType<typeof DynamicContext>> = {
    location: {
      push: (url) => router.push(toWebUrl(url)),
      back: (fallbackUrl) => {
        if (window.navigation.canGoBack) {
          window.history.back();
          return;
        }
        const { pathname } = window.location;
        router.replace(
          fallbackUrl
            ? toWebUrl(fallbackUrl)
            : pathname.slice(0, pathname.lastIndexOf('/')) || '/'
        );
      },
    },
    storage: {
      get: async (key, schema) => getFromLocalStorage(key, schema),
      set: async (key: string, value: any) => setToLocalStorage(key, value),
    },
    tabs: { open: openNewTab },
    favicon: { getUrl: getFaviconUrl },
  };

  return (
    <DynamicContext.Provider value={ctx}>{children}</DynamicContext.Provider>
  );
}

export default DynamicProvider;
