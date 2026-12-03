/* Mini QR Code Generator (100% offline, sans dependance) */
window.renderCanvasQR = function(canvas, text) {
  const bytes = unescape(encodeURIComponent(text));
  const len = bytes.length;
  const ver = len <= 17 ? 1 : len <= 32 ? 2 : len <= 53 ? 3 : len <= 78 ? 4 : len <= 106 ? 5 : len <= 134 ? 6 : len <= 154 ? 7 : len <= 192 ? 8 : len <= 230 ? 9 : len <= 271 ? 10 : len <= 321 ? 11 : len <= 367 ? 12 : len <= 425 ? 13 : len <= 458 ? 14 : len <= 520 ? 15 : len <= 586 ? 16 : len <= 644 ? 17 : len <= 718 ? 18 : len <= 792 ? 19 : 20;
  const sz = 17 + ver * 4;
  canvas.width = 210; canvas.height = 210;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 210, 210);
  // Si le texte depasse la capacite locale (1000 car.), on utilise la lib locale embarquee
  return false;
};
