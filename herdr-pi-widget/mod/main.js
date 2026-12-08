// Widget panel. Shows widgets/<name>/state.json. Applies nothing unless you click or press a key.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, hc, theme, props, readTextFile, writeTextFile, nextCommand, checking, agents } from "herdr";

// Tag -> theme color name. widget.json "colors": {"tag": "theme-name or #hex"} overrides.
const TAG_COLORS = {
  waiting: "blocked", blocked: "blocked", risky: "ansi1", error: "ansi1", failed: "ansi1", high: "ansi1",
  working: "working", running: "working", doing: "working", medium: "ansi3", warn: "ansi3",
  done: "done", ok: "ansi2", good: "ansi2", low: "ansi2", idle: "idle", unknown: "unknown",
};
const join = (...p) => p.join("/").replace(/\/+/g, "/");

export default class Widget extends View {
  init(_p, cx) {
    this.p = { name: "(check)", mode: "live", ...(props() ?? {}) };
    this.dir = join(this.p.root, "widgets", this.p.name);
    this.handle = cx.focus_handle();
    this.state = null; this.spec = null; this.sel = 0; this.ov = {}; this.msg = ""; this.busy = false;
    if (checking() || !this.p.root) return;
    cx.spawn(async (cx) => {
      this.spec = JSON.parse((await readTextFile(join(this.dir, "widget.json"))) ?? "{}");
      await this.load(cx);
      this.refresh(cx);
      const every = (this.spec.refresh_seconds ?? 0) * 1000;
      if (every > 0) cx.timer.every(every, (cx) => this.refresh(cx));
      cx.timer.every(3000, (cx) => this.load(cx)); // pick up state.json written by /widget refresh
      for (;;) { const c = await nextCommand(); if (c === "focus") this.handle.focus(); cx.notify(); }
    });
  }

  async load(cx) {
    const t = await readTextFile(join(this.dir, "state.json"));
    if (t == null) return;
    if (t === this.raw) return;
    this.raw = t;
    try { this.state = JSON.parse(t); } catch { return; }
    this.sel = Math.min(this.sel, Math.max(0, (this.state.items?.length ?? 1) - 1));
    cx.notify();
  }

  // Main's status or last change moved (new prompt, answer done): refresh soon, at most every 10 s.
  watchMain(cx) {
    const a = agents().find((x) => x.address === this.p.main);
    const key = a ? `${a.status}:${a.since}` : null;
    if (this.mainKey === undefined) { this.mainKey = key; return; }
    if (key === this.mainKey) return;
    this.mainKey = key;
    if (this.pending) return;
    this.pending = true;
    const wait = Math.max(1500, 10000 - (Date.now() - (this.lastRefresh ?? 0)));
    cx.timer.after(wait, (cx) => { this.pending = false; this.refresh(cx); });
  }

  refresh(cx) {
    if (this.busy) return;
    this.lastRefresh = Date.now();
    this.busy = true; this.msg = ""; cx.notify();
    cx.spawn(async (cx) => {
      const args = [join(this.p.kit, "widget.mjs"), "refresh", this.p.name];
      if (this.p.mode === "sample") args.push("--sample");
      if (this.p.main) args.push(`--main=${this.p.main}`);
      try { await exec("node", args, { cwd: this.p.root, timeout: 240000 }); }
      catch (e) { this.msg = "refresh failed: " + e; }
      this.busy = false;
      await this.load(cx);
      cx.notify();
    });
  }

  tagColor(tag, t) {
    if (!tag) return t.border;
    const k = String(tag).toLowerCase();
    const name = this.spec?.colors?.[tag] ?? this.spec?.colors?.[k] ?? TAG_COLORS[k];
    if (!name) return t.muted;
    return name.startsWith("#") ? name : (t[name] ?? t.muted);
  }

  items() { return this.state?.items ?? []; }
  key(it) { return String(it.id ?? it.title); }
  // doing = open by default; the user click overrides until the tag changes
  isOpen(it) { const o = this.ov[this.key(it)]; return o && o.tag === it.tag ? o.open : it.tag === "doing"; }
  toggle(it) { this.ov[this.key(it)] = { tag: it.tag, open: !this.isOpen(it) }; }
  actions() { return this.spec?.actions ?? []; }

  // Only called from a click or key press.
  act(action, cx) {
    const item = this.items()[this.sel];
    if (!item) return;
    cx.spawn(async (cx) => {
      try {
        if (action.kind === "message") {
          if (!item.message) throw new Error("this item has no message");
          await hc(["send", this.p.main, item.message]);
          this.msg = `Sent to Main: ${item.message.slice(0, 60)}`;
        } else if (action.kind === "write") {
          const file = action.file || item.file;
          const content = action.contentField ? item[action.contentField] : (action.content != null ? action.content : item.content);
          if (!file || content == null) throw new Error("this item has no file change");
          const full = file.startsWith("/") ? file : join(this.p.root, file);
          if (!full.startsWith(this.p.root + "/") || full.includes("..")) throw new Error("file is outside the project");
          const cur = await readTextFile(full);
          await writeTextFile(full, content, cur);
          this.msg = `Wrote ${file}`;
        } else if (action.kind === "open") {
          const target = item.url ?? item.file;
          if (!target) throw new Error("this item has nothing to open");
          await exec("open", [target.startsWith("http") || target.startsWith("/") ? target : join(this.p.root, target)]);
          this.msg = `Opened ${target}`;
        }
      } catch (e) { this.msg = `${action.label} failed: ${e.message ?? e}`; }
      cx.notify();
    });
  }

