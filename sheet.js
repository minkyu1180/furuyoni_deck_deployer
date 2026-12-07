"use strict";

const groupNames = {fixed: "고정", free: "자유"};

// Both the interactive trays and the PNG use these offsets, measured in card widths.
function cardFanLayout(type, count) {
  const capacity = type === "normal" ? 4 : 2;
  const spacing = 1.09;
  // Even a full optional pool leaves at least 29% of each card visible on the left.
  const span = Math.max(1 + (capacity - 1) * spacing, 1 + (count - 1) * .29);
  const step = count > 1 ? Math.min(spacing, (span - 1) / (count - 1)) : 0;
  const start = type === "special" ? (span - 1 - step * Math.max(0, count - 1)) / 2 : 0;
  return {span, offsets: Array.from({length: count}, (_, i) => start + i * step)};
}

async function loadSheetImage(path) {
  const image = new Image();
  image.src = asset(path);
  await image.decode();
  return image;
}

function polygon(context, points) {
  context.beginPath();
  points.forEach(([x,y], index) => index ? context.lineTo(x,y) : context.moveTo(x,y));
  context.closePath();
}

function paintFace(context, image, x, y, w) {
  const h = w * 1.14;
  polygon(context, [[x+w*.5,y],[x+w*.97,y+h*.24],[x+w*.97,y+h*.76],[x+w*.5,y+h],[x+w*.03,y+h*.76],[x+w*.03,y+h*.24]]);
  context.save();
  context.clip();
  const scale = Math.max(w/image.width, h/image.height);
  context.drawImage(image, x+(w-image.width*scale)/2, y+(h-image.height*scale)/2, image.width*scale, image.height*scale);
  context.restore();
  context.strokeStyle = "#bc9e80";
  context.lineWidth = 2;
  context.stroke();
}

function sectionSign(context, title, centerY, width) {
  const x = width/2, half = 157, height = 26;
  context.strokeStyle = "#b5a18e";
  context.lineWidth = 1;
  context.beginPath(); context.moveTo(74,centerY); context.lineTo(width-74,centerY); context.stroke();
  const points = [[x-half-13,centerY],[x-half+10,centerY-height],[x+half-10,centerY-height],
    [x+half+13,centerY],[x+half-10,centerY+height],[x-half+10,centerY+height]];
  polygon(context,points);
  context.fillStyle = "#483039"; context.fill(); context.strokeStyle = "#755a55"; context.lineWidth = 3; context.stroke();
  context.save(); context.translate(x,centerY); context.scale(.95,.83); context.translate(-x,-centerY);
  polygon(context,points); context.strokeStyle = "#c7aa85"; context.lineWidth = 1.5; context.stroke(); context.restore();
  context.fillStyle = "#fff1dc"; context.font = '700 33px "Deck Myeongjo", "Noto Serif CJK KR", serif';
  context.textAlign = "center"; context.textBaseline = "middle"; context.fillText(title,x,centerY+1);
  for (const edge of [x-half-28,x+half+28]) {
    polygon(context,[[edge,centerY-5],[edge+5,centerY],[edge,centerY+5],[edge-5,centerY]]);
    context.fillStyle = "#947469"; context.fill();
  }
}

function paintCard(context, image, x, y, w, h) {
  const scale = Math.min(w/image.width, h/image.height);
  const drawWidth = image.width*scale, drawHeight = image.height*scale;
  const left = x+(w-drawWidth)/2, top = y+(h-drawHeight)/2;
  context.save();
  context.shadowColor = "#38272e63"; context.shadowBlur = 6; context.shadowOffsetY = 3;
  context.fillStyle = "#f8efe3"; context.fillRect(left+2,top+2,drawWidth-4,drawHeight-4);
  context.restore();
  context.drawImage(image,left,top,drawWidth,drawHeight);
}

function paintGroup(ctx, type, group, ids, images, x, y, w, h) {
  const fixed = group === "fixed";
  const accent = fixed ? "#654854" : "#89552c";
  ctx.save();
  ctx.fillStyle = fixed ? "#7252630b" : "#b87b3711";
  ctx.fillRect(x,y,w,h);
  ctx.strokeStyle = fixed ? "#937b83" : "#b49167";
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x+1,y+1,w-2,h-2);
  ctx.fillStyle = accent;
  ctx.fillRect(x,y,4,h);
  const labelY = y+21;
  polygon(ctx, [[x+12,labelY-14],[x+87,labelY-14],[x+97,labelY],[x+87,labelY+14],[x+12,labelY+14]]);
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff3e3";
  ctx.font = '700 21px "Deck Myeongjo", "Noto Serif CJK KR", serif';
  ctx.fillText(groupNames[group],x+29,labelY);
  ctx.textAlign = "right";
  ctx.fillStyle = accent;
  ctx.font = '15px "Malgun Gothic", "Noto Sans CJK KR", sans-serif';
  ctx.fillText(ids.length+"장",x+w-17,labelY);
  ctx.strokeStyle = fixed ? "#a393985b" : "#b99b735e";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x+106,labelY); ctx.lineTo(x+w-57,labelY); ctx.stroke();
  const {span, offsets} = cardFanLayout(type,ids.length);
  const top = y + 41, areaH = h - 55;
  const cardW = Math.min((w-32)/span,areaH*521/728);
  const cardH = cardW*728/521;
  const left = x+(w-span*cardW)/2;
  ids.forEach((id,i) => paintCard(ctx,images.get(id),left+offsets[i]*cardW,top+(areaH-cardH)/2,cardW,cardH));
  if (!ids.length) {
    ctx.textAlign = "center"; ctx.fillStyle = "#897970";
    ctx.font = '19px "Malgun Gothic", "Noto Sans CJK KR", sans-serif';
    ctx.fillText("카드 없음",x+w/2,top+areaH/2);
  }
  ctx.restore();
}

