import { type Metadata } from 'next';
import { type ReactNode } from 'react';

import { NOINDEX_ROBOTS, TITLE_TEMPLATE } from '@app/constants/metadata';

export const metadata: Metadata = {
  // A plain string would drop the template for the panels nested below
  title: { default: 'Web', template: TITLE_TEMPLATE },
  robots: NOINDEX_ROBOTS,
};

const Layout = ({ children }: Readonly<{ children: ReactNode }>) => children;

export default Layout;
