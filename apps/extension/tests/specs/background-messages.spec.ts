import { TEST_SITES, TEST_TIMEOUTS } from '@bypass/shared/tests';
import { type Page } from '@playwright/test';

import { EExtStorageKey } from '@/constants';
import {
  type RuntimeInput,
  type RuntimeKeys,
  type RuntimeOutput,
} from '@/utils/sendRuntimeMessage';

import { expect, test } from '../fixtures/background-fixture';
import { getRecordedTabs, recordCreatedTabs } from '../utils/test-utils';

/**
 * The scraper runs inside the page, so the fixture needs a real https origin,
 * but the *branch* is chosen by substring-matching the synced website against
 * the url in the message rather than the tab, so one host serves every forum.
 */
const FORUM_HOST = 'forum.test';
/** Deliberately not a substring of `FORUM_HOST`, which is how hosts are matched. */
const UNRELATED_HOST = 'somewhere-else.test';

const UNREAD_ROWS_HTML = `
  <div class="block-row block-row--separated is-unread">
    <a class="fauxBlockLink-blockLink" href="/thread/unread-1"></a>
  </div>
  <div class="block-row block-row--separated block-row--alt is-unread">
    <a class="fauxBlockLink-blockLink" href="/thread/alt-skipped"></a>
  </div>
  <div class="block-row block-row--separated">
    <a class="fauxBlockLink-blockLink" href="/thread/read-skipped"></a>
  </div>
`;

const WATCHED_THREADS_HTML = `
  <div class="structItemContainer">
    <div class="structItem-cell--main">
      <div class="structItem-pageJump"><a href="/p/1"></a><a href="/p/last"></a></div>
    </div>
    <div class="structItem-cell--main">
      <div class="structItem-title"><a data-preview-url href="/preview/2"></a></div>
    </div>
  </div>
`;

const MOVIE_GRIDS_HTML = `
  <div class="pro-movie-grid">
    <div class="pro-card"><a href="/stale"></a></div>
  </div>
  <div class="pro-movie-grid">
    <div class="pro-card"><a href="/recent-1"></a></div>
    <a href="/unrelated"></a>
    <div class="pro-card"><a href="/recent-2"></a></div>
  </div>
`;

const TOPIC_TABLE_HTML = `
  <ol class="cForumTopicTable">
    <li class="ipsDataItem ipsDataItem_unread">
      <span class="ipsDataItem_icon"><a href="/topic/unread"></a></span>
      <a href="/topic/title"></a>
    </li>
    <li class="ipsDataItem">
      <span class="ipsDataItem_icon"><a href="/topic/read"></a></span>
    </li>
  </ol>
  <div class="ipsDataItem_unread">
    <span class="ipsDataItem_icon"><a href="/outside-table"></a></span>
  </div>
`;

const LINKLESS_ROWS_HTML = `
  <div class="block-row block-row--separated is-unread"></div>
  <div class="block-row block-row--separated is-unread"><span>no anchor</span></div>
`;

interface ForumCase {
  name: string;
  key: 'FORUM_1' | 'FORUM_2' | 'FORUM_3' | 'FORUM_4';
  path?: string;
  html: string;
  expected: string[];
}

const FORUM_CASES: ForumCase[] = [
  {
    name: 'forum one keeps only unread, non-alt rows',
    key: 'FORUM_1',
    html: UNREAD_ROWS_HTML,
    expected: ['/thread/unread-1'],
  },
  {
    name: 'forum two shares the forum one scraper',
    key: 'FORUM_2',
    html: UNREAD_ROWS_HTML,
    expected: ['/thread/unread-1'],
  },
  {
    name: 'watched threads prefers the last page jump, else the preview link',
    key: 'FORUM_1',
    path: '/watched/threads',
    html: WATCHED_THREADS_HTML,
    expected: ['/p/last', '/preview/2'],
  },
  {
    name: 'forum three reads only card links in the last movie grid',
    key: 'FORUM_3',
    html: MOVIE_GRIDS_HTML,
    expected: ['/recent-1', '/recent-2'],
  },
  {
    name: 'forum four keeps only icon links for unread topics in the table',
    key: 'FORUM_4',
    html: TOPIC_TABLE_HTML,
    expected: ['/topic/unread'],
  },
  {
    name: 'unread rows carrying no anchor are dropped',
    key: 'FORUM_1',
    html: LINKLESS_ROWS_HTML,
    expected: [],
  },
  {
    name: 'a matched forum with nothing to read yields no links',
    key: 'FORUM_1',
    html: '<p>nothing to read</p>',
    expected: [],
  },
];