async function createDeckImage(pair, normals, specials, seasonLabel, customTitle = "", groups = null) {
  const title = customTitle || pair.map(nameOf).join("  ×  ");
  const ids = groups ? types.flatMap(type => groups[type].fixed.concat(groups[type].free)) : normals.concat(specials);
  const titleFont = document.fonts?.load('700 36px "Deck Myeongjo"', title + seasonLabel + "통상패비장패고정자유")
    .catch(() => undefined);
  const [faces, cards, paper] = await Promise.all([
    Promise.all(pair.map(goddess => loadSheetImage(goddess.face))),
    Promise.all(ids.map(id => loadSheetImage(CATALOG.cards[id].image))),
    loadSheetImage("assets/grain.png"),
    titleFont
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1280; canvas.height = 1536;
  canvas.setAttribute("role","img");
  const description = groups ? types.map(type => kindNames[type] + " 고정 " + groups[type].fixed.length +
    "장, 자유 " + groups[type].free.length + "장").join(", ") : "통상패 7장과 비장패 3장";
  canvas.setAttribute("aria-label", (customTitle || pair.map(nameOf).join(" · ")) + " 덱, " + seasonLabel + ", " + description);
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#31282e"; ctx.fillRect(0,0,w,h);
  const bg = ctx.createLinearGradient(0,120,w,h);
  bg.addColorStop(0,"#f4ede2"); bg.addColorStop(.55,"#f0e7d9"); bg.addColorStop(1,"#e2d4c2");
  ctx.fillStyle = bg; ctx.fillRect(12,122,w-24,h-134);
  ctx.fillStyle = ctx.createPattern(paper,"repeat"); ctx.fillRect(12,122,w-24,h-134);
  ctx.strokeStyle = "#b29377"; ctx.lineWidth = 2; ctx.strokeRect(6,6,w-12,h-12);
  ctx.strokeStyle = "#a68c77"; ctx.lineWidth = 1; ctx.strokeRect(24,134,w-48,h-158);
  paintFace(ctx,faces[0],42,18,73); paintFace(ctx,faces[1],120,18,73);
  ctx.fillStyle = "#fff1e2"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.font = '700 39px "Deck Myeongjo", "Noto Serif CJK KR", serif';
  ctx.fillText(title,220,62,690);
  ctx.fillStyle = "#dbbfab"; ctx.textAlign = "right"; ctx.font = '700 22px "Deck Myeongjo", "Noto Serif CJK KR", serif';
  ctx.fillText(seasonLabel,w-45,63);
  sectionSign(ctx,"통상패",177,w);
  sectionSign(ctx,"비장패",1035,w);
  if (groups) {
    const images = new Map(ids.map((id,i) => [id,cards[i]]));
    paintGroup(ctx,"normal","fixed",groups.normal.fixed,images,54,212,1172,383);
    paintGroup(ctx,"normal","free",groups.normal.free,images,54,607,1172,383);
    paintGroup(ctx,"special","fixed",groups.special.fixed,images,54,1077,576,381);
    paintGroup(ctx,"special","free",groups.special.free,images,650,1077,576,381);
  } else {
    const cardW=260, cardH=363, gap=22;
    const startX=(w-4*cardW-3*gap)/2, specialX=(w-3*cardW-2*gap)/2;
    normals.forEach((id,index) => paintCard(ctx,cards[index],startX+(index%4)*(cardW+gap),222+Math.floor(index/4)*388,cardW,cardH));
    specials.forEach((id,index) => paintCard(ctx,cards[normals.length+index],specialX+index*(cardW+gap),1083,cardW,cardH));
  }
  ctx.fillStyle="#71615c"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.font='16px "Malgun Gothic", "Noto Sans CJK KR", sans-serif';
  ctx.fillText("ふるよにコモンズ / BakaFire, TOKIAME     ·     카드 번역 러프멜로디",w/2,1489);
  // Show the finished sheet immediately. Copy and download can share one encoding.
  let png;
  return {canvas, getPng() {
    if (!png) {
      png = new Promise((resolve,reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG encoding failed")), "image/png");
      }).catch(error => { png = null; throw error; });
    }
    return png;
  }};
}
