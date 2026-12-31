import type { MetaFunction } from 'react-router';
import { describe, expect, it } from 'vitest';
import * as notFound from '../app/errors/not-found';
import * as agentIntro from '../features/agent/routes/AgentIntroPage';
import * as agentLogin from '../features/auth/routes/AgentLoginPage';
import * as auth from '../features/auth/routes/AuthPage';

/** What a browser tab and a search result call the pages people join from. */
describe('sign-in and joining pages', () => {
  it.each([
    ['/agent', agentIntro],
    ['/agent/login', agentLogin],
    ['/auth', auth],
  ])('%s has a title and description of its own', (_, page) => {
    const tags = (page.meta as MetaFunction)({} as never) as {
      title?: string;
      name?: string;
      content?: string;
    }[];
    expect(tags.find((tag) => tag.title)?.title).toMatch(/.+ — Buy N Build$/);
    expect(tags.find((tag) => tag.name === 'description')?.content).toBeTruthy();
  });
});

it('an address that leads nowhere says so in its title', () => {
  expect(notFound.meta()).toEqual([{ title: 'Page not found — Buy N Build' }]);
});