const sendMessage = async <K extends RuntimeKeys>(
  popup: Page,
  input: Extract<RuntimeInput, { key: K }>
): Promise<RuntimeOutput[K]> =>
  popup.evaluate(async (message) => chrome.runtime.sendMessage(message), input);

const findTabId = async (popup: Page, url: string) =>
  popup.evaluate(async (target) => {
    const [tab] = await chrome.tabs.query({ url: target });
    return tab?.id ?? -1;
  }, url);

interface ForumProbe {
  holdMessage?: RuntimeKeys;
  rejectMessage?: RuntimeKeys;
  releaseReply?: () => void;
}

declare global {
  interface Window {
    e2eForum: ForumProbe;
  }
}

const controlForumPopup = async (popup: Page) => {
  await popup.addInitScript((forumUrl) => {
    const probe: ForumProbe = {};
    window.e2eForum = probe;
    const query = chrome.tabs.query.bind(chrome.tabs);
    Object.defineProperty(chrome.tabs, 'query', {
      value: async (queryInfo: chrome.tabs.QueryInfo) =>
        queryInfo.active && queryInfo.currentWindow
          ? [{ id: 0, url: forumUrl }]
          : query(queryInfo),
    });
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    Object.defineProperty(chrome.runtime, 'sendMessage', {
      value: async (message: RuntimeInput) => {
        if (
          message.key !== 'openWebsiteLinks' &&
          message.key !== 'openLinksInTabs'
        ) {
          return send(message);
        }
        if (probe.holdMessage === message.key) {
          await new Promise<void>((resolve) => {
            probe.releaseReply = resolve;
          });
        }
        if (probe.rejectMessage === message.key) {
          throw new Error('Controlled forum message rejection');
        }
        return message.key === 'openWebsiteLinks'
          ? { forumPageLinks: [] }
          : undefined;
      },
    });
  }, `https://${FORUM_HOST}/`);
  await popup.reload({ waitUntil: 'domcontentloaded' });
  await expect(popup.getByTestId('logout-button')).toBeEnabled();
};

test('ignores malformed runtime messages without holding the response channel open', async ({
  isolatedBackground,
}) => {
  const popup = await isolatedBackground.openPopup();
  const pageCount = isolatedBackground.context.pages().length;
  const messages = [
    null,
    {},
    { key: 'unsupported' },
    { key: 'openWebsiteLinks', tabId: '1', url: 'https://example.com' },
    { key: 'openWebsiteLinks', tabId: 1 },
    { key: 'openLinksInTabs', urls: 'https://example.com' },
    { key: 'openLinksInTabs', urls: [1] },
  ];
  for (const message of messages) {
    await test.step(`rejects ${JSON.stringify(message)}`, async () => {
      const response = await popup.evaluate(async (input: unknown) => {
        try {
          return await chrome.runtime.sendMessage(input);
        } catch (error) {
          return error instanceof Error ? error.message : String(error);
        }
      }, message);
      expect(response).toBeUndefined();
    });
  }
  expect(
    await isolatedBackground.readStorage(EExtStorageKey.HISTORY_START_TIME)
  ).toBeUndefined();
  expect(isolatedBackground.context.pages()).toHaveLength(pageCount);
});

test('picks a scraper per forum and returns absolute links', async ({
  isolatedBackground,
}) => {
  const popup = await isolatedBackground.openPopup();

  for (const forumCase of FORUM_CASES) {
    await test.step(forumCase.name, async () => {
      const url = `https://${FORUM_HOST}${forumCase.path ?? '/'}`;
      await isolatedBackground.writeStorage({
        websites: { [forumCase.key]: FORUM_HOST },
      });
      const tab = await isolatedBackground.openFixturePage(url, forumCase.html);

      const { forumPageLinks } = await sendMessage(popup, {
        key: 'openWebsiteLinks',
        tabId: await findTabId(popup, url),
        url,
      });

      expect(forumPageLinks).toEqual(
        forumCase.expected.map((path) => `https://${FORUM_HOST}${path}`)
      );
      await tab.close();
    });
  }
});

