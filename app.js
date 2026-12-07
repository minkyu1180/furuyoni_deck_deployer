"use strict";

const goddesses = new Map(CATALOG.goddesses.map(goddess => [goddess.id, goddess]));
const lineup = [...CATALOG.goddesses].sort((left, right) => Boolean(left.form) - Boolean(right.form));
const types = ["normal", "special"];
const limits = { normal: 7, special: 3 };
const kindNames = { normal: "통상패", special: "비장패" };
const stepNames = ["여신 선택", "카드 구축", "덱 공유"];
const seasonLabel = "재연 1-2시즌";
const state = {
  step: 0, pair: [null, null], normal: new Set(), special: new Set(),
  filter: "all", search: "", share: null
};
const main = document.getElementById("main");
const dialog = document.getElementById("dialog");
let toastTimer;
let resultImage = null;
let resultKey = "";

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
  ));
}

function asset(path) {
  return window.EMBEDDED_ASSETS?.[path] ?? path;
}

function icon(id, extra = "") {
  return '<svg class="icon ' + extra + '" aria-hidden="true" focusable="false"><use href="#i-' + id + '"/></svg>';
}

function nameOf(goddess) {
  return [goddess.name, goddess.form].filter(Boolean).join(" ");
}

function notify(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 2600);
}

function pairReady() {
  return state.pair.every(Boolean);
}

function deckReady() {
  return pairReady() && types.every(type => state[type].size === limits[type]);
}

function selectedGods() {
  return state.pair.filter(Boolean).map(id => goddesses.get(id));
}

function slotMarkup(slot) {
  const goddess = goddesses.get(state.pair[slot]);
  const position = slot === 0 ? "첫 번째 여신" : "두 번째 여신";
  const side = slot === 0 ? "left" : "right";
  const paper = '<span class="slot-paper" aria-hidden="true"><span class="paper-ring"></span><span class="wave"></span></span>';
  if (!goddess) {
    return '<div class="slot ' + side + '" data-slot="' + slot + '" role="group" aria-label="' +
      position + ', 미선택">' + paper + '</div>';
  }
  const description = goddess.epithet || goddess.skill;
  return '<button type="button" class="slot ' + side + ' picked" data-slot="' + slot + '" data-picked="' + goddess.id +
    '" aria-label="' + escapeText(position + ', ' + nameOf(goddess) + ' 선택 해제') + '">' + paper +
    '<img class="slot-art" alt="" draggable="false" src="' + asset(goddess.art) + '">' +
    '<span class="slot-content"><span class="slot-label">' + position + '</span>' +
    '<span class="roman" lang="en">' + escapeText(goddess.roman) + '</span>' +
    '<strong class="slot-name">' + escapeText(goddess.name) + (goddess.form ? ' <small>' + goddess.form + '</small>' : '') + '</strong>' +
    '<span class="slot-skill">' + escapeText(description) + '</span>' +
    '<span class="slot-action">' + icon("close") + '선택 해제</span></span></button>';
}

function renderSlots() {
  const stage = document.getElementById("stage");
  const focusedGoddess = stage.querySelector("button:focus")?.dataset.picked;
  stage.innerHTML = slotMarkup(0) + slotMarkup(1) +
    '<span class="stage-seal" aria-hidden="true">' + icon("blossom", "flower") + '</span>' +
    ['tl','tr','br','bl'].map(corner => '<i class="corner ' + corner + '" aria-hidden="true"></i>').join("");
  if (focusedGoddess) {
    const nextFocus = main.querySelector('button[data-goddess="' + focusedGoddess + '"]') ?? main.querySelector('[data-filter][aria-pressed="true"]');
    nextFocus?.focus({preventScroll:true});
  }
  document.getElementById("build").disabled = !pairReady();
  document.getElementById("pair-count").textContent = state.pair.filter(Boolean).length + " / 2";
}

