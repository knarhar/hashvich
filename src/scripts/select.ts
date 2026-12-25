/**
 * The site's own dropdown, drawn over a native <select>.
 *
 * The <select> stays in the page as the source of truth: the calculators read
 * and set its value, and without JavaScript it is what the visitor uses. This
 * script hides it and puts a button and a list in its place, following the
 * ARIA "select-only combobox" pattern: focus stays on the button and
 * aria-activedescendant names the highlighted option.
 *
 * Code that changes a select's value must dispatch a bubbling "change", which
 * is also what refreshes the button's text.
 */

const GAP = 4;
const MAX_HEIGHT = 320;
const TYPEAHEAD_MS = 600;

function enhance(wrap: HTMLElement): void {
  const select = wrap.querySelector("select")!;
  const list = wrap.querySelector<HTMLElement>("[data-select-list]")!;
  const label = document.querySelector<HTMLLabelElement>(`label[for="${select.id}"]`)!;
  const id = select.id;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "select-button";
  button.id = `${id}-button`;
  button.setAttribute("role", "combobox");
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", list.id);
  button.setAttribute("aria-labelledby", label.id);
  button.setAttribute("aria-describedby", select.getAttribute("aria-describedby") ?? "");
  const text = document.createElement("span");
  button.append(text);

  const options = [...select.options].map((option, i) => {
    const el = document.createElement("li");
    el.id = `${id}-option-${i}`;
    el.setAttribute("role", "option");
    el.textContent = option.text;
    return el;
  });
  list.append(...options);

  let active = 0;
  let typed = "";
  let typedAt = 0;

  const isOpen = () => !list.hidden;

  const sync = () => {
    text.textContent = select.selectedOptions[0]?.text ?? "";
    options.forEach((el, i) => el.setAttribute("aria-selected", String(i === select.selectedIndex)));
  };

  const highlight = (index: number, scroll = true) => {
    options[active]?.classList.remove("is-active");
    active = Math.max(0, Math.min(index, options.length - 1));
    const el = options[active]!;
    el.classList.add("is-active");
    button.setAttribute("aria-activedescendant", el.id);
    if (!scroll) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    const bottom = el.offsetTop + el.offsetHeight - list.clientHeight;
    if (bottom > list.scrollTop) list.scrollTop = bottom;
  };

  /** `animate` is for the pointer only: a key press should act at once. */
  const open = (animate: boolean) => {
    list.hidden = false;
    list.classList.toggle("is-animated", animate);
    button.setAttribute("aria-expanded", "true");

    // Below the button, or above it when there is clearly more room there.
    // The phone result bar covers the bottom of the screen, the header the top.
    const box = button.getBoundingClientRect();
    const bar = document.querySelector<HTMLElement>("[data-follow]:not([hidden])");
    const header = document.querySelector("[data-site-header]")?.getBoundingClientRect().bottom ?? 0;
    const below = window.innerHeight - (bar?.offsetHeight ?? 0) - box.bottom - 2 * GAP;
    const above = box.top - Math.max(header, 0) - 2 * GAP;
    list.style.maxHeight = `${MAX_HEIGHT}px`;
    const wanted = list.offsetHeight;
    const up = below < wanted && above > below;
    list.classList.toggle("is-above", up);
    list.style.maxHeight = `${Math.min(MAX_HEIGHT, Math.max(up ? above : below, 140))}px`;
    highlight(select.selectedIndex);
  };

  const close = () => {
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.removeAttribute("aria-activedescendant");
  };

  const choose = (index: number) => {
    close();
    if (index === select.selectedIndex) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  };

  /** Typing "ев" jumps to the euro; one repeated letter cycles its matches. */
  const typeahead = (key: string) => {
    const now = performance.now();
    typed = now - typedAt > TYPEAHEAD_MS ? key : typed + key;
    typedAt = now;
    const query = [...typed].every((ch) => ch === typed[0]) ? typed[0]! : typed;
    const from = query.length === 1 ? active + 1 : active;
    for (let step = 0; step < options.length; step++) {
      const i = (from + step) % options.length;
      const name = options[i]!.textContent!.toLowerCase();
      // Also the code in brackets: "usd" finds "Доллар США (USD)".
      if (name.startsWith(query) || name.includes(`(${query}`)) return highlight(i);
    }
  };

  button.addEventListener("click", (e) => {
    // detail is 0 for a click made by a key or a screen reader.
    // Safari does not focus a button when it is clicked.
    button.focus();
    if (isOpen()) close();
    else open(e.detail > 0);
  });

  button.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const letter = e.key.length === 1 && (e.key !== " " || (typed && performance.now() - typedAt < TYPEAHEAD_MS));

    if (!isOpen()) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key) || letter) {
        e.preventDefault();
        open(false);
        if (letter) typeahead(e.key.toLowerCase());
      }
      return;
    }

    const page = 8;
    const moves: Record<string, number> = {
      ArrowDown: active + 1,
      ArrowUp: active - 1,
      Home: 0,
      End: options.length - 1,
      PageDown: active + page,
      PageUp: active - page,
    };
    if (e.key in moves && !(e.altKey && e.key === "ArrowUp")) highlight(moves[e.key]!);
    else if (letter) typeahead(e.key.toLowerCase());
    else if (e.key === "Enter" || e.key === " " || e.key === "ArrowUp") choose(active);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") return choose(active);
    else return;
    e.preventDefault();
  });

  // Firefox clicks a button when Space is released, which would reopen the list.
  button.addEventListener("keyup", (e) => {
    if (e.key === " ") e.preventDefault();
  });

  // Keep focus on the button while the list is used.
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("pointermove", (e) => {
    const index = options.indexOf((e.target as HTMLElement).closest("li") as HTMLLIElement);
    if (index >= 0 && index !== active) highlight(index, false);
  });
  list.addEventListener("click", (e) => {
    const index = options.indexOf((e.target as HTMLElement).closest("li") as HTMLLIElement);
    if (index >= 0) choose(index);
  });

  button.addEventListener("blur", close);
  document.addEventListener("pointerdown", (e) => {
    if (isOpen() && !wrap.contains(e.target as Node)) close();
  });

  // The label focuses the field, as it does for a native select.
  label.addEventListener("click", (e) => {
    e.preventDefault();
    button.focus();
  });

  (select.form ?? select).addEventListener("change", sync);
  // The browser may restore earlier choices when the visitor comes back.
  window.addEventListener("pageshow", sync);

  select.hidden = true;
  wrap.prepend(button);
  sync();
}

for (const wrap of document.querySelectorAll<HTMLElement>("[data-select]")) enhance(wrap);