test('answers with no links when the scrape cannot run', async ({
  isolatedBackground,
}) => {
  await isolatedBackground.writeStorage({ websites: {} });
  const popup = await isolatedBackground.openPopup();
  const url = `https://${FORUM_HOST}/`;
  const tab = await isolatedBackground.openFixturePage(url, UNREAD_ROWS_HTML);

  const { forumPageLinks } = await sendMessage(popup, {
    key: 'openWebsiteLinks',
    tabId: await findTabId(popup, url),
    url,
  });

  expect(forumPageLinks).toEqual([]);
  await tab.close();
});

/** A closed tab makes `executeScript` reject outright, and the popup still awaits a reply. */
test('answers with no links when the tab is already gone', async ({
  isolatedBackground,
}) => {
  await isolatedBackground.writeStorage({ websites: { FORUM_1: FORUM_HOST } });
  const popup = await isolatedBackground.openPopup();
  const url = `https://${FORUM_HOST}/`;
  const tab = await isolatedBackground.openFixturePage(url, UNREAD_ROWS_HTML);
  const tabId = await findTabId(popup, url);
  await tab.close();

  const { forumPageLinks } = await sendMessage(popup, {
    key: 'openWebsiteLinks',
    tabId,
    url,
  });

  expect(forumPageLinks).toEqual([]);
});

test.describe('Forum button', () => {
  let syncedWebsites: unknown;
  let controlledClock = false;
  // The click opens a tab we get no handle on, and this worker-scoped profile must be left clean.
  let pagesBefore = new Set<Page>();

  test.beforeEach(async ({ sharedBackground }) => {
    controlledClock = false;
    syncedWebsites = await sharedBackground.readStorage('websites');
    pagesBefore = new Set(sharedBackground.context.pages());
    await sharedBackground.writeStorage({
      websites: { FORUM_1: FORUM_HOST },
    });
  });

  test.afterEach(async ({ sharedBackground }) => {
    const { context } = sharedBackground;
    if (controlledClock) {
      await context.clock.resume();
      await context.clock.setSystemTime(Date.now());
    }
    await sharedBackground.writeStorage({ websites: syncedWebsites ?? {} });
    await Promise.all(
      context
        .pages()
        .filter((page) => !pagesBefore.has(page))
        .map((page) => page.close())
    );
  });

  test('reports success once the collected links are acknowledged', async ({
    sharedBackground,
  }) => {
    const { context } = sharedBackground;
    const forumRoute = `https://${FORUM_HOST}/**`;
    try {
      /**
       * The popup enables the button from the active tab, so the forum tab has
       * to take focus before this reload -- opening the popup last would leave
       * the popup itself in front.
       */
      const popup = await sharedBackground.openPopup();
      // Keep the tab the click opens off the network
      await context.route(forumRoute, async (route) => {
        await route.fulfill({ contentType: 'text/html', body: '' });
      });

      await sharedBackground.openFixturePage(
        `https://${FORUM_HOST}/`,
        UNREAD_ROWS_HTML
      );
      await popup.reload({ waitUntil: 'domcontentloaded' });

      const forumButton = popup.getByRole('button', { name: 'Forum' });
      await expect(forumButton).toBeEnabled();
      await forumButton.click();

      await expect(
        popup.getByRole('button', { name: 'Success' })
      ).toBeVisible();
    } finally {
      await context.unroute(forumRoute);
    }
  });

  /** Enabled first: `disabled` is also the pre-lookup state, so it alone would false-pass. */
  test('uses the active tab when opened, and stays disabled off a synced forum', async ({
    sharedBackground,
  }) => {
    const popup = await sharedBackground.openPopup();
    const forumButton = popup.getByRole('button', { name: 'Forum' });

    await sharedBackground.openFixturePage(
      `https://${FORUM_HOST}/`,
      UNREAD_ROWS_HTML
    );
    await popup.reload({ waitUntil: 'domcontentloaded' });
    await expect(forumButton).toBeEnabled();

    await sharedBackground.openFixturePage(
      `https://${UNRELATED_HOST}/`,
      UNREAD_ROWS_HTML
    );
    await popup.reload({ waitUntil: 'domcontentloaded' });

    await expect(forumButton).toBeDisabled();
  });

  test('resets after three seconds and cancels the reset during another operation', async ({
    sharedBackground,
  }) => {
    const popup = await sharedBackground.openPopup();
    await popup.clock.install();
    controlledClock = true;
    await controlForumPopup(popup);
    const button = popup.getByTestId('forum-button');
    await expect(button).toBeEnabled();
    await popup.clock.pauseAt((await popup.evaluate(() => Date.now())) + 1000);

    await button.click();
    await expect(button).toHaveText('Success');
    await popup.clock.fastForward(1000);
    await popup.evaluate(() => {
      window.e2eForum.holdMessage = 'openWebsiteLinks';
    });
    await button.click();
    await expect(button).toBeDisabled();
    await popup.clock.fastForward(2000);
    await expect(button).toHaveText('Forum');
    await expect(button).toBeDisabled();
    await popup.evaluate(() => window.e2eForum.releaseReply?.());
    await expect(button).toHaveText('Success');
    await popup.clock.fastForward(2999);
    await expect(button).toHaveText('Success');
    await popup.clock.fastForward(1);
    await expect(button).toHaveText('Forum');
    await expect(button).toBeEnabled();
  });

  test('restores the button and reports a rejected reply', async ({
    sharedBackground,
  }) => {
    const popup = await sharedBackground.openPopup();
    await controlForumPopup(popup);
    const button = popup.getByTestId('forum-button');
    await expect(button).toBeEnabled();
    await popup.evaluate(() => {
      window.e2eForum.rejectMessage = 'openLinksInTabs';
    });
    await button.click();

    await expect(
      popup.getByText('Could not open forum links', { exact: true })
    ).toBeVisible();
    await expect(button).toHaveText('Forum');
    await expect(button).toBeEnabled();
  });
});