function faceMarkup(goddess) {
  const label = nameOf(goddess);
  const fullName = [label, goddess.epithet].filter(Boolean).join(" · ");
  return '<button type="button" class="face-choice" data-goddess="' + goddess.id + '" aria-label="' + escapeText(label) +
    '" aria-pressed="' + state.pair.includes(goddess.id) + '" title="' + escapeText(fullName) + '">' +
    '<span class="face-holder"><img alt="" src="' + asset(goddess.face) + '" draggable="false"></span>' +
    '<span class="face-name">' + escapeText(goddess.name) + (goddess.form ? ' <small>' + goddess.form + '</small>' : '') +
    '</span><span class="face-check">' + icon("check") + '</span></button>';
}

function normalizeSearch(text) {
  return text.normalize("NFKC").toLocaleLowerCase().replace(/[\s·-]/g, "");
}

function renderRoster() {
  const term = normalizeSearch(state.search);
  const visible = lineup.filter(goddess => {
    if (state.filter === "origin" && goddess.form || state.filter === "another" && !goddess.form) return false;
    return normalizeSearch([nameOf(goddess), goddess.epithet, goddess.roman].join(" ")).includes(term);
  });
  const grid = document.getElementById("face-grid");
  grid.innerHTML = visible.length ? visible.map(faceMarkup).join("") :
    '<p class="empty-search">이름과 일치하는 여신이 없습니다.</p>';
  grid.scrollTop = 0;
  document.getElementById("roster-count").textContent = visible.length;
  document.querySelectorAll("[data-filter]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === state.filter));
  });
}

function renderSelection() {
  main.innerHTML =
    '<div class="page-intro selection-intro"><div class="selection-title"><h1>여신 선택</h1>' +
    '<button type="button" class="guide-button" data-action="guide">' + icon("help") + '사용 방법</button></div>' +
    '<span class="mode-chip">' + icon("cards") + seasonLabel + '</span>' +
    '<p>아래 여신 일람에서 서로 다른 여신 두 명을 골라 주세요.</p></div>' +
    '<section id="stage" class="stage" aria-label="두 여신 선택"></section>' +
    '<div class="build-line"><span class="ornament"></span><button type="button" id="build" class="build-button" data-action="build">' +
    icon("cards") + '<b>구축</b><span class="build-count" id="pair-count"></span></button><span class="ornament"></span></div>' +
    '<section class="roster" aria-labelledby="roster-heading"><div class="roster-bar"><div class="roster-title">' +
    icon("grid") + '<h2 id="roster-heading">여신 일람</h2><span class="result-count" id="roster-count" aria-live="polite"></span></div>' +
    '<div class="roster-tools"><div class="filters" role="group" aria-label="여신 형태">' +
    '<button type="button" data-filter="all">전체</button><button type="button" data-filter="origin">오리진</button>' +
    '<button type="button" data-filter="another">어나더</button></div>' +
    '<label class="search">' + icon("search") + '<input type="search" id="goddess-search" aria-label="여신 이름 검색" placeholder="여신 이름 검색" autocomplete="off"></label>' +
    '</div></div><div id="face-grid" class="face-grid"></div></section>';
  document.getElementById("goddess-search").value = state.search;
  renderSlots();
  renderRoster();
}

function chooseGoddess(id) {
  const goddess = goddesses.get(id);
  const related = state.pair.findIndex(choice => goddesses.get(choice)?.family === goddess.family);
  const target = related >= 0 ? related : state.pair.indexOf(null);
  if (target < 0) {
    notify("두 여신을 모두 골랐습니다. 바꿀 여신을 눌러 선택을 해제해 주세요.");
    return;
  }
  state.pair[target] = state.pair[target] === id ? null : id;
  state.share = null;
  for (const type of types) {
    const allowed = new Set(selectedGods().flatMap(choice => choice[type]));
    state[type].forEach(cardId => { if (!allowed.has(cardId)) state[type].delete(cardId); });
  }
  renderSlots();
  document.querySelectorAll(".face-choice").forEach(button => {
    button.setAttribute("aria-pressed", String(state.pair.includes(button.dataset.goddess)));
  });
}

