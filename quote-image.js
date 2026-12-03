/* Local PNG generation. The card never reads notes, comments, profiles or URLs. */
(() => {
  "use strict";

  const serif = 'Georgia, "Times New Roman", serif';
  const sans = "system-ui, sans-serif";
  const width = 1080;
  const inset = 120;
  const usable = width - 2 * inset;

  const clean = value => String(value ?? "").replace(/\s+/gu, " ").trim();

  function wrap(context, text, font) {
    context.font = font;
    const lines = [];
    const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : null;
    const graphemes = word => segmenter
      ? Array.from(segmenter.segment(word), value => value.segment)
      : Array.from(word);
    let line = "";
    for (const word of text.split(" ")) {
      const candidate = line ? line + " " + word : word;
      if (context.measureText(candidate).width <= usable) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of graphemes(word)) {
        if (line && context.measureText(line + char).width > usable) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function rounded(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function star(context, x, y, size) {
    context.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (i / 4 - .5);
      const r = i % 2 ? size * .25 : size;
      const point = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      if (i === 0) context.moveTo(...point); else context.lineTo(...point);
    }
    context.closePath();
    context.fill();
  }

  const formats = {feed:1350, story:1920};

  function imageFor({book, author, page, quote}, format = "feed") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = formats[format] ?? formats.feed;
    const height = canvas.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    const story = format === "story";
    const headerBottom = story ? 374 : 274;
    const footerBottom = height - (story ? 208 : 124);
    const titleText = clean(book) || "Alıntı";
    const authorText = clean(author) + (page ? "  ·  Sayfa " + clean(page) : "");
    const authorFont = "500 27px " + sans;
    const authors = wrap(context, authorText, authorFont);
    let titleSize = 48;
    let titleFont, title;
    do {
      titleFont = "700 " + titleSize + "px " + serif;
      title = wrap(context, titleText, titleFont);
      if (title.length <= 4 || titleSize <= 26) break;
      titleSize -= 2;
    } while (true);
    const titleStep = Math.ceil(titleSize * 1.15);
    const authorStep = 38;
    const footerTop = footerBottom - title.length * titleStep - authors.length * authorStep - 59;
    const quoteTop = headerBottom + (story ? 152 : 99);
    const quoteBottom = footerTop - 48;
    let quoteSize = story ? 62 : 57;
    let quoteFont, quoteStep, lines;
    do {
      quoteFont = quoteSize + "px " + serif;
      quoteStep = Math.ceil(quoteSize * 1.29);
      lines = wrap(context, clean(quote), quoteFont);
      if (lines.length * quoteStep <= quoteBottom - quoteTop || quoteSize <= 15) break;
      quoteSize -= 1;
    } while (true);

    context.fillStyle = "#142d25";
    context.fillRect(0, 0, width, height);
    const foil = context.createLinearGradient(44, 95, 1030, height - 80);
    [[0,"#a96e40"],[.16,"#f2d59a"],[.34,"#a1bfb2"],[.54,"#f8e5bb"],
     [.72,"#cd96aa"],[.86,"#f7dda0"],[1,"#9b713d"]].forEach(([stop,color]) => foil.addColorStop(stop,color));
    context.fillStyle = foil;
    rounded(context, 34, 34, width - 68, height - 68, 38);
    context.fill();
    rounded(context, 42, 42, width - 84, height - 84, 33);
    context.save();
    context.clip();

    const paper = context.createLinearGradient(70, headerBottom, width - 60, height);
    paper.addColorStop(0,"#f3e6ca");
    paper.addColorStop(.53,"#fff9e8");
    paper.addColorStop(1,"#e8eadb");
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);

    const cloth = context.createLinearGradient(65, 50, 975, headerBottom);
    cloth.addColorStop(0,"#162e26");
    cloth.addColorStop(.63,"#204637");
    cloth.addColorStop(1,"#3d6651");
    context.fillStyle = cloth;
    context.fillRect(30, 38, width - 60, headerBottom - 38);
    context.lineWidth = 1;
    context.strokeStyle = "#efd8a618";
    for (let x = 65; x < width + 220; x += 13) {
      context.beginPath();
      context.moveTo(x,42);
      context.lineTo(x-155,headerBottom);
      context.stroke();
    }

    // Foil binding, corner marks, and a bookmark ribbon.
    context.fillStyle = foil;
    context.fillRect(84, 44, 8, height - 88);
    context.fillRect(42, headerBottom - 4, width - 84, 4);
    context.fillStyle = "#f7d79e";
    context.beginPath();
    context.moveTo(890,44);
    context.lineTo(949,44);
    context.lineTo(949,story ? 182 : 132);
    context.lineTo(920,story ? 163 : 113);
    context.lineTo(890,story ? 182 : 132);
    context.closePath();
    context.fill();
    context.fillStyle = foil;
    const starY = story ? 249 : 187;
    star(context, 915, starY, 30);
    star(context, 963, starY - 28, 12);

    context.fillStyle = "#f1d3a2";
    context.font = "700 23px " + sans;
    context.fillText("◆   OKUR BASKISI", inset, headerBottom - 115);
    context.fillStyle = "#fff0d2";
    context.font = "700 55px " + serif;
    context.fillText("BetweenLines", inset, headerBottom - 50);
    context.restore();

    context.strokeStyle = "#a781515f";
    context.lineWidth = 2;
    rounded(context, 58, 58, width - 116, height - 116, 22);
    context.stroke();

    const used = lines.length * quoteStep;
    const quoteStart = quoteTop + Math.max(0, (quoteBottom - quoteTop - used) * .43);
    context.fillStyle = "#9a743f";
    context.font = "117px " + serif;
    context.fillText("“", inset - 5, quoteStart + 14);
    context.fillStyle = "#193429";
    context.font = quoteFont;
    let y = quoteStart + quoteSize;
    for (const line of lines) {
      context.fillText(line,inset,y);
      y += quoteStep;
    }
    context.strokeStyle = "#977440";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(inset,footerTop);
    context.lineTo(width - inset,footerTop);
    context.stroke();
    context.fillStyle = "#6f502d";
    context.font = "700 19px " + sans;
    context.fillText("K İ T A P   /   K A Y N A K",inset,footerTop + 43);
    y = footerTop + 60 + titleSize;
    context.font = titleFont;
    context.fillStyle = "#2b4235";
    for (const line of title) {
      context.fillText(line,inset,y);
      y += titleStep;
    }
    y += 4;
    context.font = authorFont;
    context.fillStyle = "#455246";
    for (const line of authors) {
      context.fillText(line,inset,y);
      y += authorStep;
    }
    return canvas;
  }

  function downloadLink(url, filename) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
  }

  function bind(button, message, currentPost) {
    const choice = button.closest("dialog")?.querySelector(".quote-export-format select");
    if (choice) choice.closest("label").hidden = false;
    button.addEventListener("click", async () => {
      const post = currentPost();
      if (!post || button.disabled) return;
      button.disabled = true;
      message.textContent = "Kart hazırlanıyor…";
      try {
        const format = choice?.value === "story" ? "story" : "feed";
        const canvas = imageFor(post, format);
        const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        if (!png) throw new Error("PNG encoding failed");
        const url = URL.createObjectURL(png);
        try {
          downloadLink(url, format === "story" ? "BetweenLines-Okur-Baskisi-Hikaye.png" : "BetweenLines-Okur-Baskisi.png");
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 30000);
        }
        message.textContent = "PNG indirmesi başlatıldı.";
      } catch {
        message.textContent = "Kart indirilemedi. Tekrar dene veya paylaşım bağlantısını kullan.";
      } finally {
        button.disabled = false;
      }
    });
  }

  window.BetweenLinesImage = {bind};
})();
