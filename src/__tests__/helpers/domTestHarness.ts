/**
 * @file src/__tests__/helpers/domTestHarness.ts
 * @description Micro-harnais DOM pur TypeScript (Option 1A, 0 paquet npm)
 *   simulant document/window/history pour les tests Node (tsx --test) de la Tranche 3.2.
 */

export class MockEvent {
  target: any = null;
  currentTarget: any = null;
  defaultPrevented = false;
  propagationStopped = false;
  readonly bubbles: boolean;
  readonly cancelable: boolean;

  constructor(public readonly type: string, init?: { bubbles?: boolean; cancelable?: boolean } & Record<string, any>) {
    this.bubbles = Boolean(init?.bubbles);
    this.cancelable = Boolean(init?.cancelable);
    if (init) {
      Object.assign(this, init);
    }
  }

  preventDefault(): void {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopPropagation(): void {
    this.propagationStopped = true;
  }
  stopImmediatePropagation(): void {
    this.propagationStopped = true;
  }
}

export class MockCustomEvent<T = any> extends MockEvent {
  readonly detail: T;
  constructor(type: string, init?: { detail?: T; bubbles?: boolean; cancelable?: boolean } & Record<string, any>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
}

export abstract class MockNode {
  abstract readonly nodeType: number;
  abstract readonly nodeName: string;
  parentNode: MockNode | null = null;
  readonly childNodes: MockNode[] = [];
  protected readonly _listeners = new Map<string, Set<(ev: any) => void>>();
  protected readonly _listenerOptions = new Map<string, Map<(ev: any) => void, AddEventListenerOptions | boolean | undefined>>();

  get textContent(): string {
    return this.childNodes.map((n) => n.textContent).join('');
  }
  set textContent(text: string) {
    this.childNodes.length = 0;
    if (text.length > 0) {
      this.appendChild(new MockTextNode(text));
    }
  }

  get isConnected(): boolean {
    let curr: MockNode | null = this;
    let steps = 0;
    while (curr && steps < 500) {
      if (curr.nodeType === 9) return true;
      curr = curr.parentNode;
      steps += 1;
    }
    return false;
  }

  private _wouldCreateCycle(child: MockNode): boolean {
    let curr: MockNode | null = this;
    let steps = 0;
    while (curr && steps < 500) {
      if (curr === child) return true;
      curr = curr.parentNode;
      steps += 1;
    }
    return false;
  }

