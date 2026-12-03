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

  function imageFor({book, author, page, quote}) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    const titleFont = "700 54px " + serif;
    const authorFont = "500 29px " + sans;
    const quoteFont = (quote.length > 270 ? "43px " : "52px ") + serif;
    const quoteStep = quote.length > 270 ? 64 : 76;
    const title = wrap(context, clean(book) || "Alıntı", titleFont);
    const authorText = clean(author) + (page ? "  ·  Sayfa " + clean(page) : "");
    const authors = wrap(context, authorText, authorFont);
    const lines = wrap(context, clean(quote), quoteFont);
    const textBlock = lines.length * quoteStep + title.length * 66 + authors.length * 42;
    const height = Math.max(1350, 620 + textBlock);
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = "#152e25";
    context.fillRect(0, 0, width, height);

    const foil = context.createLinearGradient(55, 40, 1020, height - 55);
    [[0, "#c68d53"], [.2, "#f3dda7"], [.37, "#94b5a1"], [.56, "#f7e7b6"],
      [.73, "#c58b96"], [.85, "#f7e2a6"], [1, "#aa794c"]].forEach(([stop, color]) => foil.addColorStop(stop, color));
    context.fillStyle = foil;
    rounded(context, 39, 39, width - 78, height - 78, 44);
    context.fill();

    rounded(context, 48, 48, width - 96, height - 96, 37);
    context.save();
    context.clip();
    const paper = context.createLinearGradient(10, 100, 1000, height - 50);
    paper.addColorStop(0, "#fbf0da");
    paper.addColorStop(.47, "#fff9ed");
    paper.addColorStop(1, "#e9ecdc");
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "#ab80541c";
    context.lineWidth = 2;
    for (let x = 730; x < width + 480; x += 24) {
      context.beginPath();
      context.moveTo(x, 42);
      context.lineTo(x - 430, height - 46);
      context.stroke();
    }
    context.restore();

    context.lineWidth = 2;
    context.strokeStyle = "#a97a466e";
    rounded(context, 62, 62, width - 124, height - 124, 29);
    context.stroke();
    context.fillStyle = "#745127";
    context.font = "700 24px " + sans;
    context.fillText("◆   OKUR BASKISI", inset, 155);
    context.fillStyle = foil;
    star(context, 915, 163, 41);
    star(context, 957, 208, 17);
    context.fillStyle = "#b48b546e";
    context.font = "164px " + serif;
    context.fillText("“", inset - 11, 330);

    let y = 375 + Math.max(0, 1350 - 620 - textBlock) * .28;
    context.fillStyle = "#1d382d";
    context.font = quoteFont;
    for (const line of lines) {
      context.fillText(line, inset, y);
      y += quoteStep;
    }
    y += 29;
    context.beginPath();
    context.moveTo(inset, y - 34);
    context.lineTo(inset + 84, y - 34);
    context.lineWidth = 3;
    context.strokeStyle = "#a77543";
    context.stroke();
    y += 36;
    context.font = titleFont;
    for (const line of title) {
      context.fillText(line, inset, y);
      y += 66;
    }
    y -= 9;
    context.font = authorFont;
    context.fillStyle = "#50584a";
    for (const line of authors) {
      context.fillText(line, inset, y);
      y += 42;
    }
    context.font = "700 31px " + serif;
    context.fillStyle = "#305548";
    context.fillText("BetweenLines", inset, height - 112);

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
    button.addEventListener("click", async () => {
      const post = currentPost();
      if (!post || button.disabled) return;
      button.disabled = true;
      message.textContent = "Kart hazırlanıyor…";
      try {
        const canvas = imageFor(post);
        const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        if (!png) throw new Error("PNG encoding failed");
        const url = URL.createObjectURL(png);
        try {
          downloadLink(url, "BetweenLines-Okur-Baskisi.png");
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
