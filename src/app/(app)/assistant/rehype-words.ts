/**
 * Rehype plugin: wraps each word of the answer in <span class="aw"> so new words fade in
 * as they arrive. With `stagger`, words get increasing delays (a quick typed-out reveal).
 * Code is left alone.
 */
type Node = { type: string; tagName?: string; value?: string; children?: Node[]; properties?: Record<string, unknown> };

const SKIP = new Set(['code', 'pre']);

export function rehypeWords(opts: { stagger?: boolean } = {}) {
  return (tree: Node) => {
    let total = 0;
    const count = (n: Node) => {
      if (n.type === 'element' && SKIP.has(n.tagName!)) return;
      if (n.type === 'text') total += (n.value!.match(/\S+/g) ?? []).length;
      n.children?.forEach(count);
    };
    if (opts.stagger) count(tree);
    // Whole answer reveals in at most ~1.3s however long it is.
    const step = opts.stagger ? Math.min(18, 1300 / Math.max(1, total)) : 0;
    let i = 0;
    const walk = (n: Node) => {
      if (!n.children) return;
      if (n.type === 'element' && SKIP.has(n.tagName!)) return;
      const out: Node[] = [];
      for (const c of n.children) {
        if (c.type !== 'text') { walk(c); out.push(c); continue; }
        for (const part of c.value!.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { out.push({ type: 'text', value: part }); continue; }
          const props: Record<string, unknown> = { className: ['aw'] };
          if (step) props.style = `--d:${Math.round(i * step)}ms`;
          out.push({ type: 'element', tagName: 'span', properties: props, children: [{ type: 'text', value: part }] });
          i++;
        }
      }
      n.children = out;
    };
    walk(tree);
  };
}