  appendChild<T extends MockNode>(child: T): T {
    if (child.nodeType === 11) {
      const frag = child as unknown as MockDocumentFragment;
      for (const c of [...frag.childNodes]) this.appendChild(c);
      return child;
    }
    if (this._wouldCreateCycle(child)) {
      throw new Error('HierarchyRequestError: cycle DOM détecté dans appendChild');
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  removeChild<T extends MockNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  insertBefore<T extends MockNode>(newNode: T, refNode: MockNode | null): T {
    if (!refNode) return this.appendChild(newNode);
    if (newNode.nodeType === 11) {
      const frag = newNode as unknown as MockDocumentFragment;
      for (const c of [...frag.childNodes]) this.insertBefore(c, refNode);
      return newNode;
    }
    if (this._wouldCreateCycle(newNode)) {
      throw new Error('HierarchyRequestError: cycle DOM détecté dans insertBefore');
    }
    if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
    const idx = this.childNodes.indexOf(refNode);
    if (idx !== -1) {
      newNode.parentNode = this;
      this.childNodes.splice(idx, 0, newNode);
    } else {
      this.appendChild(newNode);
    }
    return newNode;
  }

  replaceChildren(...nodes: (MockNode | string)[]): void {
    while (this.childNodes.length > 0) {
      this.removeChild(this.childNodes[0]);
    }
    for (const n of nodes) {
      this.appendChild(typeof n === 'string' ? new MockTextNode(n) : n);
    }
  }

  remove(): void {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  addEventListener(type: string, listener: (ev: any) => void, options?: AddEventListenerOptions | boolean): void {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type)!.add(listener);
    if (!this._listenerOptions.has(type)) this._listenerOptions.set(type, new Map());
    this._listenerOptions.get(type)!.set(listener, options);
  }

  removeEventListener(type: string, listener: (ev: any) => void): void {
    this._listeners.get(type)?.delete(listener);
    this._listenerOptions.get(type)?.delete(listener);
  }

  getEventListenerOptions(type: string): Array<AddEventListenerOptions | boolean | undefined> {
    const map = this._listenerOptions.get(type);
    return map ? Array.from(map.values()) : [];
  }

  dispatchEvent(event: MockEvent): boolean {
    event.target = this;
    event.currentTarget = this;
    const set = this._listeners.get(event.type);
    if (set) {
      for (const cb of [...set]) cb(event);
    }
    return !event.defaultPrevented;
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `<${this.nodeName}>`;
  }
}

export class MockTextNode extends MockNode {
  readonly nodeType = 3;
  readonly nodeName = '#text';
  constructor(private _text: string) {
    super();
  }
  override get textContent(): string {
    return this._text;
  }
  override set textContent(val: string) {
    this._text = val;
  }
}

export class MockDocumentFragment extends MockNode {
  readonly nodeType = 11;
  readonly nodeName = '#document-fragment';
  get children(): MockElement[] {
    return this.childNodes.filter((n) => n.nodeType === 1) as MockElement[];
  }
}

class MockClassList {
  constructor(private readonly _el: MockElement) {}
  private _tokens(): Set<string> {
    const raw = this._el.getAttribute('class') || '';
    return new Set(raw.trim().split(/\s+/).filter(Boolean));
  }
  private _save(set: Set<string>): void {
    this._el.setAttribute('class', Array.from(set).join(' '));
  }
  add(...tokens: string[]): void {
    const set = this._tokens();
    for (const t of tokens) if (t) set.add(t);
    this._save(set);
  }
  remove(...tokens: string[]): void {
    const set = this._tokens();
    for (const t of tokens) set.delete(t);
    this._save(set);
  }
  toggle(token: string, force?: boolean): boolean {
    const set = this._tokens();
    const has = set.has(token);
    const should = force !== undefined ? force : !has;
    if (should) set.add(token); else set.delete(token);
    this._save(set);
    return should;
  }
  contains(token: string): boolean {
    return this._tokens().has(token);
  }
  toString(): string {
    return this._el.getAttribute('class') || '';
  }
}

export class MockCSSStyleDeclaration {
  private readonly _map = new Map<string, string>();
  setProperty(prop: string, val: string): void {
    if (!val) this._map.delete(prop.toLowerCase());
    else this._map.set(prop.toLowerCase(), String(val));
  }
  getPropertyValue(prop: string): string {
    return this._map.get(prop.toLowerCase()) ?? '';
  }
  removeProperty(prop: string): string {
    const prev = this.getPropertyValue(prop);
    this._map.delete(prop.toLowerCase());
    return prev;
  }
  get cssText(): string {
    return Array.from(this._map.entries()).map(([k, v]) => `${k}: ${v};`).join(' ');
  }
  set cssText(val: string) {
    this._map.clear();
    for (const d of val.split(';')) {
      const idx = d.indexOf(':');
      if (idx > 0) this.setProperty(d.slice(0, idx).trim(), d.slice(idx + 1).trim());
    }
  }
}

function createStyleProxy(decl: MockCSSStyleDeclaration): any {
  return new Proxy(decl, {
    get(target, prop: string | symbol) {
      if (typeof prop === 'string') {
        if (prop === 'then') return undefined;
        if (prop in target || typeof (target as any)[prop] === 'function') {
          return (target as any)[prop];
        }
        const kebab = prop.startsWith('--') ? prop : prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        return target.getPropertyValue(kebab);
      }
      return (target as any)[prop];
    },
    set(target, prop: string | symbol, val: any) {
      if (typeof prop === 'string') {
        if (prop === 'cssText') {
          target.cssText = String(val);
          return true;
        }
        const kebab = prop.startsWith('--') ? prop : prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        target.setProperty(kebab, String(val));
        return true;
      }
      return true;
    },
  });
}

function matchSingle(el: MockElement, sel: string): boolean {
  let s = sel.trim();
  if (!s || s === '*') return true;
  const attrRe = /\[([a-zA-Z0-9_-]+)(?:=([\'"]?)(.*?)\2)?\]/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(s)) !== null) {
    if (!el.hasAttribute(m[1])) return false;
    if (m[3] !== undefined && el.getAttribute(m[1]) !== m[3]) return false;
  }
  s = s.replace(attrRe, '');
  const classRe = /\.([a-zA-Z0-9_-]+)/g;
  while ((m = classRe.exec(s)) !== null) {
    if (!el.classList.contains(m[1])) return false;
  }
  s = s.replace(classRe, '');
  const idRe = /#([a-zA-Z0-9_-]+)/g;
  while ((m = idRe.exec(s)) !== null) {
    if (el.id !== m[1]) return false;
  }
  s = s.replace(idRe, '').trim();
  if (s && s.toUpperCase() !== el.tagName) return false;
  return true;
}

function queryAll(root: MockNode, sel: string): MockElement[] {
  if (sel.includes(',')) {
    const res: MockElement[] = [];
    const seen = new Set<MockElement>();
    for (const sub of sel.split(',').map((p) => p.trim())) {
      for (const el of queryAll(root, sub)) {
        if (!seen.has(el)) { seen.add(el); res.push(el); }
      }
    }
    return res;
  }
  const tokens = sel.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  let current: MockElement[] = [];
  const walk = (node: MockNode, tok: string, out: MockElement[]) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 1) {
        const el = c as MockElement;
        if (matchSingle(el, tok)) out.push(el);
        walk(el, tok, out);
      }
    }
  };
  walk(root, tokens[0], current);

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    const nextMatches: MockElement[] = [];
    const seen = new Set<MockElement>();
    for (const parent of current) {
      const subWalk = (node: MockNode) => {
        for (const c of node.childNodes) {
          if (c.nodeType === 1) {
            const el = c as MockElement;
            if (matchSingle(el, tok) && !seen.has(el)) {
              seen.add(el);
              nextMatches.push(el);
            }
            subWalk(el);
          }
        }
      };
      subWalk(parent);
    }
    current = nextMatches;
  }
  return current;
}

export class MockElement extends MockNode {
  readonly nodeType = 1;
  readonly tagName: string;
  readonly nodeName: string;
  readonly attributes = new Map<string, string>();
  readonly classList: MockClassList;
  readonly dataset: Record<string, string | undefined>;
  readonly style: MockCSSStyleDeclaration & Record<string, any>;
  value = '';
  checked = false;
  disabled = false;
  type = '';
  name = '';
  tabIndex = 0;
  ownerDocument: MockDocument | null = null;

