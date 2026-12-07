"use strict";

const shareDialog = document.getElementById("share-settings");
const settingsForm = document.getElementById("settings-form");
const useTitle = document.getElementById("use-deck-title");
const titleField = document.getElementById("deck-title");
const useGroups = document.getElementById("use-card-groups");
const trayBoard = document.getElementById("group-trays");
const pool = document.getElementById("settings-pool");
const feedback = document.getElementById("settings-feedback");
const titleByteLimit = 100;
const titleEncoder = new TextEncoder();
const letterSegments = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("ko", {granularity:"grapheme"}) : null;
let shareDraft = null;
let poolType = "normal";
let composingTitle = false;
let cardDrag = null;
let suppressDragClick = false;

function openShareSettings() {
  shareDraft = state.share ? structuredClone(state.share) : {useTitle:false, title:"", useGroups:false, groups:null};
  poolType = "normal";
  composingTitle = false;
  useTitle.checked = shareDraft.useTitle;
  useGroups.checked = shareDraft.useGroups;
  titleField.value = shareDraft.title;
  titleField.disabled = !useTitle.checked;
  syncTitle();
  feedback.textContent = "";
  trayBoard.replaceChildren();
  showGroupOptions();
  shareDialog.showModal();
  shareDialog.querySelector(".settings-body").scrollTop = 0;
}

function syncTitle() {
  if (composingTitle) return;
  let value = titleField.value.normalize("NFC");
  if (titleEncoder.encode(value).length > titleByteLimit) {
    const letters = letterSegments ? letterSegments.segment(value) : value;
    let used = 0;
    value = "";
    for (const segment of letters) {
      const letter = typeof segment === "string" ? segment : segment.segment;
      const bytes = titleEncoder.encode(letter).length;
      if (used + bytes > titleByteLimit) break;
      value += letter;
      used += bytes;
    }
    feedback.textContent = `${titleByteLimit}바이트까지만 입력할 수 있어요.`;
  } else if (value !== shareDraft.title) {
    feedback.textContent = "";
  }
  if (titleField.value !== value) {
    const cursor = Math.min(titleField.selectionStart ?? value.length, value.length);
    titleField.value = value;
    titleField.setSelectionRange(cursor,cursor);
  }
  shareDraft.title = value;
  titleField.setCustomValidity(useTitle.checked && !value.trim() ? "덱 제목을 입력해 주세요." : "");
}

function showGroupOptions() {
  document.getElementById("group-editor").hidden = !useGroups.checked;
  document.getElementById("group-hint").hidden = !useGroups.checked;
  if (!useGroups.checked) return;
  if (!shareDraft.groups) {
    shareDraft.groups = Object.fromEntries(types.map(type => [type,{fixed:[...state[type]], free:[]}]));
  }
  if (!trayBoard.childElementCount) {
    trayBoard.innerHTML = types.map(type =>
      '<section class="tray-section" data-type="' + type + '" aria-label="' + kindNames[type] + '">' +
      '<h3 class="tray-kind">' + kindNames[type] + '</h3><div class="tray-pair">' +
      Object.entries(groupNames).map(([key,label]) =>
        '<div class="group-tray" role="group" data-zone="' + key + '" data-kind="' + type +
        '" aria-label="' + kindNames[type] + ' ' + label + '"><div class="tray-legend"><b>' +
        label + '</b><div class="tray-tools"><span class="tray-count"></span>' +
        '<button type="button" class="tray-reset" aria-label="' + kindNames[type] + ' ' + label + ' 리셋" title="' +
        kindNames[type] + ' ' + label + ' 리셋">' + icon("reset") + '</button></div></div>' +
        '<div class="fan-space"><div class="card-fan"></div>' +
        '<span class="empty-tray">카드 없음</span></div></div>'
      ).join("") + '</div></section>'
    ).join("");
  }
  renderTrays();
  renderPool();
}

function makeFanCard(id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "fan-card";
  button.dataset.transfer = id;
  const image = document.createElement("img");
  image.src = asset(CATALOG.cards[id].image);
  image.alt = "";
  image.draggable = false;
  button.append(image);
  return button;
}