function pairPills() {
  return '<div class="pair-pills">' + selectedGods().map(goddess =>
    '<span class="pair-pill"><img src="' + asset(goddess.face) + '" alt="">' + escapeText(nameOf(goddess)) + '</span>'
  ).join('<span class="pair-plus" aria-hidden="true">×</span>') + '</div>';
}

function cardTile(id, type) {
  const card = CATALOG.cards[id];
  const name = escapeText(card.name);
  const escapedId = escapeText(id);
  return '<div class="card-tile"><button type="button" class="card-toggle" data-card="' + escapedId + '" data-kind="' + type +
    '" aria-label="' + name + '" title="' + name + '" aria-pressed="' + state[type].has(id) + '">' +
    '<span class="card-art"><img alt="" draggable="false" src="' + asset(card.image) +
    '"><span class="card-stamp" aria-hidden="true">선택</span></span><span class="card-caption">' + name + '</span></button>' +
    '<button type="button" class="zoom" data-zoom="' + escapedId + '" aria-label="' + name + ' 크게 보기" title="크게 보기">' +
    icon("zoom") + '</button></div>';
}

function boardHeading(type) {
  return '<div class="board-head"><h2>' + kindNames[type] + '<span class="board-count" aria-live="polite" data-count="' + type + '"></span></h2>' +
    (type === "normal" ? '<span class="board-hint">' + icon("zoom") + '카드 확대</span>' : '') + '</div>';
}

function finishButton(rail = false) {
  return '<button type="button" class="primary' + (rail ? ' rail-button' : '') +
    '" data-action="finish"><b>구축완료</b>' + icon("forward") + '</button>';
}

function showBuilder() {
  // The downloadable edition reads the chosen families from local script files.
  // Their data URLs also keep the exported canvas readable on a file:// origin.
  const pair = selectedGods();
  if (!window.loadDeckArt || pair.every(goddess => types.every(type =>
    goddess[type].every(id => window.EMBEDDED_ASSETS[CATALOG.cards[id].image])))) {
    renderBuilder();
    return;
  }
  const pending = document.createElement("div");
  pending.className = "sheet-state";
  pending.textContent = "두 여신의 카드를 불러오는 중입니다.";
  main.replaceChildren(pending);
  window.loadDeckArt(pair.map(goddess => goddess.family)).then(() => {
    if (pending.isConnected) renderBuilder();
  }).catch(() => {
    if (pending.isConnected) pending.innerHTML = '카드 파일을 열 수 없습니다. 압축을 모두 풀었는지 확인해 주세요.' +
      '<button class="quiet" data-action="build">다시 불러오기</button><button class="quiet" data-action="selection">여신 선택</button>';
  });
}