test.describe('Opening collected links', () => {
  test('opens one background tab per url, in order', async ({
    isolatedBackground,
  }) => {
    await isolatedBackground.clearHistoryStartTime();
    const popup = await isolatedBackground.openPopup();
    const urls = [TEST_SITES.EXAMPLE_COM, TEST_SITES.EXAMPLE_ORG];

    await recordCreatedTabs(popup);
    await sendMessage(popup, { key: 'openLinksInTabs', urls });

    // Opens are paced a second apart, so both tabs land well after the reply
    await expect
      .poll(() => getRecordedTabs(popup), { timeout: TEST_TIMEOUTS.PAGE_OPEN })
      // `new URL` because Chrome hands the recorder its own normalised form
      .toEqual(urls.map((url) => ({ url: new URL(url).href, active: false })));
    await expect
      .poll(() =>
        isolatedBackground.readStorage(EExtStorageKey.HISTORY_START_TIME)
      )
      .toBeDefined();
  });

  test('opens nothing and starts no history watch for an empty list', async ({
    isolatedBackground,
  }) => {
    await isolatedBackground.clearHistoryStartTime();
    const popup = await isolatedBackground.openPopup();
    const context = popup.context();
    const before = context.pages().length;

    await sendMessage(popup, { key: 'openLinksInTabs', urls: [] });

    expect(context.pages().length).toBe(before);
    expect(
      await isolatedBackground.readStorage(EExtStorageKey.HISTORY_START_TIME)
    ).toBeUndefined();
  });

  test('keeps opening the batch after the popup has closed', async ({
    isolatedBackground,
  }) => {
    const { context } = isolatedBackground;
    const popup = await isolatedBackground.openPopup();
    const urls = [TEST_SITES.EXAMPLE_COM, TEST_SITES.EXAMPLE_ORG];
    const opened: Page[] = [];
    context.on('page', (page) => opened.push(page));

    await sendMessage(popup, { key: 'openLinksInTabs', urls });
    await popup.close();

    try {
      // Opens are paced a second apart, so the second one lands after the close
      await expect
        .poll(() => opened.map((page) => page.url()), {
          timeout: TEST_TIMEOUTS.PAGE_OPEN,
        })
        .toEqual(urls.map((url) => new URL(url).href));
    } finally {
      await Promise.all(opened.map(async (page) => page.close()));
    }
  });

  test('survives a url the browser refuses to open', async ({
    isolatedBackground,
  }) => {
    const popup = await isolatedBackground.openPopup();

    await recordCreatedTabs(popup);
    await sendMessage(popup, {
      key: 'openLinksInTabs',
      urls: ['javascript:void(0)', TEST_SITES.EXAMPLE_NET],
    });

    await expect
      .poll(() => getRecordedTabs(popup), { timeout: TEST_TIMEOUTS.PAGE_OPEN })
      .toEqual([{ url: new URL(TEST_SITES.EXAMPLE_NET).href, active: false }]);
  });
});
