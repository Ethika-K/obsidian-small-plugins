# Small Obsidian plugins

Two small Obsidian plugins, shared as-is. Each folder is a complete plugin. Copy the folder into `<your vault>/.obsidian/plugins/`, reload Obsidian and enable it under Settings → Community plugins. They are desktop only.

[한국어 설명은 아래에 있습니다.](#한국어)

| Folder | What it does |
|---|---|
| [`canvas-quick-menu`](canvas-quick-menu/) | Adds your favorite commands to the canvas right-click menu |
| [`new-doc-pane`](new-doc-pane/) | Opens files sent from outside Obsidian in a designated tab group, without stealing focus |

UI language: Korean if Obsidian's or the system language is Korean, otherwise English.

## Canvas Quick Menu

- Right-click a node or group, or a multi-selection, on a canvas, and extra commands appear in the menu.
- Shipped items: **Export selection as image** and **Export whole canvas as image**. Both are commands from [Advanced Canvas](https://github.com/developer-mike/obsidian-advanced-canvas).
- If you right-click a node that isn't selected, only that node is selected first, so the export target is clear.
- Items whose command isn't available (the providing plugin is disabled) are hidden.
- **Customize** by editing the `ITEMS` table at the top of `main.js`. Add one `{ title: { en, ko }, icon, command }` row per item. Find command IDs under Settings → Hotkeys.

## New Doc Pane

Choose a "target" tab group once. From then on, files opened from outside Obsidian land there as new tabs, and the pane you're typing in keeps focus.

- **Commands**
  - **Set current pane as target**: click a document tab in the pane you want, then run this. It works in the main window or in a popout.
  - **Reveal target pane**: shows which pane is the current target.
- The target tab group gets an orange line on its tab bar.
- If the file is already open in the target group, that tab is selected instead of opening a duplicate.
- If no target exists (closed, or never set), a new window opens and becomes the target.

### Ways to send a file

1. **URI**: `obsidian://new-doc-pane?vault=<vault name>&file=<path relative to vault>`
2. **OS file open**: double-click in the file manager, "open with Obsidian", `start file.md`, and so on. The plugin wraps Obsidian's OS open-file handler, so these also go to the target group.
3. **Files outside the vault**: call `obsidian://new-doc-pane?step=prepare` (creates and activates an empty tab in the target group), hand the file to Obsidian through the OS, then call `obsidian://new-doc-pane?step=restore` (returns focus to the pane you were in).

> **Caution**: route 2 replaces Obsidian's internal open-file handler (`window.OBS_OPEN_FILE`). This is an undocumented internal and may break on Obsidian updates. It was tested on 1.15.1. Disable the plugin to restore the default behavior.

I use it with an editor hook that auto-opens newly created notes. Any script that can call a URI or open a file works.

## License

[MIT](LICENSE)

---

## 한국어

작은 Obsidian 플러그인 두 개를 있는 그대로 공유합니다. 폴더 하나가 플러그인 하나입니다. 폴더를 `.obsidian/plugins/`에 복사하고 Obsidian을 다시 불러온 뒤 켜면 됩니다. 데스크톱 전용입니다.

### Canvas Quick Menu

- 캔버스에서 노드·그룹을 우클릭하거나 여러 개를 골라 우클릭하면, 메뉴에 자주 쓰는 명령을 더합니다.
- 기본 항목은 Advanced Canvas의 「선택한 것만 이미지로 내보내기」와 「캔버스 전체 이미지로 내보내기」입니다.
- 항목을 더하려면 `main.js` 맨 위 `ITEMS` 표에 한 줄을 넣습니다. 명령 ID는 설정 → 단축키에서 찾습니다.

### New Doc Pane (새 문서 받는 창)

- 「받는 창」으로 지정한 탭 묶음에만 밖에서 넘어온 파일을 새 탭으로 엽니다. 지금 작업하던 창의 탭과 초점은 건드리지 않습니다.
- 명령 「지금 창으로 지정」으로 받는 창을 정하고, 「받는 창 보기」로 확인합니다.
- 부르는 길은 세 가지입니다. URI(`obsidian://new-doc-pane?vault=…&file=…`), OS에서 파일 열기(탐색기 더블클릭 등), 보관함 밖 파일(`step=prepare` → 파일 넘기기 → `step=restore`).
- OS 파일 열기를 가로채려고 Obsidian 내부 함수(`window.OBS_OPEN_FILE`)를 감쌉니다. Obsidian이 업데이트되면 깨질 수 있습니다.
