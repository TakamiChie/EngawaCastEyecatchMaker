import { saveControlValue } from "./savecontrol.js";

const $ = (id) => document.getElementById(id);
const usefont = "07鉄瓶ゴシック";

/**
 * CanvasRenderingContext2Dで使用するフォント指定を生成する。
 *
 * @param {number} size フォントサイズ（px）。
 * @param {number} [weight=700] フォントの太さ。
 * @returns {string} Canvasのfontプロパティに設定する文字列。
 */
function canvasFont(size, weight = 700) {
  // CSS の font-family は、数字で始まる名前を引用符で囲む必要がある。
  // 囲まない場合は font 指定全体が無効になり、Canvas の既定の 10px に戻る。
  const escapedFont = usefont.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `${weight} ${size}px "${escapedFont}"`;
}

const state = {
  image1: null,
  image2: null,
  boardPortrait: null,
  boardLandscape: null
};

const preset = {
  blur: "30",
  overlay: "0.22",
  programTitle: "まちのえんがわキャスト",
  guestLabel: "今回のゲスト",
  organizationInfo: "",
  guestInfo: "",
  enableGuestTags: true,
  textColor: "#3d0828",
  frameColor: "#74c8ad",
  sqX: "290",
  sqY: "38",
  sqW: "1420",
  sqH: "900",
  sqTitleSize: "140",
  sqOrganizationSize: "48",
  sqGuestSize: "90",
  sqGuestX: "620",
  sqGuestY: "1930",
  wideX: "365",
  wideY: "18",
  wideW: "720",
  wideH: "460",
  separateWideText: false,
  wideGuestLabel: "今回のゲスト",
  wideOrganizationInfo: "",
  wideGuestInfo: "",
  wideTitleSize: "42",
  wideOrganizationSize: "24",
  wideGuestSize: "40",
  wideGuestX: "70",
  wideGuestY: "125"
};

/**
 * 指定した入力要素の値を数値として取得する。
 *
 * @param {string} id 入力要素のID。
 * @returns {number} 数値に変換した入力値。
 */
function numberValue(id) {
  return Number($(id).value);
}

/**
 * 画像のアスペクト比を保ったまま、指定領域内に収まる矩形を算出する。
 *
 * @param {HTMLImageElement|null} image 基準にする画像。
 * @param {number} x 領域の左上X座標。
 * @param {number} y 領域の左上Y座標。
 * @param {number} width 領域の幅。
 * @param {number} height 領域の高さ。
 * @returns {{x: number, y: number, width: number, height: number}} 中央配置した矩形。
 */
function fitRectToImageAspect(image, x, y, width, height) {
  if (!image || image.width <= 0 || image.height <= 0) {
    return { x, y, width, height };
  }

  const imageAspect = image.width / image.height;
  const rectAspect = width / height;
  let fittedWidth = width;
  let fittedHeight = height;

  if (imageAspect > rectAspect) {
    fittedHeight = width / imageAspect;
  } else {
    fittedWidth = height * imageAspect;
  }

  return {
    x: Math.round(x + (width - fittedWidth) / 2),
    y: Math.round(y + (height - fittedHeight) / 2),
    width: Math.round(fittedWidth),
    height: Math.round(fittedHeight)
  };
}

/**
 * 前景画像の比率に合わせて正方形版と横長版の配置入力値を更新する。
 *
 * @param {HTMLImageElement|null} image 前景として使用する画像。
 * @returns {void}
 */
function applyForegroundAspect(image) {
  const layouts = [
    { x: "sqX", y: "sqY", width: "sqW", height: "sqH" },
    { x: "wideX", y: "wideY", width: "wideW", height: "wideH" }
  ];

  layouts.forEach((ids) => {
    const fitted = fitRectToImageAspect(
      image,
      Number(preset[ids.x]),
      Number(preset[ids.y]),
      Number(preset[ids.width]),
      Number(preset[ids.height])
    );

    if (ids.y === "wideY") {
      fitted.y = Math.round(($("wideCanvas").height - fitted.height) / 2);
    }

    $(ids.x).value = fitted.x;
    $(ids.y).value = fitted.y;
    $(ids.width).value = fitted.width;
    $(ids.height).value = fitted.height;
  });
}