function renderBuilder() {
  const pair = selectedGods();
  const rendered = new Set();
  const rows = pair.map(goddess => {
    const row = goddess.normal.map(id => {
      if (rendered.has(id)) return '<div class="card-tile shared-card"><span class="card-art shared-art">' +
        icon("cards") + '<span>공용 카드</span></span><span class="card-caption">' +
        escapeText(CATALOG.cards[id].name) + '</span></div>';
      rendered.add(id);
      return cardTile(id, "normal");
    }).join("");
    return '<div class="normal-row"><div class="row-owner"><img alt="" src="' + asset(goddess.face) + '"><span>' +
      escapeText(nameOf(goddess)) + '</span></div><div class="normal-grid">' + row + '</div></div>';
  });
  const specials = pair.map(goddess => '<div class="special-group" role="group" aria-label="' + escapeText(nameOf(goddess)) +
    ' 비장패" style="--cols:' + goddess.special.length + '">' + goddess.special.map(id => cardTile(id, "special")).join("") + '</div>');
  main.innerHTML = '<div class="page-intro deck-intro"><div><h1>카드 구축</h1>' + pairPills() + '</div>' +
    '<div class="builder-actions"><button type="button" class="quiet" data-reset-cards="normal">통상 리셋</button>' +
    '<button type="button" class="quiet" data-reset-cards="special">비장 리셋</button>' +
    '<button type="button" class="quiet" data-action="selection">' + icon("back") + '여신 선택</button></div></div>' +
    '<div class="workbench"><div class="card-board"><section aria-label="통상패 선택">' + boardHeading("normal") + rows.join("") +
    '</section><section class="special-section" aria-label="비장패 선택">' + boardHeading("special") +
    '<div class="special-groups">' + specials.join("") + '</div></section></div>' +
    '<div class="finish-rail">' + finishButton(true) + '</div></div>' +
    '<div class="board-actions-bottom"><span class="mobile-counts" id="mobile-counts"></span>' + finishButton() + '</div>';
  updateCardCounts();
}

function updateCardCounts() {
  for (const type of types) {
    main.querySelector('[data-count="' + type + '"]').textContent = state[type].size + " / " + limits[type];
    main.querySelector('[data-reset-cards="' + type + '"]').disabled = state[type].size === 0;
  }
  document.getElementById("mobile-counts").textContent = "통상패 " + state.normal.size + "/7　·　비장패 " + state.special.size + "/3";
  main.querySelectorAll('[data-action="finish"]').forEach(button => { button.disabled = !deckReady(); });
}

function resetCards(type) {
  const selection = state[type];
  const groups = state.share?.groups?.[type];
  if (groups) {
    for (const group of Object.keys(groups)) {
      groups[group] = groups[group].filter(id => !selection.has(id));
    }
  }
  selection.clear();
  for (const button of main.querySelectorAll('[data-card][data-kind="' + type + '"][aria-pressed="true"]')) {
    button.setAttribute("aria-pressed", "false");
  }
  updateCardCounts();
}

function toggleCard(button) {
  const {card:id, kind:type} = button.dataset;
  const selection = state[type];
  if (selection.has(id)) selection.delete(id);
  else if (selection.size < limits[type]) selection.add(id);
  else {
    notify(kindNames[type] + "는 " + limits[type] + "장까지 고를 수 있습니다.");
    return;
  }
  button.setAttribute("aria-pressed", String(selection.has(id)));
  const groups = state.share?.groups?.[type];
  if (groups) {
    if (!selection.has(id)) {
      for (const group of Object.keys(groups)) groups[group] = groups[group].filter(card => card !== id);
    } else if (!groups.fixed.includes(id) && !groups.free.includes(id)) {
      groups.free.push(id);
    }
  }
  updateCardCounts();
}

function deckText() {
  const names = ids => [...ids].map(id => CATALOG.cards[id].name).join("/");
  if (!state.share?.useGroups) return types.map(type => names(state[type])).join("\n");
  return types.map(type => Object.entries(groupNames).map(([key, label]) => {
    const cards = names(state.share.groups[type][key]);
    return cards ? label + ": " + cards : label + ":";
  }).join("    ")).join("\n");
}

