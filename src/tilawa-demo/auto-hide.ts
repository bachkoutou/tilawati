/**
 * The reader's bars hide by themselves while reciting (the user's request, 2026-12-15): `ms` after they were shown or
 * touched, so the page's last lines aren't left under the player. Never while paused, never with a menu open (it waits
 * another `ms` then). A tap on the page shows them again (main.ts).
 */
export function createAutoHide(ms: number, active: () => boolean, busy: () => boolean, hide: () => void) {
  let timer = 0;
  const cancel = () => { clearTimeout(timer); timer = 0; };
  function arm() {
    cancel();
    if (!active()) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!active()) return;
      if (busy()) return arm();
      hide();
    }, ms) as unknown as number;
  }
  return { arm, cancel };
}
