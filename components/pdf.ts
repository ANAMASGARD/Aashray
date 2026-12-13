// Shape Hindi with the browser before embedding each A4 page in a local PDF.
export async function downloadPdf(text: string) {
  const { PDFDocument } = await import("pdf-lib");
  await document.fonts.load('28px "Noto Sans Devanagari"', "आश्रय");
  const doc = await PDFDocument.create();
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d")!;
  let y = 0;
  const start = () => {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1240, 1754);
    ctx.fillStyle = "#161412";
    ctx.font = '28px "Noto Sans Devanagari", sans-serif';
    ctx.fillRect(65, 60, 1110, 6);
    y = 126;
  };
  const finish = async () => {
    const img = await doc.embedPng(canvas.toDataURL("image/png"));
    doc
      .addPage([595, 842])
      .drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  };
  async function line(s: string) {
    if (y > 1670) {
      await finish();
      start();
    }
    ctx.fillText(s, 68, y, 1100);
    y += 47;
  }
  start();
  const segmenter = new Intl.Segmenter("hi", { granularity: "grapheme" });
  for (const p of text.split("\n")) {
    let row = "";
    for (const word of p.split(/\s+/)) {
      if (ctx.measureText(row + " " + word).width > 1090 && row) {
        await line(row);
        row = "";
      }
      if (ctx.measureText(word).width > 1090) {
        for (const { segment } of segmenter.segment(word)) {
          if (ctx.measureText(row + segment).width > 1090) {
            await line(row);
            row = "";
          }
          row += segment;
        }
      } else row += (row ? " " : "") + word;
    }
    await line(row);
    y += 9;
  }
  await finish();
  const href = URL.createObjectURL(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = "Aashray-incident.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