function renderResult() {
  main.innerHTML = '<div class="page-intro share-intro"><div class="share-heading"><h1>덱 공유</h1>' +
    '<button type="button" class="guide-button" data-action="settings" aria-haspopup="dialog" aria-controls="share-settings">' +
    icon("settings") + '세부 설정</button></div>' +
    '<div class="page-actions"><button class="quiet" data-action="build">' + icon("back") + '카드 수정</button>' +
    '<button class="quiet" data-action="new">' + icon("reset") + '새 덱</button></div></div>' +
    '<div class="result-layout"><div class="sheet-preview"><div class="sheet-wrap" id="sheet" aria-busy="true"><p class="sheet-state">덱 이미지를 만드는 중입니다.</p></div></div>' +
    '<aside class="share-panel" aria-label="공유 방법"><section class="share-section"><h3>' + icon("image") + '이미지로 공유</h3>' +
    '<div class="share-buttons"><button class="primary" data-action="copy-image" disabled>' + icon("copy") + '이미지 복사</button>' +
    '<button class="quiet" data-action="download-image" disabled>' + icon("download") + 'PNG 다운로드</button></div></section>' +
    '<section class="share-section"><h3>' + icon("text") + '텍스트로 공유</h3>' +
    '<div class="share-buttons"><button class="primary" data-action="copy-text">' + icon("copy") + '텍스트 복사</button>' +
    '<button class="quiet" data-action="download-text">' + icon("download") + 'TXT 다운로드</button></div>' +
    '<textarea class="share-text" id="share-text" aria-label="선택한 통상패와 비장패 이름" readonly></textarea></section>' +
    '<p class="share-notice" id="share-notice" role="status" hidden></p></aside></div>';
  document.getElementById("share-text").value = deckText();
  prepareImage();
}

async function prepareImage() {
  const host = document.getElementById("sheet");
  const pair = selectedGods();
  const normals = [...state.normal], specials = [...state.special];
  const title = state.share?.useTitle ? state.share.title : "";
  const groups = state.share?.useGroups ? structuredClone(state.share.groups) : null;
  const key = JSON.stringify([state.pair, normals, specials, title, groups]);
  host.setAttribute("aria-busy", "true");
  try {
    if (resultKey !== key || !resultImage) {
      resultKey = key;
      resultImage = createDeckImage(pair, normals, specials, seasonLabel, title, groups);
    }
    const {canvas} = await resultImage;
    if (!host.isConnected || resultKey !== key) return;
    host.replaceChildren(canvas);
    main.querySelectorAll('[data-action="copy-image"], [data-action="download-image"]').forEach(button => { button.disabled = false; });
  } catch {
    if (!host.isConnected || resultKey !== key) return;
    resultImage = null;
    host.innerHTML = '<div class="sheet-state">카드 이미지를 불러오지 못했습니다.<button class="quiet" data-action="retry">다시 불러오기</button></div>';
  } finally {
    host.setAttribute("aria-busy", "false");
  }
}

function openDialog(title, body, card = false) {
  dialog.classList.toggle("card-dialog", card);
  document.getElementById("dialog-content").innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + escapeText(title) +
    '</h2><button type="button" class="dialog-close" aria-label="닫기" data-action="close">' + icon("close") + '</button></div>' + body;
  dialog.showModal();
}

function zoomCard(id) {
  const card = CATALOG.cards[id];
  openDialog(card.name, '<img src="' + asset(card.image) + '" alt="' + escapeText(card.name) + '">', true);
}

function help() {
  openDialog("사용 방법", '<ol class="guide-list"><li><b>여신 일람</b>에서 얼굴을 눌러 두 여신을 고르세요. 선택한 얼굴이나 위쪽 일러스트를 다시 누르면 해제됩니다.</li>' +
    '<li><b>구축</b>을 누르고 통상패 7장과 비장패 3장을 고르세요. 카드의 돋보기나 마우스 오른쪽 버튼으로 크게 볼 수 있습니다.</li>' +
    '<li><b>구축완료</b>를 누르면 선택한 순서대로 덱이 만들어집니다. 이미지 또는 카드 이름 두 줄을 복사하거나 파일로 받을 수 있습니다.</li></ol>' +
    '<p class="guide-note">재연 고전전 기준으로 같은 번호의 오리진과 어나더는 함께 선택할 수 없습니다. 새로고침하면 새 덱으로 시작합니다. ' +
    '<a href="https://furuyoni.sekiseiro.com/re/rules/comprehensive-rule/appendix/" target="_blank" rel="noreferrer">공식 카드풀</a></p>');
}

