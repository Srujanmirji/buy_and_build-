/** What an accessibility checker refuses in lists: the elements at fault, by markup. */
export function listMarkupFaults(root: ParentNode): string[] {
  const faults: Element[] = [];
  root.querySelectorAll('li').forEach((item) => {
    const list = item.parentElement;
    // A role other than list stops a ul or ol being one.
    if (!list?.matches('ul:not([role]), ol:not([role]), [role="list"]')) faults.push(item);
  });
  root.querySelectorAll('dl').forEach((list) => {
    faults.push(...[...list.children].filter((child) => !child.matches('dt, dd, div')));
    faults.push(...list.querySelectorAll(':scope > div > :not(dt, dd)'));
  });
  return faults.map((element) => element.outerHTML.slice(0, 120));
}
