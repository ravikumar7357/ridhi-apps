/* ================= SETUP'S DROP-DOWN: THE NEW PAGES' OWN MASTERS PANEL (Ravi, 30 Dec 2026) =================
 *
 * With the new pages' switch on, Setup opens the panel the Masters tab has in them: the same names, groups and icons
 * (ERP 2.0 frontend/frame/TabMenu.tsx and modules/masters/masterList.ts). It is made each time Setup is opened, because the
 * switch and the person's pages are only known after sign-in, after the menu was built. The three old links stay in the
 * page, out of sight, as other code presses and badges them; with the switch off they show again.
 */
const ERP2_MENU_ABOUT = 'SKUs, fabrics, printers and other lists.';
const ERP2_MENU_GROUPS = [
  { name: 'Products', screens: [{ id: 'sku', name: 'SKU master', icon: 'tag' }, { id: 'recipe', name: 'BOM', icon: 'beaker' }] },
  { name: 'Fabric and printing', screens: [{ id: 'greige-rfd', name: 'Greige and RFD fabric', icon: 'squares' }] },
  { name: 'Vendors', screens: [{ id: 'vendors', name: 'Vendors', icon: 'storefront' }] },
  { name: 'Accessories', screens: [{ id: 'accessories', name: 'Accessories', icon: 'puzzle' }] },
  { name: 'Company', screens: [{ id: 'company', name: 'Company details', icon: 'office' }] },
];
/* the outlines the new pages draw (Heroicons, 24px outline) */
const ERP2_MENU_ICONS = {
  lists: ['M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0v3.75C20.25 16.153 16.556 18 12 18s-8.25-1.847-8.25-4.125v-3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125'],
  tag: ['M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z', 'M6 6h.008v.008H6V6Z'],
  beaker: ['M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23-.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5'],
  squares: ['M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z'],
  storefront: ['M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a3.001 3.001 0 0 0 3.75-.615A2.993 2.993 0 0 0 9.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 0 0 2.25 1.016c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 0 0 3.75.614m-16.5 0a3.004 3.004 0 0 1-.621-4.72l1.189-1.19A1.5 1.5 0 0 1 5.378 3h13.243a1.5 1.5 0 0 1 1.06.44l1.19 1.189a3 3 0 0 1-.621 4.72M6.75 18h3.75a.75.75 0 0 0 .75-.75V13.5a.75.75 0 0 0-.75-.75H6.75a.75.75 0 0 0-.75.75v3.75c0 .414.336.75.75.75Z'],
  puzzle: ['M14.25 6.087c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.036-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959v0a.64.64 0 0 1-.657.643 48.39 48.39 0 0 1-4.163-.3c.186 1.613.293 3.25.315 4.907a.656.656 0 0 1-.658.663v0c-.355 0-.676-.186-.959-.401a1.647 1.647 0 0 0-1.003-.349c-1.036 0-1.875 1.007-1.875 2.25s.84 2.25 1.875 2.25c.369 0 .713-.128 1.003-.349.283-.215.604-.401.959-.401v0c.31 0 .555.26.532.57a48.039 48.039 0 0 1-.642 5.056c1.518.19 3.058.309 4.616.354a.64.64 0 0 0 .657-.643v0c0-.355-.186-.676-.401-.959a1.647 1.647 0 0 1-.349-1.003c0-1.035 1.008-1.875 2.25-1.875 1.243 0 2.25.84 2.25 1.875 0 .369-.128.713-.349 1.003-.215.283-.4.604-.4.959v0c0 .333.277.599.61.58a48.1 48.1 0 0 0 5.427-.63 48.05 48.05 0 0 0 .582-4.717.532.532 0 0 0-.533-.57v0c-.355 0-.676.186-.959.401-.29.221-.634.349-1.003.349-1.035 0-1.875-1.007-1.875-2.25s.84-2.25 1.875-2.25c.37 0 .713.128 1.003.349.283.215.604.401.96.401v0a.656.656 0 0 0 .658-.663 48.422 48.422 0 0 0-.37-5.36c-1.886.342-3.81.574-5.766.689a.578.578 0 0 1-.61-.58v0Z'],
  office: ['M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Z'],
};

/** The Access page's ticks, one per screen, under the names this panel gives them. */
const erp2AccessTicks = () => ERP2_MENU_GROUPS.flatMap(group => group.screens.map(screen => [ERP2_TICK + screen.id, screen.name]));

/** Called as Setup opens: the panel with the switch on, the three old links with it off. */
function erp2SetupMenu(menu) {
  const was = menu.querySelector('.erp2-menu-panel');
  if (was) was.remove();
  const wanted = erp2On();
  menu.classList.toggle('erp2-menu', wanted);   /* the class also puts the old links out of sight (styles.css) */
  if (wanted) menu.appendChild(erp2MenuPanel());
  else menu.style.top = '';                     /* the plain drop-down hangs from its heading again */
}

/** The groups with only the screens this person may open; a group left empty is dropped. */
function erp2MenuGroups() {
  return ERP2_MENU_GROUPS
    .map(group => ({ name: group.name, screens: group.screens.filter(screen => erp2MayOpen(screen.id)) }))
    .filter(group => group.screens.length);
}

function erp2MenuPanel() {
  const groups = erp2El('div', 'erp2-menu-groups');
  erp2MenuGroups().forEach((group, i) => groups.appendChild(erp2MenuGroup(group, i + 1)));
  const panel = erp2El('div', 'erp2-menu-panel');
  panel.appendChild(erp2MenuHead());
  panel.appendChild(groups);
  return panel;
}

function erp2MenuHead() {
  const title = erp2El('span', 'erp2-menu-title');
  title.appendChild(erp2El('b', '', 'Masters'));
  title.appendChild(erp2El('span', 'erp2-menu-about', ERP2_MENU_ABOUT));
  const head = erp2El('div', 'erp2-menu-head');
  head.appendChild(erp2MenuIcon('erp2-menu-badge', 'lists'));
  head.appendChild(title);
  head.appendChild(erp2MenuButton('erp2-menu-front', '', 'Open Masters page'));
  return head;
}

function erp2MenuGroup(group, number) {
  const heading = erp2El('div', 'erp2-menu-group-name');
  heading.appendChild(erp2El('span', 'erp2-menu-number', String(number)));
  heading.appendChild(erp2El('span', '', group.name));
  const column = erp2El('div', 'erp2-menu-group');
  column.appendChild(heading);
  group.screens.forEach(screen => {
    const entry = erp2MenuButton('erp2-menu-screen', screen.id);
    entry.appendChild(erp2MenuIcon('erp2-menu-icon', screen.icon));
    entry.appendChild(erp2El('span', '', screen.name));
    column.appendChild(entry);
  });
  return column;
}

/** A button that closes the menu and opens `screen` in the new pages; '' is their front page. */
function erp2MenuButton(className, screen, label) {
  const button = erp2El('button', className, label);
  button.type = 'button';
  button.addEventListener('click', () => {
    NAV_GROUPS.forEach(group => setGroupOpen(group, false));
    erp2OpenAt(screen);
  });
  return button;
}

function erp2MenuIcon(className, icon) {
  const holder = erp2El('span', className);
  /* fixed drawings from the table above, never data */
  holder.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + ERP2_MENU_ICONS[icon].map(d => '<path d="' + d + '"/>').join('') + '</svg>';
  return holder;
}

function erp2El(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}