  constructor(tagName: string, ownerDoc: MockDocument | null = null) {
    super();
    this.tagName = tagName.toUpperCase();
    this.nodeName = this.tagName;
    this.ownerDocument = ownerDoc;
    this.classList = new MockClassList(this);
    this.dataset = new Proxy({}, {
      get: (_, prop: string | symbol) => {
        if (typeof prop !== 'string' || prop === 'then') return undefined;
        const a = 'data-' + prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        return this.getAttribute(a) ?? undefined;
      },
      set: (_, prop: string | symbol, val: any) => {
        if (typeof prop !== 'string') return false;
        const a = 'data-' + prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        this.setAttribute(a, String(val));
        return true;
      },
      deleteProperty: (_, prop: string | symbol) => {
        if (typeof prop !== 'string') return false;
        const a = 'data-' + prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        this.removeAttribute(a);
        return true;
      },
    });
    this.style = createStyleProxy(new MockCSSStyleDeclaration());
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    const idPart = this.id ? `#${this.id}` : '';
    const clsPart = this.className ? `.${this.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `<MockElement ${this.tagName.toLowerCase()}${idPart}${clsPart}>`;
  }

  get id(): string { return this.getAttribute('id') || ''; }
  set id(val: string) { this.setAttribute('id', val); }

  get className(): string { return this.getAttribute('class') || ''; }
  set className(val: string) { this.setAttribute('class', val); }

  get parentElement(): MockElement | null {
    return this.parentNode && this.parentNode.nodeType === 1 ? (this.parentNode as MockElement) : null;
  }

  get children(): MockElement[] {
    return this.childNodes.filter((n) => n.nodeType === 1) as MockElement[];
  }

  get firstElementChild(): MockElement | null {
    for (const c of this.childNodes) {
      if (c.nodeType === 1) return c as MockElement;
    }
    return null;
  }

  get lastElementChild(): MockElement | null {
    for (let i = this.childNodes.length - 1; i >= 0; i -= 1) {
      if (this.childNodes[i].nodeType === 1) return this.childNodes[i] as MockElement;
    }
    return null;
  }

  get nextElementSibling(): MockElement | null {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes.filter((n) => n.nodeType === 1) as MockElement[];
    const idx = siblings.indexOf(this);
    return idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null;
  }

  get previousElementSibling(): MockElement | null {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes.filter((n) => n.nodeType === 1) as MockElement[];
    const idx = siblings.indexOf(this);
    return idx > 0 ? siblings[idx - 1] : null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name.toLowerCase(), String(value));
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name.toLowerCase()) ?? null;
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name.toLowerCase());
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name.toLowerCase());
  }

  querySelector(selector: string): MockElement | null {
    const res = queryAll(this, selector);
    return res[0] ?? null;
  }
  querySelectorAll(selector: string): MockElement[] {
    return queryAll(this, selector);
  }

  closest(selector: string): MockElement | null {
    const parts = selector.includes(',')
      ? selector.split(',').map((s) => s.trim()).filter(Boolean)
      : [selector];
    let curr: MockNode | null = this;
    let steps = 0;
    while (curr && steps < 500) {
      if (curr.nodeType === 1) {
        const el = curr as MockElement;
        if (parts.some((p) => matchSingle(el, p))) return el;
      }
      curr = curr.parentNode;
      steps += 1;
    }
    return null;
  }

  focus(): void {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }
  blur(): void {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = null;
    }
  }
  click(): void {
    this.dispatchEvent(new MockEvent('click', { bubbles: true, cancelable: true }));
  }

  get innerHTML(): string {
    return this.childNodes.map((c) => {
      if (c.nodeType === 3) return c.textContent;
      if (c.nodeType === 1) {
        const el = c as MockElement;
        const attrs = Array.from(el.attributes.entries()).map(([k, v]) => ` ${k}="${v}"`).join('');
        return `<${el.tagName.toLowerCase()}${attrs}>${el.innerHTML}</${el.tagName.toLowerCase()}>`;
      }
      return '';
    }).join('');
  }
  set innerHTML(html: string) {
    this.replaceChildren();
    if (!html) return;
    const tagRe = /<([a-zA-Z0-9_-]+)([^>]*)>(?:([\s\S]*?)<\/\1>)?/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    let parsedAny = false;
    while ((match = tagRe.exec(html)) !== null) {
      parsedAny = true;
      if (match.index > lastIdx) this.appendChild(new MockTextNode(html.slice(lastIdx, match.index)));
      const child = new MockElement(match[1], this.ownerDocument);
      const attrMatchRe = /([a-zA-Z0-9_-]+)(?:=["']([^"']*)["'])?/g;
      let am: RegExpExecArray | null;
      while ((am = attrMatchRe.exec(match[2])) !== null) child.setAttribute(am[1], am[2] ?? '');
      if (match[3]) child.innerHTML = match[3];
      this.appendChild(child);
      lastIdx = tagRe.lastIndex;
    }
    if (!parsedAny) this.textContent = html;
    else if (lastIdx < html.length) this.appendChild(new MockTextNode(html.slice(lastIdx)));
  }
}

export class MockDocument extends MockNode {
  readonly nodeType = 9;
  readonly nodeName = '#document';
  readonly documentElement: MockElement;
  readonly head: MockElement;
  readonly body: MockElement;
  activeElement: MockElement | null = null;

  constructor() {
    super();
    this.documentElement = new MockElement('html', this);
    this.head = new MockElement('head', this);
    this.body = new MockElement('body', this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
  }

  createElement(tagName: string): MockElement {
    return new MockElement(tagName, this);
  }
  createElementNS(_ns: string, tagName: string): MockElement {
    return new MockElement(tagName, this);
  }
  createTextNode(text: string): MockTextNode {
    return new MockTextNode(text);
  }
  createDocumentFragment(): MockDocumentFragment {
    return new MockDocumentFragment();
  }
  getElementById(id: string): MockElement | null {
    return this.querySelector(`#${id}`);
  }
  querySelector(selector: string): MockElement | null {
    return this.documentElement.querySelector(selector);
  }
  querySelectorAll(selector: string): MockElement[] {
    return this.documentElement.querySelectorAll(selector);
  }
}

export class MockLocalStorage {
  private readonly _map = new Map<string, string>();
  get length(): number { return this._map.size; }
  getItem(key: string): string | null { return this._map.get(String(key)) ?? null; }
  setItem(key: string, value: string): void { this._map.set(String(key), String(value)); }
  removeItem(key: string): void { this._map.delete(String(key)); }
  clear(): void { this._map.clear(); }
  key(idx: number): string | null { return Array.from(this._map.keys())[idx] ?? null; }
}

export class MockHistory {
  private _stack: Array<{ state: any; title: string; url: string }> = [];
  private _idx = 0;
  private readonly _async: boolean;
  constructor(private readonly _win: MockWindow, initialUrl = 'http://localhost/', asyncHistory = true) {
    this._async = asyncHistory;
    this._stack.push({ state: null, title: '', url: initialUrl });
  }
  get state(): any { return this._stack[this._idx]?.state ?? null; }
  get length(): number { return this._stack.length; }
  pushState(state: any, title: string, url?: string): void {
    this._stack = this._stack.slice(0, this._idx + 1);
    this._stack.push({ state, title, url: url ?? '' });
    this._idx = this._stack.length - 1;
  }
  replaceState(state: any, title: string, url?: string): void {
    this._stack[this._idx] = { state, title, url: url ?? '' };
  }
  back(): void { this.go(-1); }
  forward(): void { this.go(1); }
  go(delta: number): void {
    const apply = () => {
      const next = this._idx + delta;
      if (next >= 0 && next < this._stack.length) {
        this._idx = next;
        this._win.dispatchEvent(new MockEvent('popstate', { state: this.state }));
      }
    };
    if (this._async) queueMicrotask(apply);
    else apply();
  }
}

export class MockWindow {
  readonly document: MockDocument;
  readonly history: MockHistory;
  readonly localStorage: MockLocalStorage;
  private readonly _media = new Map<string, boolean>();
  private readonly _rafQueue = new Map<number, (time: number) => void>();
  private _rafId = 0;
  private _rafTime = 0;
  private readonly _listeners = new Map<string, Set<(ev: any) => void>>();