function renderTrays(focusId) {
  const buttons = new Map([...trayBoard.querySelectorAll("[data-transfer]")].map(b => [b.dataset.transfer,b]));
  for (const tray of trayBoard.querySelectorAll("[data-zone]")) {
    const {kind,zone} = tray.dataset;
    const ids = shareDraft.groups[kind][zone];
    const target = zone === "fixed" ? "free" : "fixed";
    const {span,offsets} = cardFanLayout(kind,ids.length);
    const fan = tray.querySelector(".card-fan");
    fan.style.setProperty("--span",span);
    fan.replaceChildren(...ids.map((id,i) => {
      const b = buttons.get(id) || makeFanCard(id);
      const name = CATALOG.cards[id].name;
      b.setAttribute("aria-label",name + " · " + groupNames[target] + "로 이동");
      b.title = name;
      b.style.left = offsets[i]*100/span + "%";
      buttons.set(id,b);
      return b;
    }));
    tray.querySelector(".tray-count").textContent = ids.length + "장";
    tray.querySelector(".tray-reset").disabled = ids.length === 0;
    tray.querySelector(".empty-tray").hidden = Boolean(ids.length);
  }
  if (focusId) buttons.get(focusId)?.focus({preventScroll:true});
}

function renderPool() {
  const pair = selectedGods();
  const cols = Math.max(...pair.map(g => g[poolType].length));
  const seen = new Set();
  pool.style.setProperty("--pool-cols",cols);
  pool.innerHTML = pair.map(g => '<div class="mini-row" role="group" aria-label="' + escapeText(nameOf(g)) +
    ' ' + kindNames[poolType] + '"><div class="mini-owner"><img alt="" src="' + asset(g.face) + '"><span>' +
    escapeText(nameOf(g)) + '</span></div><div class="mini-grid">' + g[poolType].map(id => {
      const card = CATALOG.cards[id];
      const name = escapeText(card.name);
      if (seen.has(id)) return '<span class="mini-shared" title="' + name + '">공용 카드</span>';
      seen.add(id);
      return '<button type="button" class="mini-card" data-pool-card="' + escapeText(id) + '" aria-label="' +
        name + '" title="' + name + '"><img alt="" draggable="false" src="' + asset(card.image) +
        '"><span class="mini-name">' + name + '</span></button>';
    }).join("") + '</div></div>').join("");
  shareDialog.querySelectorAll("[data-pool-type]").forEach(b => b.setAttribute("aria-pressed",String(b.dataset.poolType === poolType)));
  updatePoolChecks();
}

function updatePoolChecks() {
  const {fixed,free} = shareDraft.groups[poolType];
  for (const b of pool.querySelectorAll("[data-pool-card]")) {
    b.setAttribute("aria-pressed",String(fixed.includes(b.dataset.poolCard) || free.includes(b.dataset.poolCard)));
  }
}

function moveFanCard(button, destination, restoreFocus) {
  const {kind,zone} = button.closest("[data-zone]").dataset;
  if (destination === zone) return;
  const id = button.dataset.transfer;
  const groups = shareDraft.groups[kind];
  groups[zone] = groups[zone].filter(card => card !== id);
  groups[destination].push(id);
  renderTrays(restoreFocus ? id : null);
  feedback.textContent = CATALOG.cards[id].name + " · " + groupNames[destination] + " 칸으로 이동";
}

function togglePoolCard(id) {
  const groups = shareDraft.groups[poolType];
  const current = Object.keys(groups).find(key => groups[key].includes(id));
  if (current) groups[current] = groups[current].filter(card => card !== id);
  else groups.free.push(id);
  renderTrays();
  updatePoolChecks();
  feedback.textContent = CATALOG.cards[id].name + (current ? " 제외" : " · 자유 칸에 추가");
}

function dropZoneAt(x,y) {
  const tray = document.elementFromPoint(x,y)?.closest("[data-zone]");
  return trayBoard.contains(tray) ? tray : null;
}

function clearCardDrag() {
  if (!cardDrag) return;
  const {button, pointerId, ghost, target} = cardDrag;
  cardDrag = null;
  ghost?.remove();
  target?.classList.remove("drop-target");
  button.classList.remove("is-dragging");
  if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
}