  onKey(e, cx) {
    const n = this.items().length;
    if (e.key === "down" || e.key === "j") this.sel = Math.min(n - 1, this.sel + 1);
    else if (e.key === "up" || e.key === "k") this.sel = Math.max(0, this.sel - 1);
    else if (e.key === "r") return this.refresh(cx);
    else if (e.key === "space" || e.key === " " || e.key === "e") { const it = this.items()[this.sel]; if (it) this.toggle(it); }
    else {
      const a = this.actions().find((a) => a.key === e.key) ?? (e.key === "enter" ? this.actions()[0] : null);
      if (a) this.act(a, cx);
      else return;
    }
    cx.stop_propagation(); cx.notify();
  }

  render(cx) {
    if (this.spec) this.watchMain(cx);
    const t = theme(), items = this.items(), s = this.state;
    const age = s ? new Date(s.at).toLocaleTimeString() : "never";
    const keyLegend = (a) => h_flex().gap(4).child(div().px(5).rounded(4).bg(t.raised).child(a.key)).child(div().text_color(t.muted).child(a.label));
    const button = (a) => div().id(`act-${a.id}`).px(8).py(3).rounded(5).bg(t.solid).text_color(t.solid_foreground).cursor_pointer()
      .on_click((_e, cx) => this.act(a, cx)).child(`${a.label} (${a.key})`);
    return v_flex().id("widget").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .track_focus(this.handle).on_key_down((e, cx) => this.onKey(e, cx))
      .on_click(() => this.handle.focus())
      .child(h_flex().h(36).flex_none().px(12).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().child(this.p.name))
        .child(div().px(5).rounded(4).border_1().border_color(t.border).text_size(10).text_color(t.muted).child(s?.mode ?? this.p.mode))
        .child(div().flex_1())
        .child(div().text_size(11).text_color(this.busy ? t.working : t.dim).child(this.busy ? "refreshing…" : `${items.length} items · ${age}`)))
      .child(v_flex().id("widget-list").flex_1().min_h(0).overflow_y_scroll().p(6).gap(2)
        .when(s?.status === "error", (el) => el.child(div().p(8).text_color(t.blocked).child(s.error)))
        .when(!s && !this.busy, (el) => el.child(div().p(8).text_color(t.dim).child("No data yet. Press r.")))
        .when(s?.status === "ok" && !items.length, (el) => el.child(div().p(8).text_color(t.dim).child("Nothing to show.")))
        .children(items.map((it, i) => { const c = this.tagColor(it.tag, t); return v_flex().id(`it-${i}`).px(8).py(5).gap(1).rounded(6).cursor_pointer().border_l(3).border_color(c)
          .when(i === this.sel, (el) => el.bg(t.selected)).hover((st) => st.bg(t.hover))
          .on_click((_e, cx) => { this.sel = i; this.toggle(it); this.handle.focus(); cx.notify(); })
          .child(h_flex().gap(6).items_center()
            .child(div().w(10).flex_none().text_size(10).text_color(t.dim).child(this.isOpen(it) ? "▾" : "▸"))
            .when(!!it.tag, (el) => el.child(div().px(5).rounded(3).border_1().border_color(c).text_size(10).text_color(c).font_semibold().child(it.tag)))
            .child(div().flex_1().min_w(0).truncate().font_medium().child(it.title)))
          .when(!!it.detail && this.isOpen(it), (el) => el.child(div().text_size(12).text_color(t.muted).child(it.detail))); })))
      .child(v_flex().flex_none().gap(6).p(10).border_t(1).border_color(t.border)
        .child(h_flex().gap(6).children(this.actions().map(button)).child(div().id("act-refresh").px(8).py(3).rounded(5).border_1().border_color(t.border).cursor_pointer().on_click((_e, cx) => this.refresh(cx)).child("Refresh (r)")))
        .child(h_flex().gap(12).text_size(11).child(div().text_color(t.dim).child("↑↓ select"))
          .child(keyLegend({ key: "space", label: "expand" }))
          .children(this.actions().map(keyLegend))
          .child(keyLegend({ key: "r", label: this.p.mode === "sample" ? "refresh (from sample)" : "refresh" })))
        .when(!!this.msg, (el) => el.child(div().text_size(11).text_color(t.accent).child(this.msg))));
  }
}
