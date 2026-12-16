/** Poll the public, moderated API only while visible; refresh on returning to the page. */
export function subscribeStoryBoardUpdates(refresh: () => void, env = {window, document}) {
  const update = () => { if (env.document.visibilityState === 'visible') refresh(); };
  const timer = env.window.setInterval(update, 20000);
  env.window.addEventListener('focus', update);
  env.document.addEventListener('visibilitychange', update);
  return () => {
    env.window.clearInterval(timer);
    env.window.removeEventListener('focus', update);
    env.document.removeEventListener('visibilitychange', update);
  };
}