trayBoard.addEventListener("pointerdown", event => {
  const button = event.target.closest("[data-transfer]");
  if (!button || !event.isPrimary || event.button !== 0) return;
  suppressDragClick = false;
  cardDrag = {button,pointerId:event.pointerId,x:event.clientX,y:event.clientY,ghost:null,target:null};
  button.setPointerCapture(event.pointerId);
});
trayBoard.addEventListener("pointermove", event => {
  const drag = cardDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  if (!drag.ghost) {
    if (Math.hypot(event.clientX-drag.x,event.clientY-drag.y) < 5) return;
    drag.ghost = drag.button.querySelector("img").cloneNode();
    drag.ghost.className = "drag-preview";
    drag.ghost.style.width = drag.button.getBoundingClientRect().width + "px";
    shareDialog.append(drag.ghost);
    drag.button.classList.add("is-dragging");
  }
  drag.ghost.style.left = event.clientX + "px";
  drag.ghost.style.top = event.clientY + "px";
  drag.target?.classList.remove("drop-target");
  drag.target = dropZoneAt(event.clientX,event.clientY);
  if (drag.target && drag.target.dataset.zone !== drag.button.closest("[data-zone]").dataset.zone) {
    drag.target.classList.add("drop-target");
  }
});
trayBoard.addEventListener("pointerup", event => {
  if (!cardDrag || cardDrag.pointerId !== event.pointerId) return;
  const {button,ghost} = cardDrag;
  const target = dropZoneAt(event.clientX,event.clientY);
  clearCardDrag();
  if (ghost) {
    suppressDragClick = true;
    if (target) moveFanCard(button,target.dataset.zone,false);
  }
});
for (const name of ["pointercancel","lostpointercapture"]) {
  trayBoard.addEventListener(name,event => {
    if (cardDrag?.pointerId === event.pointerId) clearCardDrag();
  });
}
trayBoard.addEventListener("click", event => {
  const button = event.target.closest("[data-transfer]");
  if (!button || (suppressDragClick && event.detail !== 0)) return;
  const {zone} = button.closest("[data-zone]").dataset;
  moveFanCard(button,zone === "fixed" ? "free" : "fixed",event.detail === 0);
});

useTitle.addEventListener("change", () => {
  shareDraft.useTitle = useTitle.checked;
  feedback.textContent = "";
  titleField.disabled = !useTitle.checked;
  syncTitle();
  if (useTitle.checked) titleField.focus();
});
titleField.addEventListener("compositionstart", () => { composingTitle = true; });
titleField.addEventListener("compositionend", () => { composingTitle = false; syncTitle(); });
titleField.addEventListener("input", syncTitle);
useGroups.addEventListener("change", () => {
  shareDraft.useGroups = useGroups.checked;
  feedback.textContent = "";
  showGroupOptions();
});
shareDialog.addEventListener("click", event => {
  const b = event.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-cancel-settings")) shareDialog.close();
  else if (b.classList.contains("tray-reset")) {
    const {kind,zone} = b.closest("[data-zone]").dataset;
    shareDraft.groups[kind][zone] = [];
    renderTrays();
    updatePoolChecks();
    feedback.textContent = kindNames[kind] + " " + groupNames[zone] + " 칸의 카드를 모두 제외했습니다.";
  }
  else if (b.dataset.poolCard) togglePoolCard(b.dataset.poolCard);
  else if (b.dataset.poolType && b.dataset.poolType !== poolType) {
    poolType = b.dataset.poolType;
    renderPool();
  }
});
settingsForm.addEventListener("submit", event => {
  event.preventDefault();
  if (composingTitle) return;
  syncTitle();
  if (!settingsForm.reportValidity()) return;
  state.share = shareDraft;
  shareDialog.close();
  renderResult();
  main.querySelector('[data-action="settings"]').focus({preventScroll:true});
});
shareDialog.addEventListener("close", () => {
  if (shareDialog.open) return;
  clearCardDrag();
  shareDraft = null;
  trayBoard.replaceChildren();
  pool.replaceChildren();
});
