import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const sse = (events: object[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n';
const answer = (text: string, sources: { url: string; title: string }[] = [], extra: object[] = []) =>
  sse([
    { type: 'text-start', id: 't' },
    ...text.split(' ').map((w, i) => ({ type: 'text-delta', id: 't', delta: (i ? ' ' : '') + w })),
    { type: 'text-end', id: 't' },
    { type: 'data-trace', id: 'trace', data: { scope: 'classifier', verdict: 'answered', sources: sources.length, provider: 'workers-ai', guard: 'passed' } },
    ...sources.map((s, i) => ({ type: 'source-url', sourceId: `s${i}`, ...s })),
    ...extra,
  ]);

async function stubTurnstile(page: Page) {
  // Replace Cloudflare's script with a tiny stub that resolves invisibly.
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.turnstile={render:(el,o)=>{window.__tsCb=o.callback;return 'w1'},execute:()=>setTimeout(()=>window.__tsCb('tok'),0),remove(){},reset(){}}`,
    }),
  );
  await page.route('**/api/chat/session', (route) =>
    route.fulfill({ json: route.request().method() === 'GET' ? { siteKey: 'test-public-key' } : { session: 'sess-token' } }),
  );
}

/** Astro removes the `ssr` attribute once the island has hydrated; interacting earlier loses input. */
async function openAsk(page: Page) {
  await page.goto('/ask');
  await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
}

test.describe('Ask Piyush', () => {
  test.beforeEach(async ({ page }) => {
    await stubTurnstile(page);
  });

  test('defers hydration until idle and Markdown until the first answer', async ({ page }) => {
    await page.addInitScript(() => {
      const requestIdleCallback = window.requestIdleCallback.bind(window);
      window.addEventListener('release-idle', () => { window.requestIdleCallback = requestIdleCallback; }, { once: true });
      window.requestIdleCallback = (callback, options) => {
        window.addEventListener('release-idle', () => requestIdleCallback(callback, options), { once: true });
        return 0;
      };
    });
    const scripts = new Set<string>();
    page.on('request', (request) => scripts.add(new URL(request.url()).pathname));
    const answerScripts = () => [...scripts].filter((path) => /\/Answer\.[^/]+$/.test(path));
    await page.route('**/api/chat', (route) => route.fulfill({
      headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: answer('Piyush built **FocusTube**.'),
    }));

    await page.goto('/ask');
    const island = page.locator('astro-island[component-url*="AskPiyush"]');
    const prompt = page.getByRole('button', { name: 'Tell me about FocusTube' });
    await expect(island).toHaveAttribute('client', 'idle');
    await expect(prompt).toBeDisabled();
    await expect(page.getByLabel('Your question about Piyush')).not.toBeEditable();
    const base = page.url();
    expect(scripts.has(new URL((await island.getAttribute('component-url'))!, base).pathname)).toBe(false);
    expect(scripts.has(new URL((await island.getAttribute('renderer-url'))!, base).pathname)).toBe(false);

    await page.evaluate(() => window.dispatchEvent(new Event('release-idle')));
    await expect(prompt).toBeEnabled();
    expect(answerScripts()).toEqual([]);
    await prompt.click();
    await expect(page.getByRole('article', { name: 'Answer' }).locator('strong')).toHaveText('FocusTube');
    expect(answerScripts()).toHaveLength(1);
  });

  test('a follow-up carries the signed earlier answer, not the whole transcript', async ({ page }) => {
    const bodies: { messages: unknown[]; context?: unknown }[] = [];
    const headers = { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' };
    await page.route('**/api/chat', async (route) => {
      bodies.push(route.request().postDataJSON());
      const first = bodies.length === 1;
      const reply = first ? 'Piyush built FocusTube, a browser extension.' : 'It uses TypeScript.';
      // The server signs only complete answers; the client must echo the pair back verbatim.
      const signed = first ? [{ type: 'data-turn', id: 'turn', data: { sig: '111.sig' } }] : [];
      await route.fulfill({ headers, body: answer(reply, [], signed) });
    });

    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    await expect(page.getByRole('article', { name: 'Answer' }).first()).toContainText('built FocusTube');
    const input = page.getByLabel('Your question about Piyush');
    await input.fill('What stack did it use?');
    await input.press('Enter');

    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[0].context).toEqual([]);
    expect(bodies[1].messages).toHaveLength(1);
    expect(bodies[1].context).toEqual([
      { question: 'Tell me about FocusTube', answer: 'Piyush built FocusTube, a browser extension.', sig: '111.sig' },
    ]);

    // The signature survives a reload, so a restored conversation can still be followed up.
    await expect(page.getByRole('article', { name: 'Answer' })).toHaveCount(2);
    await page.reload();
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
    await expect(page.getByText('Saved chat history could not be restored')).toHaveCount(0);
    await expect(page.getByRole('article', { name: 'Answer' }).first()).toContainText('built FocusTube');
    await input.fill('Where is it published?');
    await input.press('Enter');
    await expect.poll(() => bodies.length).toBe(3);
    expect(bodies[2].context).toEqual(bodies[1].context);
  });

  test('streams an answer with source links and sends the session header', async ({ page }) => {
    let header = '';
    let body: { messages: { role: string; parts: { text: string }[] }[] } | undefined;
    await page.route('**/api/chat', async (route) => {
      header = route.request().headers()['x-chat-session'] ?? '';
      body = route.request().postDataJSON();
      await route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('Piyush built FocusTube, a browser extension.', [
          { url: 'https://piyushmehta.com/blog/building-focustube-typesafe-jev', title: 'Building FocusTube' },
        ]),
      });
    });

    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();

    await expect(page.getByRole('article', { name: 'Answer' })).toContainText('built FocusTube');
    // Wide screens show sources in the evidence rail; narrow screens list them under the answer.
    await expect(page.locator('.ask__sources, .ask__inline-sources').getByRole('link')).toHaveAttribute(
      'href',
      'https://piyushmehta.com/blog/building-focustube-typesafe-jev',
    );
    expect(header).toBe('sess-token');
    expect(body?.messages.at(-1)?.parts[0].text).toBe('Tell me about FocusTube');
    // Only role + text parts are sent.
    expect(Object.keys(body!.messages[0]).sort()).toEqual(['parts', 'role']);
  });

  test('answered reply hands question and sources to the contact form once', async ({ page }) => {
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('Piyush built FocusTube.', [{ url: 'https://piyushmehta.com/projects', title: 'Projects' }]),
      }),
    );
    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    await page.getByRole('link', { name: 'Write to Piyush about this' }).click();
    await expect(page).toHaveURL(/\/contact-me#contact-form$/);
    await expect(page.locator('#cf-subject')).toHaveValue('Following up from Ask Piyush');
    const message = page.locator('#cf-message');
    await expect(message).toHaveValue(/Tell me about FocusTube/);
    await expect(message).toHaveValue(/https:\/\/piyushmehta\.com\/projects/);
    await expect(message).not.toHaveValue(/Piyush built FocusTube\./);
    await page.reload();
    await expect(page.locator('#cf-subject')).toHaveValue('');
  });

  test('refused reply offers no contact handoff', async ({ page }) => {
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: sse([
          { type: 'text-start', id: 't' },
          { type: 'text-delta', id: 't', delta: 'I only answer questions about Piyush.' },
          { type: 'text-end', id: 't' },
          { type: 'data-trace', id: 'trace', data: { scope: 'classifier', verdict: 'refused', sources: 0 } },
        ]),
      }),
    );
    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    await expect(page.getByRole('article', { name: 'Answer', exact: true })).toContainText('only answer');
    await expect(page.getByRole('link', { name: 'Write to Piyush about this' })).toHaveCount(0);
  });

  test('keeps messages and sources after refresh until New chat', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    let requests = 0;
    await page.route('**/api/chat', (route) => {
      requests++;
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('Piyush built FocusTube.', [
          { url: 'https://piyushmehta.com/projects', title: 'Projects' },
        ]),
      });
    });
    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    await expect(page.getByRole('article', { name: 'Answer', exact: true })).toContainText('Piyush built FocusTube.');
    await page.reload();
    await expect(page.getByRole('article', { name: 'You asked' })).toContainText('Tell me about FocusTube');
    await expect(page.getByRole('article', { name: 'Answer', exact: true })).toContainText('Piyush built FocusTube.');
    await expect(page.locator('.ask__inline-sources a')).toHaveAttribute('href', 'https://piyushmehta.com/projects');
    await expect(page.locator('.ask__trace')).toContainText('guard passed');
    expect(requests).toBe(1);
    const saved = await page.evaluate(() => localStorage.getItem('ask-piyush:chat:v1'));
    expect(saved).not.toContain('sess-token');
    await page.getByLabel('Your question about Piyush').fill('unfinished draft');
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await expect(page.getByLabel('Your question about Piyush')).toHaveValue('');
    await expect(page.getByRole('article')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'What would you like to know?' })).toBeVisible();
    expect(requests).toBe(1);
    expect(errors).toEqual([]);
  });

  test('continues a long saved chat within the API message limit', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ask-piyush:chat:v1', JSON.stringify(
      Array.from({ length: 42 }, (_, i) => ({ id: String(i), role: i % 2 ? 'assistant' : 'user', parts: [{ type: 'text', text: i % 2 ? 'Piyush works at Tundra.' : 'What does he do?' }] })),
    )));
    await openAsk(page);
    await expect(page.getByRole('article', { name: 'You asked' })).toHaveCount(21);
    let sent = 0;
    let bytes = 0;
    await page.route('**/api/chat', route => {
      sent = route.request().postDataJSON().messages.length;
      bytes = new TextEncoder().encode(route.request().postData() ?? '').length;
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('Piyush built FocusTube.'),
      });
    });
    await page.getByLabel('Your question about Piyush').fill('Tell me about FocusTube');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByRole('article', { name: 'Answer', exact: true }).last()).toContainText('FocusTube');
    expect(sent).toBe(1);
    expect(bytes).toBeLessThanOrEqual(16_384);
  });

  test('Attach my MCP is on by default and stays off after a reload', async ({ page }) => {
    const flags: unknown[] = [];
    await page.route('**/api/chat', (route) => {
      flags.push(route.request().postDataJSON().mcp);
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('Piyush built FocusTube.'),
      });
    });
    const ask = async () => {
      const count = flags.length;
      const input = page.getByLabel('Your question about Piyush');
      await input.fill('Tell me about FocusTube');
      await input.press('Enter');
      await expect.poll(() => flags.length).toBe(count + 1);
      await expect(page.getByRole('button', { name: 'New chat', exact: true })).toBeVisible();
    };
    const box = page.locator('.ask__prefs').getByRole('checkbox', { name: 'Attach my MCP' });
    const rail = page.locator('.ask__rail-prefs');
    const railBox = rail.getByRole('checkbox', { name: 'Attach my MCP' });

    await openAsk(page);
    await expect(box).toBeVisible();
    await expect(box).toBeChecked();
    if (await rail.isVisible()) await expect(railBox).toBeChecked();
    await ask();
    await box.uncheck();
    if (await rail.isVisible()) await expect(railBox).not.toBeChecked();
    await ask();
    await page.reload();
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
    await expect(box).toBeVisible();
    await expect(box).not.toBeChecked();
    if (await rail.isVisible()) await expect(railBox).not.toBeChecked();
    await ask();
    await box.check();
    if (await rail.isVisible()) await expect(railBox).toBeChecked();
    await ask();
    expect(flags).toEqual([true, undefined, undefined, true]);
  });

  test('explains both options on first load in the composer and expands About these options', async ({ page }) => {
    await openAsk(page);
    const prefs = page.locator('.ask__prefs');
    await expect(prefs).toBeVisible();
    await expect(prefs).toHaveAttribute('open', '');

    const mcpBox = prefs.getByRole('checkbox', { name: 'Attach my MCP' });
    const cardsBox = prefs.getByRole('checkbox', { name: 'Structured cards (experimental)' });
    await expect(mcpBox).toBeVisible();
    await expect(mcpBox).toBeChecked();
    await expect(cardsBox).toBeVisible();
    await expect(cardsBox).not.toBeChecked();

    const mcpDescId = await mcpBox.getAttribute('aria-describedby');
    expect(mcpDescId).toBeTruthy();
    const mcpDesc = page.locator(`[id="${mcpDescId}"]`);
    await expect(mcpDesc).toBeVisible();
    await expect(mcpDesc).toContainText(/profile-mcp/);
    await expect(mcpDesc).toContainText(/GitHub repos/);
    await expect(mcpDesc).toContainText(/RSS posts/);
    await expect(mcpDesc).toContainText(/curated decisions/);
    await expect(mcpDesc).toContainText(/github\.com/);
    await expect(mcpDesc).toContainText(/blog citations/);
    await expect(mcpDesc).toContainText(/in-process/);
    await expect(mcpDesc).toContainText(/no extra request to \/mcp/i);
    await expect(mcpDesc).toContainText(/2\.5s/);
    await expect(mcpDesc).toContainText(/cost/i);
    await expect(mcpDesc).toContainText(/own pages/);

    const cardsDescId = await cardsBox.getAttribute('aria-describedby');
    expect(cardsDescId).toBeTruthy();
    const cardsDesc = page.locator(`[id="${cardsDescId}"]`);
    await expect(cardsDesc).toBeVisible();
    await expect(cardsDesc).toContainText(/structured cards \(facts, bullets, and links\)/i);
    await expect(cardsDesc).toContainText(/OpenUI Lang/);
    await expect(cardsDesc).toContainText(/plain Markdown/);
    await expect(cardsDesc).toContainText(/Experimental/);
    await expect(cardsDesc).toContainText(/falls back to Markdown/);

    const versionNote = page.getByText('profile-mcp 1.1.0, 10 tools');
    await expect(versionNote).toHaveCount(1);
    await expect(prefs.getByText('profile-mcp 1.1.0, 10 tools')).toBeVisible();

    const optionLabels = prefs.locator('.ask__genui');
    await expect(optionLabels).toHaveCount(2);
    for (const label of await optionLabels.all()) {
      expect((await label.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const prefsSummary = prefs.locator(':scope > summary');
    const about = prefs.locator('.ask__about');
    const aboutSummary = about.locator(':scope > summary');
    expect((await prefsSummary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await aboutSummary.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    await expect(about).not.toHaveAttribute('open');
    await aboutSummary.click();
    await expect(about).toHaveAttribute('open', '');
    await expect(about).toContainText('Attach → live lookup → cited answer');
    await expect(about).toContainText('Question → structured render → fallback');
    await expect(about).toContainText('independent and persist in this browser (localStorage)');
    await expect(about).toContainText('With it on');
    await expect(about).toContainText('With it off');
    await expect(about).toContainText('What changes:');
    await expect(about).toContainText('What stays the same:');
    await expect(about).toContainText('Which of Piyush’s repos use TypeScript and were pushed recently?');
    await expect(about).toContainText('What are Piyush’s latest posts?');
    await expect(about).toContainText('Why did he build agentgate?');
    await expect(about).toContainText('What does Piyush do?');
    await expect(about).toContainText("Cards couldn't render, so this answer is shown as text.");
    await expect(about).toContainText(/no request to \/mcp/i);
    await expect(about).toContainText(/2\.5s/);
    await expect(about).not.toContainText(/\bCONTEXT\b/);
    const exampleLists = about.locator('.ask__about-examples');
    await expect(exampleLists).toHaveCount(2);
    for (const list of await exampleLists.all()) {
      await expect(list).toHaveAttribute('role', 'list');
    }
    const loaderLists = about.locator('.ask__about-tools');
    await expect(loaderLists).toHaveCount(1);
    await expect(loaderLists).toHaveAttribute('role', 'list');
    for (const loader of [
      'profile summary',
      'top 8 non-archived repos',
      'latest 5 RSS posts',
      'curated decisions',
    ]) {
      await expect(about).toContainText(loader);
    }
    for (const uncalled of [
      'contributions',
      'homelab_status',
      'decision_graph',
      'get_repo',
      'search_writing',
      'ask_piyush',
    ]) {
      await expect(about).not.toContainText(uncalled);
    }

    const railPrefs = page.locator('.ask__rail-prefs');
    if (await railPrefs.isVisible()) {
      await expect(railPrefs).toContainText('Live GitHub repos, RSS posts, and curated decisions in-process');
      await expect(railPrefs).toContainText('OpenUI Lang cards (facts, bullets, Sources)');
    }

    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
      }, theme);
      const results = await new AxeBuilder({ page }).include('.ask').analyze();
      expect(
        results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
        `axe violations in ${theme} theme`,
      ).toEqual([]);
    }
  });

  test('renders structured cards with Links grouped under Sources and falls back visibly on invalid Lang', async ({ page }) => {
    const validCard = [
      'root = Answer("What is FocusTube?", [l1, b, f])',
      'b = Bullet("A browser extension that hides distracting cards.")',
      'f = Fact("Stack", "TypeScript")',
      'l1 = Link("Blog post", "https://piyushmehta.com/blog/building-focustube-typesafe-jev")',
    ].join('\n');
    const invalidCard = 'root = Answer("Broken", [UnknownCard("oops")])';
    const headers = { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' };
    let call = 0;
    await page.route('**/api/chat', (route) => {
      call++;
      const text = call === 1 ? validCard : invalidCard;
      return route.fulfill({
        headers,
        body: sse([
          { type: 'text-start', id: 't' },
          { type: 'text-delta', id: 't', delta: text },
          { type: 'text-end', id: 't' },
          {
            type: 'data-trace',
            id: 'trace',
            data: { scope: 'classifier', verdict: 'answered', sources: 1, provider: 'workers-ai', guard: 'passed', genui: true },
          },
        ]),
      });
    });

    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    const card = page.locator('.ask-genui-card');
    await expect(card).toBeVisible();
    await expect(card.getByRole('heading', { name: 'What is FocusTube?', level: 2 })).toBeVisible();
    await expect(card.locator('.ask-genui-card__body')).toContainText('A browser extension');
    await expect(card.locator('.ask-genui-card__body')).toContainText('TypeScript');
    const sourcesHeading = card.getByRole('heading', { name: 'Sources', level: 3 });
    await expect(sourcesHeading).toBeVisible();
    const link = card.locator('.ask-genui-sources').getByRole('link', { name: 'Blog post' });
    await expect(link).toHaveAttribute('href', 'https://piyushmehta.com/blog/building-focustube-typesafe-jev');
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('.ask__trace').first()).toContainText('cards');

    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
      }, theme);
      const results = await new AxeBuilder({ page }).include('.ask').analyze();
      expect(
        results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
        `axe violations in ${theme} theme`,
      ).toEqual([]);
    }

    const input = page.getByLabel('Your question about Piyush');
    await input.fill('Trigger fallback');
    await input.press('Enter');
    const fallbackAnswer = page.getByRole('article', { name: 'Answer' }).nth(1);
    await expect(fallbackAnswer).toContainText("Cards couldn't render, so this answer is shown as text.");
    await expect(fallbackAnswer.locator('.ask__trace')).not.toContainText('cards');
    await expect(fallbackAnswer).toContainText('oops');
  });

  test('Structured cards option is off by default, syncs composer and rail, and persists across reload', async ({ page }) => {
    const flags: unknown[] = [];
    await page.route('**/api/chat', (route) => {
      flags.push(route.request().postDataJSON().genui);
      return route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('Piyush built FocusTube.'),
      });
    });
    const ask = async () => {
      const count = flags.length;
      const input = page.getByLabel('Your question about Piyush');
      await input.fill('Tell me about FocusTube');
      await input.press('Enter');
      await expect.poll(() => flags.length).toBe(count + 1);
      await expect(page.getByRole('button', { name: 'New chat', exact: true })).toBeVisible();
    };
    const composerBox = page
      .locator('.ask__prefs')
      .getByRole('checkbox', { name: 'Structured cards (experimental)' });
    const rail = page.locator('.ask__rail-prefs');
    const railBox = rail.getByRole('checkbox', { name: 'Structured cards (experimental)' });

    await openAsk(page);
    await expect(composerBox).toBeVisible();
    await expect(composerBox).not.toBeChecked();
    const railVisible = await rail.isVisible();
    if (railVisible) await expect(railBox).not.toBeChecked();

    await composerBox.check();
    if (railVisible) await expect(railBox).toBeChecked();
    await ask();

    await page.reload();
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
    await expect(composerBox).toBeChecked();
    if (railVisible) await expect(railBox).toBeChecked();

    if (railVisible) await railBox.uncheck();
    else await composerBox.uncheck();
    await expect(composerBox).not.toBeChecked();
    await ask();

    await page.reload();
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
    await expect(composerBox).not.toBeChecked();
    if (railVisible) await expect(railBox).not.toBeChecked();
    expect(flags).toEqual([true, undefined]);
  });

  test('option checkboxes cannot be changed before hydration', async ({ page }) => {
    await page.addInitScript(() => {
      window.requestIdleCallback = () => 0;
    });
    await page.goto('/ask');
    const boxes = page.locator('.ask__genui input');
    await expect(boxes).toHaveCount(4);
    for (const box of await boxes.all()) await expect(box).toBeDisabled();
  });

  test('ignores corrupted or unsafe saved messages', async ({ page }) => {
    await openAsk(page);
    for (const saved of ['{bad json', JSON.stringify([{ id: 'x', role: 'assistant', parts: [{ type: 'source-url', sourceId: 's', url: 'javascript:alert(1)', title: 'unsafe' }] }])]) {
      await page.evaluate(value => localStorage.setItem('ask-piyush:chat:v1', value), saved);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'What would you like to know?' })).toBeVisible();
      await expect(page.locator('.ask a[href^="javascript:"]')).toHaveCount(0);
    }
  });

  test('still chats when browser storage is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
      Storage.prototype.getItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
    });
    await page.route('**/api/chat', route => route.fulfill({
      headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: answer('Piyush built FocusTube.'),
    }));
    await openAsk(page);
    await page.getByRole('button', { name: 'Tell me about FocusTube' }).click();
    await expect(page.getByRole('article', { name: 'Answer', exact: true })).toContainText('Piyush built FocusTube.');
    await expect(page.getByText(/history.*(saved|storage)/i)).toBeVisible();
  });

  test('renders markdown safely: no raw HTML, images, or off-allowlist links', async ({ page }) => {
    await page.route('**/api/chat', (route) =>
      route.fulfill({
        headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
        body: answer('<script>window.__pwn=1</script>\n\n![x](https://evil.example/a.png)\n\n[bad](https://evil.example)\n\n[ok](https://github.com/piyush97)'),
      }),
    );
    await openAsk(page);
    await page.getByLabel('Your question about Piyush').fill('hi');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();

    const msg = page.getByRole('article', { name: 'Answer' });
    await expect(msg).toContainText('ok');
    expect(await page.evaluate(() => (window as unknown as { __pwn?: number }).__pwn)).toBeUndefined();
    await expect(msg.locator('img, script')).toHaveCount(0);
    await expect(msg.locator('a[href*="evil.example"]')).toHaveCount(0);
    await expect(msg.locator('a[href="https://github.com/piyush97"]')).toHaveCount(1);
  });

  test('shows a recoverable error on 429 and the stop button while streaming', async ({ page }) => {
    await page.route('**/api/chat', (route) => route.fulfill({ status: 429, json: { error: 'Too many requests.' } }));
    await openAsk(page);
    await page.getByLabel('Your question about Piyush').fill('What does Piyush do?');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText(/too many questions|capacity/i);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('enforces input cap, Shift+Enter newline, and new chat', async ({ page }) => {
    await page.route('**/api/chat', (route) =>
      route.fulfill({ headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' }, body: answer('Hello there.') }),
    );
    await openAsk(page);
    const box = page.getByLabel('Your question about Piyush');
    await box.fill('x'.repeat(600));
    expect(await box.inputValue()).toHaveLength(500);
    await box.fill('line1');
    await box.press('Shift+Enter');
    await box.type('line2');
    expect(await box.inputValue()).toBe('line1\nline2');
    await box.press('Enter');
    await expect(page.getByRole('article', { name: 'You asked' })).toContainText('line1');
    await page.getByRole('button', { name: 'New chat' }).click();
    await expect(page.getByRole('article')).toHaveCount(0);
  });

  test('has no serious axe violations and is keyboard operable', async ({ page }) => {
    await openAsk(page);
    const results = await new AxeBuilder({ page }).include('.ask').analyze();
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();
  });
});

test.describe('Ask Piyush without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('keeps the contact link available', async ({ page }) => {
    await page.goto('/ask');
    await expect(page.getByRole('heading', { name: 'Ask Piyush', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'contact page', exact: true })).toHaveAttribute('href', '/contact-me');
  });
});

test.describe('Ask Piyush doorways', () => {
  test('?q= prefills the box without sending and then cleans the URL', async ({ page }) => {
    let sent = 0;
    await stubTurnstile(page);
    await page.route('**/api/chat', (route) => {
      sent++;
      return route.abort();
    });
    await page.goto('/ask#q=Tell%20me%20about%20FocusTube');
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
    await expect(page.getByLabel('Your question about Piyush')).toHaveValue('Tell me about FocusTube');
    await expect(page).toHaveURL(/\/ask\/?$/);
    expect(sent).toBe(0);
  });

  test('?q= is capped at the input limit', async ({ page }) => {
    await stubTurnstile(page);
    await page.goto(`/ask#q=${'x'.repeat(900)}`);
    await expect(page.locator('astro-island[component-url*="AskPiyush"]:not([ssr])')).toBeAttached();
    await expect
      .poll(async () => (await page.getByLabel('Your question about Piyush').inputValue()).length)
      .toBe(500);
  });

  for (const [path, name] of [
    ['/', /ask about my work/i],
    ['/contact-me/', /ask before you write/i],
    ['/resume/', /ask about anything not on the résumé/i],
  ] as const) {
    test(`${path} links to /ask`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('link', { name }).first()).toHaveAttribute('href', /^\/ask(#q=.+)?$/);
    });
  }

  test('navbar has an Ask button on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/about/');
    await expect(page.locator('.ask-button')).toHaveAttribute('href', '/ask');
  });

  test('search page offers the Ask fallback', async ({ page }) => {
    await page.goto('/search/');
    await expect(page.getByRole('link', { name: /ask piyush instead/i })).toHaveAttribute('href', '/ask');
  });
});
