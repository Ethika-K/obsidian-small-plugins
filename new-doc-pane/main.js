// 새 문서 받는 창 (New Doc Pane) — 2026-11-25
// 외부 스크립트(예: Claude Code 자동 열기 훅)가 obsidian://new-doc-pane?vault=<보관함>&file=<보관함 기준 경로> 로 부르거나
// OS가 파일을 Obsidian으로 넘기면 「받는 창」으로 지정한 탭 묶음에 새 탭으로 연다. 지금 작업하던 창의 탭·초점은 건드리지 않는다.
// - 지정: 받을 창의 탭 하나를 누른 뒤 명령 팔레트 「지금 창으로 지정」
// - 받는 창이 없으면(닫았거나 아직 지정 안 함) 새 창으로 띄우고 그걸 받는 창으로 삼는다
// - 이미 그 창에 열려 있는 파일이면 새로 열지 않고 그 탭으로 바꾼다
const obsidian = require("obsidian");
const { Plugin, Notice, TFile } = obsidian;

// UI 문구 — Obsidian 언어나 시스템 언어가 한국어면 한국어, 그 밖에는 영어
const LANG = [typeof obsidian.getLanguage === "function" ? obsidian.getLanguage() : window.localStorage.getItem("language"), navigator.language]
  .some((l) => /^ko/i.test(l || "")) ? "ko" : "en";
const STR = {
  en: {
    setTarget: "Set current pane as target",
    revealTarget: "Reveal target pane",
    noPane: "No pane to set — click a document tab (not the sidebar) first",
    main: "main window",
    popout: "popout window",
    targetSet: (where, tab) => `Target pane set — ${where} · tab group of "${tab}"`,
    noTarget: "No target pane yet",
    fileNotFound: (rel) => `New Doc Pane: file not found — ${rel}`,
    openedPopout: "Opened the target pane in a new window — run \"Set current pane as target\" in another pane to change it",
  },
  ko: {
    setTarget: "지금 창으로 지정",
    revealTarget: "받는 창 보기",
    noPane: "지정할 창이 없어요 — 문서 탭(사이드바 말고)을 먼저 눌러 주세요",
    main: "메인 창",
    popout: "띄운 창",
    targetSet: (where, tab) => `새 문서 받는 창 지정 — ${where} · 「${tab}」 탭 묶음`,
    noTarget: "받는 창이 아직 없어요",
    fileNotFound: (rel) => `새 문서 받는 창: 파일을 찾지 못함 — ${rel}`,
    openedPopout: "새 문서 받는 창을 새 창으로 띄웠어요 — 다른 창을 쓰려면 그 창에서 「지금 창으로 지정」",
  },
};
const T = STR[LANG] || STR.en;

