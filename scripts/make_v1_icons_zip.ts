import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';

const iconsDir = path.resolve(process.cwd(), 'public/v1-icons');
const outputZipPath = path.resolve(process.cwd(), 'public/v1-icons.zip');

if (!fs.existsSync(iconsDir)) {
  console.error('Error: public/v1-icons does not exist.');
  process.exit(1);
}

const zip = new AdmZip();
zip.addLocalFolder(iconsDir, 'v1-icons');
zip.writeZip(outputZipPath);

console.log(`Successfully created zip archive at: ${outputZipPath}`);
