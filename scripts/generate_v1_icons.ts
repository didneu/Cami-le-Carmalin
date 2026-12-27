import fs from 'node:fs';
import path from 'node:path';
import {
  CLAY_ICON_SPECS,
  CLAY_SHARED_DEFS_SVG,
  buildClayTileBody,
  ClayIconCode,
} from '../reference_historique_v1/src/ui/core/clay3dIcons.ts';

const outputDirs = [
  path.resolve(process.cwd(), 'public/v1-icons'),
  path.resolve(process.cwd(), 'reference_historique_v1/v1-icons'),
];

for (const dir of outputDirs) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const iconCodes = Object.keys(CLAY_ICON_SPECS) as ClayIconCode[];
console.log(`Generating visual image files for ${iconCodes.length} V1 icons...`);

let htmlCards = '';

for (const code of iconCodes) {
  const body = buildClayTileBody(code, false);
  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="4.5 4.5 55.5 55.5" width="200" height="200" data-clay-icon="${code}">
  ${CLAY_SHARED_DEFS_SVG}
  ${body}
</svg>`;

  for (const dir of outputDirs) {
    const filePath = path.join(dir, `${code}.svg`);
    fs.writeFileSync(filePath, svgContent, 'utf8');
  }

  htmlCards += `
    <div style="background: #1e293b; color: #f8fafc; padding: 16px; border-radius: 12px; display: flex; flex-direction: column; align-items: center; box-shadow: 0 4px 12px rgba(0,0,0,0.3);">
      <img src="${code}.svg" alt="Icon ${code}" width="96" height="96" style="margin-bottom: 12px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.4));" />
      <span style="font-family: monospace; font-weight: bold; font-size: 14px; background: #0f172a; padding: 4px 8px; border-radius: 6px; color: #38bdf8;">${code}</span>
      <a href="${code}.svg" download="${code}.svg" style="margin-top: 10px; font-size: 12px; color: #94a3b8; text-decoration: none; background: #334155; padding: 4px 8px; border-radius: 4px;">Télécharger SVG</a>
    </div>
  `;
}

const galleryHtml = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Galerie des Icônes Clay 3D - V1</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 32px; }
    h1 { text-align: center; margin-bottom: 8px; color: #38bdf8; }
    p.subtitle { text-align: center; color: #94a3b8; margin-top: 0; margin-bottom: 24px; }
    .download-container { text-align: center; margin-bottom: 32px; }
    .btn-download { background: #2563eb; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px; box-shadow: 0 4px 14px rgba(37,99,235,0.4); display: inline-block; transition: background 0.2s; }
    .btn-download:hover { background: #1d4ed8; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 20px; max-width: 1400px; margin: 0 auto; }
  </style>
</head>
<body>
  <h1>Galerie Visuelle des Icônes V1 (Clay 3D Satiné)</h1>
  <p class="subtitle">Total : ${iconCodes.length} icônes générées sous forme d'images vectorielles SVG.</p>
  <div class="download-container">
    <a href="../v1-icons.zip" class="btn-download" download="v1-icons.zip">📦 Télécharger toutes les icônes (.zip)</a>
  </div>
  <div class="grid">
    ${htmlCards}
  </div>
</body>
</html>`;

for (const dir of outputDirs) {
  fs.writeFileSync(path.join(dir, 'index.html'), galleryHtml, 'utf8');
}

console.log('Successfully updated V1 icon visual images and galleries with download button.');