/**
 * ユーザーが選択した画像ファイルを読み込む。
 *
 * @param {File|undefined} file 読み込む画像ファイル。
 * @returns {Promise<HTMLImageElement|null>} 読み込んだ画像。未選択の場合はnull。
 */
function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }

    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => resolve(image);
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * 指定したURLから画像を読み込む。
 *
 * @param {string} src 画像のURL。
 * @returns {Promise<HTMLImageElement>} 読み込んだ画像。
 */
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = reject;
    image.onload = () => resolve(image);
    image.src = src;
  });
}

/**
 * 画像をトリミングし、指定領域全体を覆うように描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {CanvasImageSource|null} image 描画する画像。
 * @param {number} x 描画領域の左上X座標。
 * @param {number} y 描画領域の左上Y座標。
 * @param {number} width 描画領域の幅。
 * @param {number} height 描画領域の高さ。
 * @returns {void}
 */
function drawImageCover(ctx, image, x, y, width, height) {
  if (!image) {
    return;
  }

  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  const sourceX = (image.width - sourceWidth) / 2;
  const sourceY = (image.height - sourceHeight) / 2;

  ctx.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height
  );
}

/**
 * 正方形版Canvasに縦向きの看板画像を描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {HTMLCanvasElement} canvas 描画先のCanvas。
 * @returns {void}
 */
function drawBoardPortrait(ctx, canvas) {
  if (!state.boardPortrait) {
    return;
  }

  const width = canvas.width;
  const height = state.boardPortrait.height * width / state.boardPortrait.width;
  const offset = 100;
  ctx.drawImage(state.boardPortrait,
    -offset,
    canvas.height - height + offset,
    width + offset * 2,
    height + offset * 2);
}

/**
 * 横長版Canvasに横向きの看板画像を描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {HTMLCanvasElement} canvas 描画先のCanvas。
 * @returns {void}
 */
function drawBoardLandscape(ctx, canvas) {
  if (!state.boardLandscape) {
    return;
  }

  const height = canvas.height;
  const width = state.boardLandscape.width * height / state.boardLandscape.height;
  const offset = 20;
  ctx.drawImage(state.boardLandscape,
    (320 - width) / 2 - offset,
    -offset,
    width + offset * 2,
    height + offset * 2);
}

/**
 * 背景画像、ぼかし、および暗色オーバーレイをCanvasに描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {HTMLCanvasElement} canvas 描画先のCanvas。
 * @param {HTMLImageElement|null} image 背景画像。
 * @returns {void}
 */