  constructor(url = 'http://localhost/', asyncHistory = true) {
    this.document = new MockDocument();
    this.history = new MockHistory(this, url, asyncHistory);
    this.localStorage = new MockLocalStorage();
  }

  setMediaMatch(query: string, matches: boolean): void {
    this._media.set(query.toLowerCase().replace(/\s+/g, ' '), matches);
  }

  matchMedia(query: string) {
    const norm = query.toLowerCase().replace(/\s+/g, ' ');
    const matches = this._media.get(norm) ?? false;
    const subs = new Set<(e: any) => void>();
    return {
      media: query,
      matches,
      addEventListener: (_: string, cb: any) => subs.add(cb),
      removeEventListener: (_: string, cb: any) => subs.delete(cb),
      addListener: (cb: any) => subs.add(cb),
      removeListener: (cb: any) => subs.delete(cb),
      dispatchEvent: (ev: any) => { subs.forEach((fn) => fn(ev)); return true; },
    };
  }

  requestAnimationFrame(cb: (time: number) => void): number {
    const id = ++this._rafId;
    this._rafQueue.set(id, cb);
    return id;
  }

  cancelAnimationFrame(id: number): void {
    this._rafQueue.delete(id);
  }

  flushRaf(ms = 16): void {
    this._rafTime += ms;
    const callbacks = Array.from(this._rafQueue.values());
    this._rafQueue.clear();
    for (const cb of callbacks) cb(this._rafTime);
  }