function deckFilename(extension) {
  return selectedGods().map(nameOf).join("_") + "_덱." + extension;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function shareNotice(message) {
  const element = document.getElementById("share-notice");
  if (element) { element.textContent = message; element.hidden = !message; }
}

async function copyText() {
  const field = document.getElementById("share-text");
  try {
    await navigator.clipboard.writeText(field.value);
  } catch {
    if (!field.isConnected) return;
    field.focus();
    field.select();
    try { if (!document.execCommand("copy")) throw new Error(); }
    catch { shareNotice("선택된 두 줄을 직접 복사하거나 TXT 다운로드를 눌러 주세요."); return; }
  }
  shareNotice("");
  notify("카드 이름 두 줄을 복사했습니다.");
}

async function copyImage() {
  try {
    // Initiate the write inside the click event, including in browsers that
    // require a user gesture before the PNG promise is resolved.
    const item = new ClipboardItem({ "image/png": resultImage.then(result => result.getPng()) });
    await navigator.clipboard.write([item]);
    shareNotice("");
    notify("덱 이미지를 복사했습니다.");
  } catch {
    shareNotice("이미지 복사를 사용할 수 없습니다. PNG 다운로드로 같은 이미지를 받을 수 있습니다.");
  }
}

function go(step, historyMode = "push") {
  if (shareDialog.open) shareDialog.close();
  if (step >= 1 && !pairReady()) step = 0;
  if (step === 2 && !deckReady()) step = 1;
  if (step === 0 && state.step !== 0) clearDeck();
  if (historyMode === "push" && state.step !== step) history.pushState({deckStep:step}, "");
  state.step = step;
  main.dataset.screen = ["selection", "builder", "share"][step];
  document.title = stepNames[step] + " · 벚꽃결투 덱 빌더";
  [renderSelection, showBuilder, renderResult][step]();
  if (historyMode !== "initial") {
    main.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:"instant"});
  }
}

function clearDeck() {
  state.pair = [null,null];
  state.normal.clear(); state.special.clear();
  state.search = ""; state.filter = "all";
  state.share = null;
  resultImage = null; resultKey = "";
}

document.addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  const goddessId = button.dataset.goddess ?? button.dataset.picked;
  if (goddessId) chooseGoddess(goddessId);
  else if (button.dataset.filter) { state.filter = button.dataset.filter; renderRoster(); }
  else if (button.dataset.card) toggleCard(button);
  else if (button.dataset.resetCards) resetCards(button.dataset.resetCards);
  else if (button.dataset.zoom) zoomCard(button.dataset.zoom);
  else {
    switch (button.dataset.action) {
      case "guide": help(); break;
      case "close": dialog.close(); break;
      case "new":
      case "selection": go(0); break;
      case "build": go(1); break;
      case "finish": go(2); break;
      case "settings": openShareSettings(); break;
      case "retry": prepareImage(); break;
      case "copy-text": await copyText(); break;
      case "copy-image": await copyImage(); break;
      case "download-text": download(new Blob([deckText()], {type:"text/plain;charset=utf-8"}), deckFilename("txt")); break;
      case "download-image": {
        const filename = deckFilename("png");
        try { download(await resultImage.then(result => result.getPng()), filename); }
        catch { shareNotice("PNG를 만들지 못했습니다. 다시 다운로드해 주세요."); }
        break;
      }
    }
  }
});
document.addEventListener("input", event => {
  if (event.target.id === "goddess-search") { state.search = event.target.value; renderRoster(); }
});
document.addEventListener("contextmenu", event => {
  const button = event.target.closest("[data-card]");
  if (button) { event.preventDefault(); zoomCard(button.dataset.card); }
});
dialog.addEventListener("click", event => {
  const box = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
});
window.addEventListener("popstate", event => go(event.state?.deckStep ?? 0, "pop"));
history.replaceState({deckStep:0}, "");
go(0, "initial");