module.exports = class NewDocPane extends Plugin {
  async onload() {
    this.data = Object.assign({ targetLeafId: null }, await this.loadData());

    this.addCommand({
      id: "set-target",
      name: T.setTarget,
      callback: () => {
        // 0.1.1: 따로 띄운 창(팝아웃)에서 실행해도 그 창의 탭을 잡도록 activeLeaf를 먼저 본다
        // (0.1.0은 getMostRecentLeaf(rootSplit)라 메인 창의 마지막 탭만 잡혔다)
        const ws = this.app.workspace;
        const leaf = ws.activeLeaf || ws.getMostRecentLeaf();
        if (!leaf || !this.inMainArea(leaf)) return new Notice(T.noPane);
        this.setTarget(leaf);
        // 0.1.4: 무엇이 지정됐는지 보이게 — 위치(메인/띄운 창)와 탭 이름
        const where = leaf.getContainer && leaf.getContainer() !== ws.rootSplit ? T.popout : T.main;
        new Notice(T.targetSet(where, leaf.getDisplayText()), 6000);
      },
    });

    this.addCommand({
      id: "reveal-target",
      name: T.revealTarget,
      callback: () => {
        const leaf = this.targetLeaf();
        if (!leaf) return new Notice(T.noTarget);
        this.app.workspace.setActiveLeaf(leaf, { focus: true });
      },
    });

    // 0.1.6: 보관함 밖 파일(다른 작업실 세션이 만든 md)은 TFile이 없어 직접 못 연다 — Obsidian이 OS에서 넘겨받은
    // 파일을 '활성 탭'에 여는 성질을 이용해, 훅이 step=prepare(받는 창에 빈 탭 만들고 활성화) → 파일 넘기기
    // → step=restore(보던 탭으로 초점 복귀) 순으로 부른다 (11-30 — 다른 세션 md가 보던 창에 열리던 문제)
    this.registerObsidianProtocolHandler("new-doc-pane", (params) => {
      if (params.step === "prepare") return this.prepareExternal();
      if (params.step === "restore") return this.restoreExternal();
      return this.openInTarget(params.file);
    });

    // 0.1.7: OS가 넘긴 파일(Orca 「기본 앱으로 열기」·탐색기 더블클릭·훅의 startfile)은 전부 window.OBS_OPEN_FILE로
    // 들어온다(Obsidian 1.15.1 app.js registerOpenFileHandler — 원래는 보던 창 활성 탭에 연다). 이걸 감싸 받는 창
    // 새 탭으로 보낸다. 보관함 안은 resolveFilePath, 밖은 "file:" 가상 파일 — 원래 구현과 같은 해석 (11-30)
    // 0.1.8: Obsidian 시작 시 플러그인 로드 '뒤에' 앱이 OBS_OPEN_FILE을 다시 대입해 감싼 게 사라졌다(11-30 실측 —
    // 재시작 후 활성 탭을 대체). 대입을 setter로 받아 원래 함수로만 보관하고, 읽을 땐 늘 감싼 함수를 돌려준다.
    let origOpen = window.OBS_OPEN_FILE;
    const wrapped = (p) => {
      try {
        const { vault, viewRegistry } = this.app;
        const file = vault.resolveFilePath(p) || vault.getFileByPath("file:" + p);
        if (file && viewRegistry.getTypeByExtension(file.extension)) {
          return this.openFileInTarget(file);
        }
      } catch (e) { console.error("[new-doc-pane] failed to intercept OS file open — falling back", e); }
      if (typeof origOpen === "function") return origOpen(p);
    };
    Object.defineProperty(window, "OBS_OPEN_FILE", {
      configurable: true,
      get: () => (typeof origOpen === "function" ? wrapped : origOpen),
      set: (v) => { if (v !== wrapped) origOpen = v; },
    });
    this.register(() => {
      delete window.OBS_OPEN_FILE;
      window.OBS_OPEN_FILE = origOpen;
    });

    // 0.1.11: 목록 감시 — 외부 스크립트가 플러그인 폴더의 open-queue.txt에 보관함 기준 경로(0.1.12부터 밖 파일은 C:/… 전체 경로)를 한 줄씩 적으면 열어 준다.
    // obsidian:// 주소나 OS 파일 넘기기는 Obsidian 창을 앞으로 끌어와 다른 앱의 초점을 뺏지만, 이 길은 창을 깨우지 않는다 (12-11)
    this.queuePath = `${this.manifest.dir}/open-queue.txt`;
    this.registerInterval(window.setInterval(() => this.drainQueue(), 700));

    // 0.1.4: 받는 창 탭 줄에 주황 선 표시 — 창 배치가 바뀔 때마다 다시 칠한다
    this.app.workspace.onLayoutReady(() => this.markTarget());
    this.registerEvent(this.app.workspace.on("layout-change", () => this.markTarget()));
    this.register(() => document.querySelectorAll(".ndp-target").forEach((el) => el.classList.remove("ndp-target")));
  }

  async drainQueue() {
    if (this.draining) return;
    this.draining = true;
    try {
      const adapter = this.app.vault.adapter;
      // 방금 만든 파일은 보관함 색인에 늦게 잡힐 수 있어, 못 찾은 경로는 몇 번 더 기다린다(최대 약 5초)
      const pending = this.pendingQueue || (this.pendingQueue = new Map());
      if (await adapter.exists(this.queuePath)) {
        const text = await adapter.read(this.queuePath);
        await adapter.remove(this.queuePath);
        for (const line of text.split(/\r?\n/)) {
          const rel = line.trim().replace(/\\/g, "/");
          if (rel && !pending.has(rel)) pending.set(rel, 0);
        }
      }
      for (const [rel, tries] of [...pending]) {
        // 0.1.12: 전체 경로(C:/…)면 보관함 밖 파일 — Obsidian의 외부 파일 처리("file:" 접두사, OS 파일 넘기기와 같은 해석)로 연다
        const file = /^[A-Za-z]:\//.test(rel)
          ? this.app.vault.resolveFilePath(rel) || this.app.vault.getFileByPath("file:" + rel)
          : this.app.vault.getAbstractFileByPath(rel);
        if (file instanceof TFile) {
          pending.delete(rel);
          await this.openFileInTarget(file);
        } else if (tries >= 7) {
          pending.delete(rel);
          new Notice(T.fileNotFound(rel));
        } else pending.set(rel, tries + 1);
      }
    } catch (e) {
      console.error("[new-doc-pane] open-queue failed", e);
    } finally {
      this.draining = false;
    }
  }

  markTarget() {
    const leaf = this.targetLeaf();
    const el = leaf && leaf.parent && leaf.parent.containerEl;
    const docs = new Set([document]);
    this.app.workspace.iterateAllLeaves((l) => { if (l.view && l.view.containerEl) docs.add(l.view.containerEl.ownerDocument); });
    docs.forEach((d) => d.querySelectorAll(".ndp-target").forEach((x) => { if (x !== el) x.classList.remove("ndp-target"); }));
    if (el) el.classList.add("ndp-target");
  }

  // 0.1.3: 탭 하나가 아니라 그 탭이 든 탭 묶음(창)을 기억한다 — 받는 창의 탭을 닫아도 남은 탭으로 찾는다
  setTarget(leaf) {
    this.data.targetLeafId = leaf.id;
    this.data.targetGroupId = leaf.parent ? leaf.parent.id : null;
    this.saveData(this.data);
    this.markTarget();
  }

  targetLeaf() {
    const ws = this.app.workspace;
    // 가운데 영역이나 따로 띄운 창 안에 있어야 받는 창으로 쓴다 — 사이드바로 옮겨졌으면 무효
    const leaf = this.data.targetLeafId ? ws.getLeafById(this.data.targetLeafId) : null;
    if (leaf && this.inMainArea(leaf)) return leaf;
    const gid = this.data.targetGroupId;
    if (!gid) return null;
    let found = null;
    ws.iterateAllLeaves((l) => {
      if (!found && l.parent && l.parent.id === gid && this.inMainArea(l)) found = l;
    });
    return found;
  }

  inMainArea(leaf) {
    const root = leaf.getRoot();
    return root !== this.app.workspace.leftSplit && root !== this.app.workspace.rightSplit;
  }

  async openInTarget(rel) {
    if (!rel) return;
    const file = this.app.vault.getAbstractFileByPath(decodeURIComponent(rel).replace(/\\/g, "/"));
    if (!(file instanceof TFile)) return new Notice(T.fileNotFound(rel));
    return this.openFileInTarget(file);
  }

  async openFileInTarget(file) {
    const ws = this.app.workspace;
    // 0.1.2: 탭 전환·창 이동이 초점을 받는 창으로 끌고 가므로(11-25 실측) 보던 탭을 기억했다가 돌려준다
    const prev = ws.activeLeaf;
    const restore = () => {
      if (prev && prev !== ws.activeLeaf && this.inMainArea(prev)) ws.setActiveLeaf(prev, { focus: true });
    };
    let anchor = this.targetLeaf();
    let leaf;

    if (anchor && anchor.view && anchor.view.getViewType() === "empty") {
      // 받는 창이 빈 탭(New tab)이면 새 탭을 더하지 않고 그 자리에 연다
      leaf = anchor;
    } else if (anchor) {
      const parent = anchor.parent;
      const existing = parent.children.find((l) => l.view && l.view.file && l.view.file.path === file.path);
      if (existing) {
        this.selectTab(parent, existing);
        this.setTarget(existing);
        restore();
        return;
      }
      leaf = ws.createLeafInParent(parent, parent.children.length);
    } else {
      // 0.1.5: 받는 창이 없으면 새 창으로 띄워 그 창을 받는 창으로 삼는다(11-25 — 보던 창 옆을 나누면 화면이 흐트러짐)
      leaf = ws.openPopoutLeaf();
      new Notice(T.openedPopout);
    }

    await leaf.openFile(file, { active: false });
    this.selectTab(leaf.parent, leaf);
    this.setTarget(leaf);
    restore();
    setTimeout(restore, 150); // 창 전환이 한 박자 늦게 초점을 가져가는 경우 대비
  }

  // 0.1.6: 보관함 밖 파일을 받을 빈 탭을 받는 창에 만들고 활성 탭으로 삼는다. 보던 탭은 restoreExternal이 돌려준다.
  prepareExternal() {
    const ws = this.app.workspace;
    const prev = ws.activeLeaf;
    this.pendingPrev = prev && this.inMainArea(prev) ? prev : null;
    const anchor = this.targetLeaf();
    let leaf;
    if (anchor && anchor.view && anchor.view.getViewType() === "empty") leaf = anchor;
    else if (anchor) leaf = ws.createLeafInParent(anchor.parent, anchor.parent.children.length);
    else {
      leaf = ws.openPopoutLeaf();
      new Notice(T.openedPopout);
    }
    this.selectTab(leaf.parent, leaf);
    ws.setActiveLeaf(leaf, { focus: true });
    this.setTarget(leaf);
  }

  restoreExternal() {
    const ws = this.app.workspace;
    const prev = this.pendingPrev;
    this.pendingPrev = null;
    const now = ws.activeLeaf;
    // 0.1.9: 받는 창 탭 묶음 안의 탭일 때만 지정을 갱신한다 — OS 파일 넘기기가 메인 창으로 초점을 끌고 가면
    // 그 창의 탭이 activeLeaf가 되어 받는 창(주황 선)이 보던 창으로 넘어갔다 (11-30)
    if (now && this.inMainArea(now) && now.view && now.view.getViewType() !== "empty"
        && now.parent && now.parent.id === this.data.targetGroupId) this.setTarget(now);
    if (prev && prev !== now && this.inMainArea(prev)) ws.setActiveLeaf(prev, { focus: true });
  }

  // 초점은 옮기지 않고, 받는 창 안에서 보이는 탭만 바꾼다
  selectTab(parent, leaf) {
    if (parent && typeof parent.selectTab === "function") parent.selectTab(leaf);
  }
};