  addEventListener(type: string, listener: (ev: any) => void): void {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: (ev: any) => void): void {
    this._listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: MockEvent): boolean {
    event.target = this;
    event.currentTarget = this;
    const set = this._listeners.get(event.type);
    if (set) {
      for (const cb of [...set]) cb(event);
    }
    return !event.defaultPrevented;
  }

  dispose(): void {
    this._rafQueue.clear();
    this._listeners.clear();
    this._media.clear();
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `<MockWindow raf=${this._rafQueue.size}>`;
  }
}

export interface DomHarnessInstance {
  window: MockWindow;
  document: MockDocument;
  flushRaf: (ms?: number) => void;
  cleanup: () => void;
}

export function installDomHarness(options?: {
  url?: string;
  mediaMatches?: Record<string, boolean>;
  asyncHistory?: boolean;
}): DomHarnessInstance {
  const win = new MockWindow(options?.url, options?.asyncHistory ?? true);
  if (options?.mediaMatches) {
    for (const [k, v] of Object.entries(options.mediaMatches)) {
      win.setMediaMatch(k, v);
    }
  }
  const doc = win.document;
  const g = globalThis as any;
  const keys = [
    'window', 'document', 'localStorage', 'requestAnimationFrame',
    'cancelAnimationFrame', 'matchMedia', 'HTMLElement', 'Element',
    'Node', 'DocumentFragment', 'Event', 'CustomEvent',
  ];
  const origs = new Map<string, { desc?: PropertyDescriptor; exists: boolean }>();
  for (const k of keys) origs.set(k, { desc: Object.getOwnPropertyDescriptor(g, k), exists: k in g });

  g.window = win;
  g.document = doc;
  g.localStorage = win.localStorage;
  g.requestAnimationFrame = win.requestAnimationFrame.bind(win);
  g.cancelAnimationFrame = win.cancelAnimationFrame.bind(win);
  g.matchMedia = win.matchMedia.bind(win);
  g.HTMLElement = MockElement;
  g.Element = MockElement;
  g.Node = MockNode;
  g.DocumentFragment = MockDocumentFragment;
  g.Event = MockEvent;
  g.CustomEvent = MockCustomEvent;

  return {
    window: win,
    document: doc,
    flushRaf: win.flushRaf.bind(win),
    cleanup: () => {
      win.dispose();
      for (const [k, o] of origs.entries()) {
        if (o.exists && o.desc) Object.defineProperty(g, k, o.desc);
        else delete g[k];
      }
    },
  };
}
