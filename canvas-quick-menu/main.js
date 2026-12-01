const obsidian = require('obsidian');
const { Plugin } = obsidian;

// Obsidian 언어나 시스템 언어가 한국어면 ko 제목, 그 밖에는 en 제목
const LANG = [typeof obsidian.getLanguage === 'function' ? obsidian.getLanguage() : window.localStorage.getItem('language'), navigator.language]
  .some((l) => /^ko/i.test(l || '')) ? 'ko' : 'en';

// 우클릭 메뉴에 넣을 명령 — 항목을 더하려면 여기에 한 줄 추가.
// command = 명령 ID (설정 → 단축키에서 명령 이름으로 찾을 수 있음)
const ITEMS = [
  { title: { en: 'Export selection as image', ko: '선택한 것만 이미지로 내보내기' }, icon: 'image-down', command: 'advanced-canvas:export-selected-as-image' },
  { title: { en: 'Export whole canvas as image', ko: '캔버스 전체 이미지로 내보내기' }, icon: 'image', command: 'advanced-canvas:export-all-as-image' },
];

module.exports = class CanvasQuickMenu extends Plugin {
  onload() {
    const addItems = (menu) => {
      menu.addSeparator();
      for (const it of ITEMS) {
        if (!this.app.commands.findCommand(it.command)) continue; // 해당 플러그인이 꺼져 있으면 숨김
        menu.addItem((item) =>
          item.setTitle(it.title[LANG] || it.title.en).setIcon(it.icon)
            .onClick(() => this.app.commands.executeCommandById(it.command)));
      }
    };

    // 노드·그룹 하나를 우클릭했을 때 — 그 노드가 선택에 없으면 그것만 선택한 뒤 메뉴 추가
    this.registerEvent(this.app.workspace.on('canvas:node-menu', (menu, node) => {
      const canvas = node && node.canvas;
      if (canvas && !canvas.selection.has(node)) canvas.selectOnly(node);
      addItems(menu);
    }));

    // 여러 개를 선택하고 우클릭했을 때
    this.registerEvent(this.app.workspace.on('canvas:selection-menu', (menu) => addItems(menu)));
  }
};