function drawBackground(ctx, canvas, image) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (image) {
    ctx.save();
    ctx.filter = `blur(${numberValue("blur")}px)`;
    const bleed = 120;
    drawImageCover(
      ctx,
      image,
      -bleed,
      -bleed,
      canvas.width + bleed * 2,
      canvas.height + bleed * 2
    );
    ctx.restore();
  } else {
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#d4c3b7");
    gradient.addColorStop(1, "#8dbec2");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.fillStyle = `rgba(20, 20, 20, ${numberValue("overlay")})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

/**
 * 枠を付けた前景画像を描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {HTMLImageElement|null} image 前景画像。
 * @param {number} x 描画領域の左上X座標。
 * @param {number} y 描画領域の左上Y座標。
 * @param {number} width 描画領域の幅。
 * @param {number} height 描画領域の高さ。
 * @param {number} frameWidth 枠の太さ。
 * @returns {void}
 */
function drawForeground(ctx, image, x, y, width, height, frameWidth) {
  ctx.save();
  ctx.fillStyle = $("frameColor").value;
  ctx.fillRect(
    x - frameWidth,
    y - frameWidth,
    width + frameWidth * 2,
    height + frameWidth * 2
  );
  drawImageCover(ctx, image, x, y, width, height);
  ctx.restore();
}

/**
 * 文字列を改行タグ（/）と縮小タグ（[]）に基づいて分割する。
 *
 * @param {string} text 解析する文字列。
 * @param {boolean} tagsEnabled タグを解釈するかどうか。
 * @returns {Array<Array<{text: string, scale: number}>>} 行ごとのテキスト断片。
 */
function parseTaggedText(text, tagsEnabled) {
  if (!tagsEnabled) {
    return [[{ text, scale: 1 }]];
  }

  const lines = [[]];
  let buffer = "";
  let smallBuffer = "";
  let inSmallText = false;

  /**
   * 現在のバッファをテキスト断片として末尾の行へ追加する。
   *
   * @returns {void}
   */
  const flush = () => {
    const value = inSmallText ? smallBuffer : buffer;
    if (value) {
      lines.at(-1).push({ text: value, scale: inSmallText ? 0.5 : 1 });
    }
    if (inSmallText) {
      smallBuffer = "";
    } else {
      buffer = "";
    }
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "/") {
      flush();
      lines.push([]);
    } else if (
      char === "["
      && !inSmallText
      && text.indexOf("]", index + 1) !== -1
    ) {
      flush();
      inSmallText = true;
    } else if (char === "]" && inSmallText) {
      flush();
      inSmallText = false;
    } else if (inSmallText) {
      smallBuffer += char;
    } else {
      buffer += char;
    }
  }

  flush();

  return lines;
}

/**
 * 団体情報と、タグを解釈したゲスト情報を横書きで描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {string} text 描画する文字列。
 * @param {number} x 描画基準のX座標。
 * @param {number} y 描画基準のY座標。
 * @param {number} fontSize 基準フォントサイズ。
 * @param {boolean} tagsEnabled タグを解釈するかどうか。
 * @param {{text: string, size: number}} organization 団体情報とフォントサイズ。
 * @returns {void}
 */
function drawTaggedHorizontalText(ctx, text, x, y, fontSize, tagsEnabled, organization) {
  const lines = parseTaggedText(text, tagsEnabled);
  const lineHeight = fontSize * 1.2;
  const firstY = y - (lines.length - 1) * lineHeight / 2;

  ctx.save();
  ctx.fillStyle = $("textColor").value;
  ctx.textBaseline = "middle";

  if (organization.text && organization.size > 0) {
    const organizationLines = parseTaggedText(organization.text, tagsEnabled);
    const organizationLineHeight = organization.size * 1.2;
    const organizationY = firstY - (lineHeight + organization.size) / 2
      - (organizationLines.length - 1) * organizationLineHeight;
    drawHorizontalLines(ctx, organizationLines, x, organizationY, organization.size, organizationLineHeight);
  }

  drawHorizontalLines(ctx, lines, x, firstY, fontSize, lineHeight);
  ctx.restore();
}

function drawHorizontalLines(ctx, lines, x, firstY, fontSize, lineHeight) {
  let smallTextStartX = null;
  ctx.textAlign = "left";
  lines.forEach((segments, lineIndex) => {
    const widths = segments.map((segment) => {
      ctx.font = canvasFont(fontSize * segment.scale);
      return ctx.measureText(segment.text).width;
    });
    let xx = lineIndex > 0 && smallTextStartX !== null
      ? smallTextStartX
      : x - widths.reduce((sum, width) => sum + width, 0) / 2;

    segments.forEach((segment, segmentIndex) => {
      if (smallTextStartX === null && segment.scale === 0.5) {
        smallTextStartX = xx;
      }
      ctx.font = canvasFont(fontSize * segment.scale);
      ctx.fillText(segment.text, xx, firstY + lineIndex * lineHeight);
      xx += widths[segmentIndex];
    });
  });
}

const verticalGraphemes = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("ja", { granularity: "grapheme" })
  : null;
const sidewaysCharacter = /^(?:[!-~]|\p{Script=Latin}\p{Mark}*)$/u;

/**
 * 縦書きの1断片について、文字の位置と文字送りの合計を求める。
 */
function layoutVerticalSegment(ctx, text, fontSize, advance) {
  const items = [];
  let height = 0;
  const characters = verticalGraphemes
    ? Array.from(verticalGraphemes.segment(text), ({ segment }) => segment)
    : Array.from(text);

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (let index = 0; index < characters.length;) {
    const char = characters[index];
    if (char === "ー" || char === "ｰ") {
      const metrics = ctx.measureText(char);
      const center = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
      const inkCenter = (metrics.actualBoundingBoxRight - metrics.actualBoundingBoxLeft) / 2;
      items.push({ text: char, y: height + advance / 2 - inkCenter, center });
      height += advance;
      index += 1;
      continue;
    }

    if (sidewaysCharacter.test(char)) {
      let end = index + 1;
      while (end < characters.length && (
        characters[end] === " " || sidewaysCharacter.test(characters[end])
      )) {
        end += 1;
      }
      while (characters[end - 1] === " ") {
        end -= 1;
      }

      const run = characters.slice(index, end).join("");
      const metrics = ctx.measureText(run);
      const leading = Math.max(0, metrics.actualBoundingBoxLeft);
      const center = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
      items.push({ text: run, y: height + leading, center });
      height += leading + Math.max(metrics.width, metrics.actualBoundingBoxRight) + advance - fontSize;
      index = end;
      continue;
    }

    if (char === " " || char === "　") {
      height += advance * 0.6;
    } else {
      items.push({ text: char, y: height });
      height += advance;
    }
    index += 1;
  }
  ctx.restore();

  return { items, height };
}

function drawVerticalSegment(ctx, items, x, y) {
  for (const item of items) {
    if (item.center === undefined) {
      ctx.fillText(item.text, x, y + item.y);
    } else {
      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.translate(x - item.center, y + item.y);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(item.text, 0, 0);
      ctx.restore();
    }
  }
}

/**
 * 文字列を縦書きで描画する。
 *
 * @param {CanvasRenderingContext2D} ctx 描画先のコンテキスト。
 * @param {string} text 描画する文字列。
 * @param {number} x 描画開始位置のX座標。
 * @param {number} y 描画開始位置のY座標。
 * @param {number} fontSize 基準フォントサイズ。
 * @param {number} lineHeight 文字送りの間隔。
 * @param {boolean} [tagged=false] 簡易タグを解釈するかどうか。
 * @param {{text: string, size: number}} [organization] 団体情報とフォントサイズ。
 * @returns {void}
 */
function drawVerticalText(ctx, text, x, y, fontSize, lineHeight, tagged = false, organization) {
  ctx.save();
  ctx.fillStyle = $("textColor").value;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const tagsEnabled = tagged && $("enableGuestTags").checked;
  if (organization?.text && organization.size > 0) {
    const columns = parseTaggedText(organization.text, tagsEnabled);
    const layout = layoutVerticalColumns(ctx, columns, organization.size, organization.size + 5);
    const gap = 5;
    drawVerticalColumns(ctx, layout, x, y - layout.height - gap);
  }

  const columns = parseTaggedText(text, tagsEnabled);
  drawVerticalColumns(ctx, layoutVerticalColumns(ctx, columns, fontSize, lineHeight), x, y);
  ctx.restore();
}

function layoutVerticalColumns(ctx, columns, fontSize, lineHeight) {
  const segmentsToDraw = [];
  let height = 0;
  let smallTextStartY = null;

  columns.forEach((segments, columnIndex) => {
    let yy = columnIndex > 0 && smallTextStartY !== null
      ? smallTextStartY
      : 0;
    for (const segment of segments) {
      if (smallTextStartY === null && segment.scale === 0.5) {
        smallTextStartY = yy;
      }
      const segmentSize = fontSize * segment.scale;
      const advance = lineHeight * segment.scale;
      const font = canvasFont(segmentSize);
      ctx.font = font;
      const layout = layoutVerticalSegment(ctx, segment.text, segmentSize, advance);
      segmentsToDraw.push({ items: layout.items, font, x: -columnIndex * fontSize, y: yy });
      yy += layout.height;
    }
    height = Math.max(height, yy);
  });

  return { segments: segmentsToDraw, height };
}

function drawVerticalColumns(ctx, layout, x, y) {
  for (const segment of layout.segments) {
    ctx.font = segment.font;
    drawVerticalSegment(ctx, segment.items, x + segment.x, y + segment.y);
  }
}

/**
 * 正方形版のアイキャッチ全体を描画する。
 *
 * @returns {void}
 */
function drawSquare() {
  const canvas = $("squareCanvas");
  const ctx = canvas.getContext("2d");
  const foreground = state.image2 || state.image1;

  drawBackground(ctx, canvas, state.image1);

  const x = numberValue("sqX");
  const y = numberValue("sqY");
  const width = numberValue("sqW");
  const height = numberValue("sqH");

  drawForeground(ctx, foreground, x, y, width, height, 35);

  drawBoardPortrait(ctx, canvas);

  ctx.save();
  ctx.fillStyle = $("textColor").value;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = canvasFont(numberValue("sqTitleSize"));
  ctx.fillText($("programTitle").value, 974, 1570);

  ctx.textAlign = "left";
  ctx.font = canvasFont(52);
  ctx.fillText($("guestLabel").value, 150, 1780);

  ctx.restore();

  drawTaggedHorizontalText(
    ctx,
    $("guestInfo").value,
    numberValue("sqGuestX"),
    numberValue("sqGuestY"),
    numberValue("sqGuestSize"),
    $("enableGuestTags").checked,
    { text: $("organizationInfo").value.trim(), size: numberValue("sqOrganizationSize") }
  );
}

/**
 * 横長版のアイキャッチ全体を描画する。
 *
 * @returns {void}
 */
function drawWide() {
  const canvas = $("wideCanvas");
  const ctx = canvas.getContext("2d");
  const foreground = state.image2 || state.image1;

  drawBackground(ctx, canvas, state.image1);

  drawBoardLandscape(ctx, canvas);

  const x = numberValue("wideX");
  const y = numberValue("wideY");
  const width = numberValue("wideW");
  const height = numberValue("wideH");

  drawForeground(ctx, foreground, x, y, width, height, 18);

  const separate = $("separateWideText").checked;
  const label = separate ? $("wideGuestLabel").value : $("guestLabel").value;
  const guest = separate ? $("wideGuestInfo").value : $("guestInfo").value;
  const organization = $(separate ? "wideOrganizationInfo" : "organizationInfo").value.trim();

  const titleSize = numberValue("wideTitleSize");
  const guestSize = numberValue("wideGuestSize");
  drawVerticalText(ctx, $("programTitle").value, 160, 50, titleSize, titleSize + 5);
  drawVerticalText(ctx, label, 105, 95, 20, 25);
  drawVerticalText(
    ctx,
    guest,
    numberValue("wideGuestX"),
    numberValue("wideGuestY"),
    guestSize,
    guestSize + 10,
    true,
    { text: organization, size: numberValue("wideOrganizationSize") }
  );
}

/**
 * 正方形版と横長版の両方を再描画する。
 *
 * @returns {void}
 */
function renderAll() {
  drawSquare();
  drawWide();
}

/**
 * 選択された画像を読み込み、配置を調整して再描画する。
 *
 * @returns {Promise<void>}
 */
async function handleImageChange() {
  state.image1 = await loadImageFile($("image1").files[0]);
  state.image2 = await loadImageFile($("image2").files[0]);
  applyForegroundAspect(state.image2 || state.image1);
  renderAll();
}

/**
 * 各入力値を初期プリセットへ戻し、Canvasを再描画する。
 *
 * @returns {void}
 */
function restorePreset() {
  Object.entries(preset).forEach(([id, value]) => {
    const input = $(id);
    if (input.type === "checkbox") {
      input.checked = value;
    } else {
      input.value = value;
    }
  });

  applyForegroundAspect(state.image2 || state.image1);
  $("wideTextFields").hidden = !preset.separateWideText;
  renderAll();
}

function exportSettings() {
  const settings = Object.fromEntries(
    Array.from(document.querySelectorAll(".savecontrol"), (input) => [
      input.id,
      input.type === "checkbox" ? input.checked : input.value
    ])
  );
  const blob = new Blob([JSON.stringify(settings, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "EngawaCastEyecatchMaker-settings.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseSettings(json) {
  const settings = JSON.parse(json);
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new Error("設定の形式が正しくありません。");
  }

  const changes = [];
  for (const input of document.querySelectorAll(".savecontrol")) {
    if (!Object.hasOwn(settings, input.id)) {
      continue;
    }

    let value = settings[input.id];
    if (input.type === "checkbox") {
      if (typeof value !== "boolean") {
        throw new Error(`設定値が正しくありません（${input.labels[0].textContent.trim()}）。`);
      }
    } else {
      const candidate = input.cloneNode();
      if (input.type === "number" && typeof value === "number" && Number.isFinite(value)) {
        value = String(value);
      }
      candidate.value = typeof value === "string" ? value : "";
      if (typeof value !== "string" || candidate.value !== value) {
        throw new Error(`設定値が正しくありません（${input.labels[0].textContent.trim()}）。`);
      }
    }
    changes.push({ input, value });
  }

  if (changes.length === 0) {
    throw new Error("読み込める設定が見つかりませんでした。");
  }
  return changes;
}

async function importSettings() {
  const fileInput = $("settingsFile");
  const file = fileInput.files[0];
  if (!file) {
    return;
  }

  const button = $("importSettingsButton");
  const status = $("settingsStatus");
  button.disabled = true;
  status.textContent = "";
  try {
    const changes = parseSettings(await file.text());
    for (const { input, value } of changes) {
      if (input.type === "checkbox") {
        input.checked = value;
      } else {
        input.value = value;
      }
    }

    $("wideTextFields").hidden = !$("separateWideText").checked;
    renderAll();
    try {
      changes.forEach(({ input }) => saveControlValue(input));
      status.textContent = "設定を読み込みました。";
    } catch (error) {
      status.textContent = "設定を反映しましたが、ブラウザーへの保存に失敗しました。";
    }
  } catch (error) {
    status.textContent = error instanceof SyntaxError
      ? "JSONの形式が正しくありません。"
      : `設定を読み込めませんでした。${error.message}`;
  } finally {
    fileInput.value = "";
    button.disabled = false;
  }
}

$("image1").addEventListener("change", handleImageChange);
$("image2").addEventListener("change", handleImageChange);
$("renderButton").addEventListener("click", renderAll);
$("restorePresetButton").addEventListener("click", restorePreset);
$("exportSettingsButton").addEventListener("click", exportSettings);
$("importSettingsButton").addEventListener("click", () => $("settingsFile").click());
$("settingsFile").addEventListener("change", importSettings);

$("separateWideText").addEventListener("change", () => {
  $("wideTextFields").hidden = !$("separateWideText").checked;
  renderAll();
});

document.querySelectorAll("input").forEach((input) => {
  if (input.type !== "file") {
    input.addEventListener("input", renderAll);
  }
});

document.querySelectorAll("[data-full-preview]").forEach((button) => {
  button.addEventListener("click", () => {
    const source = button.querySelector("canvas");
    const preview = $("fullPreviewCanvas");
    preview.width = source.width;
    preview.height = source.height;
    preview.getContext("2d").drawImage(source, 0, 0);

    $("fullPreviewTitle").textContent = `実寸プレビュー（${source.width} × ${source.height}）`;
    $("fullPreview").showModal();
    preview.parentElement.scrollTo(0, 0);
  });
});

async function savePng(canvas, name) {
  const type = "image/png";
  const extension = ".png";
  const filename = name + extension;
  let fileHandle;

  if (typeof window.showSaveFilePicker === "function") {
    try {
      fileHandle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "PNG画像", accept: { [type]: [extension] } }],
        excludeAcceptAllOption: true
      });
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }
      if (error.name !== "SecurityError") {
        throw error;
      }
    }
  }

  if (!fileHandle) {
    const link = document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL(type);
    link.click();
    return;
  }

  const image = await new Promise((resolve) => canvas.toBlob(resolve, type));
  if (image?.type !== type) {
    throw new Error("PNG画像の生成に失敗しました。");
  }
  const writable = await fileHandle.createWritable();
  await writable.write(image);
  await writable.close();
}

document.querySelectorAll("[data-download]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      await savePng($(button.dataset.download), button.dataset.name);
    } catch (error) {
      console.error(error);
      window.alert("PNG画像を保存できませんでした。");
    }
  });
});

document.addEventListener("DOMContentLoaded", () => {
  $("wideTextFields").hidden = !$("separateWideText").checked;
  Promise.all([
    loadImage("template/board_portrait.png"),
    loadImage("template/board_landscape.png"),
    document.fonts.load(canvasFont(125))
  ]).then(([boardPortrait, boardLandscape]) => {
    state.boardPortrait = boardPortrait;
    state.boardLandscape = boardLandscape;
    renderAll();
  }).catch((error) => {
    console.error("看板画像を読み込めませんでした。", error);
    renderAll();
  });
});
